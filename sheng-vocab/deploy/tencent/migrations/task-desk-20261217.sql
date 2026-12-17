-- New desk records are private. No changes to historical assignments or grades.
begin;
set local lock_timeout='5s';
create table rw_private.desk_rules(id bool primary key check(id),review bool not null,oral bool not null,revision int not null);
insert into rw_private.desk_rules values(true,true,true,1);
create table rw_private.desk_orders(id uuid primary key,teacher uuid not null,at timestamptz default now(),plan jsonb not null,receipt jsonb);
create table rw_private.desk_optins(student uuid not null,wk date not null,kind int not null,cohort text not null,primary key(student,wk,kind));
create table rw_private.desk_tasks(
 id uuid primary key default gen_random_uuid(), student uuid not null references public.rw_members(user_id),
 origin uuid not null references rw_private.desk_orders(id),day date not null,kind int not null,
 title text not null,cards jsonb not null check(jsonb_array_length(cards)>0),done int default 0 not null,
 unique(student,origin,day));
create index desk_student_day on rw_private.desk_tasks(student,day);
create table rw_private.desk_attempts(id uuid primary key,task uuid not null references rw_private.desk_tasks,idx int not null,at timestamptz default now(),answer text,ok boolean not null);
create index desk_by_card on rw_private.desk_attempts(task,idx,at);
revoke all on rw_private.desk_rules,rw_private.desk_orders,rw_private.desk_optins,rw_private.desk_tasks,rw_private.desk_attempts from public,anon,authenticated;

-- Keep one source of truth for the weekly allocator. With both switches on
-- eligibility is unchanged. Per-student opt-ins are applied at the normal time.
create function rw_private.desk_enabled(u uuid,w date,k int) returns bool language sql stable set search_path='' as $$
 select (select case when k=1 then review else oral end from rw_private.desk_rules)
 or exists(select from rw_private.desk_optins o join public.rw_members m on m.user_id=o.student and m.cohort=o.cohort
 where student=u and wk=w and kind=k)
$$;
revoke all on function rw_private.desk_enabled(uuid,date,int) from public,anon,authenticated;
create function pg_temp.desk_hook(f regprocedure,needle text,patch text) returns void language plpgsql as $$
declare src text:=pg_get_functiondef(f);
begin
 if array_length(string_to_array(src,needle),1)<>2 then raise exception 'Unexpected % version at %',f,needle;end if;
 execute replace(src,needle,patch);
end$$;
select pg_temp.desk_hook('rw_private.publish_pool(date)','and rw_private.in_class(user_id) and not exists(select from rw_private.pool_words w where w.student=m.user_id and w.wk=wk0)
 ), vocab', 'and rw_private.in_class(user_id) and rw_private.desk_enabled(m.user_id,wk0,1) and not exists(select from rw_private.pool_words w where w.student=m.user_id and w.wk=wk0)
 ), vocab');
select pg_temp.desk_hook('rw_private.publish_recall(timestamp)','where w.wk=monday and w.required','where w.wk=monday and w.required and rw_private.desk_enabled(w.student,monday,2)');
select pg_temp.desk_hook('rw_private.pool_items(uuid,date,date)','from rw_private.recall_tasks where student=u and day between a and b',
$q$from rw_private.recall_tasks where student=u and day between a and b
 union all select jsonb_build_object('id',id,'date',day,'kind','form','cycle',true,'desk',kind,
 'desk_origin',origin,'title',title,'done',done,'total',jsonb_array_length(cards),'complete',done=jsonb_array_length(cards),
 'upcoming',day>(now() at time zone 'Asia/Shanghai')::date,'planned',day>(now() at time zone 'Asia/Shanghai')::date,'entries',jsonb_array_length(cards))
 from rw_private.desk_tasks where student=u and day between a and b$q$);
select pg_temp.desk_hook('public.rw_task_history(uuid,date,date,text)','if p_key is not null then',$q$if p_key is not null then
 if exists(select from rw_private.desk_tasks where id::text=p_key and student=p_student) then
  return coalesce((select jsonb_agg(jsonb_build_object('word',t.cards->a.idx->>'en','answer',a.answer,'status',case when a.ok then '答对' else '待巩固' end,'at',a.at) order by a.at)
    from rw_private.desk_attempts a join rw_private.desk_tasks t on a.task=t.id where t.id::text=p_key and t.student=p_student),'[]');
 end if;$q$);
select pg_temp.desk_hook('rw_private.daily_word_events(uuid,timestamptz,timestamptz)','select a.student,a.word,a.at from public.rw_answers a',$q$
 select t.student,t.cards->a.idx->>'en',a.at from rw_private.desk_attempts a join rw_private.desk_tasks t on a.task=t.id
 where (p_student is null or t.student=p_student) and a.ok and a.at>=lo and a.at<hi
 union all select a.student,a.word,a.at from public.rw_answers a$q$);

create function public.rw_desk_practice(p_action text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();r rw_private.desk_tasks;i int;card jsonb;raw text;ok0 bool;rid uuid;prior rw_private.desk_attempts;writing bool;lib uuid;res jsonb;
begin
 if rw_private.in_student_view() or not exists(select from public.rw_members where user_id=u and role='student' and password_changed and (not is_test or test_active)) then raise exception '请用学生账号进入';end if;
 select * into strict r from rw_private.desk_tasks where id=(p->>'task')::uuid and student=u and day<=(now() at time zone 'Asia/Shanghai')::date for update;
 if r.kind=0 then
  lib:=(r.cards->0->>'lib')::uuid;
  if p_action='list' then
   return jsonb_build_object('library',lib,'indices',(select jsonb_agg((x->>'index')::int order by n) from jsonb_array_elements(r.cards) with ordinality c(x,n)),
    'rows',(select coalesce(jsonb_agg(jsonb_build_object('index',(r.cards->aa.idx->>'index')::int,'word',r.cards->aa.idx->>'en','meaning',r.cards->aa.idx->>'zh','decided',true,'familiar',aa.ok)),'[]')
    from (select distinct on(idx) * from rw_private.desk_attempts where task=r.id order by idx,at desc) aa));
  end if;
  select n-1 into strict i from jsonb_array_elements(r.cards) with ordinality c(x,n) where (x->>'index')::int=(p->>'p_index')::int;
  if (select rw_private.screen_signature(words->(p->>'p_index')::int) from public.rw_libraries where id=lib) is distinct from rw_private.screen_signature(r.cards->i) then raise exception '词书已更新，请联系老师'; end if;
  res:=public.rw_screen_book(p_action,lib,(p->>'p_index')::int,(p->>'p_token')::uuid);
  if p_action in ('confirm','unknown') then
   insert into rw_private.desk_attempts values(gen_random_uuid(),r.id,i,now(),case when p_action='confirm' then '认识' else '不认识' end,p_action='confirm');
   update rw_private.desk_tasks set done=(select count(distinct idx) from rw_private.desk_attempts where task=r.id) where id=r.id;
  end if;
  return res;
 end if;
 if p_action='open' and r.kind=2 then
  return jsonb_build_object('direction','en-zh','words',(select jsonb_agg(x||jsonb_build_object('passed',(select bool_or(ok) from rw_private.desk_attempts where task=r.id and idx=n-1)) order by n) from jsonb_array_elements(r.cards) with ordinality c(x,n)));
 end if;
 i:=case when p_action='open' then r.done else (p->>'idx')::int end;
 card:=r.cards->i;lib:=(card->>'lib')::uuid;writing:=r.kind=3 or coalesce((card->>'writing')::bool,false);
 if p_action='open' then
  return jsonb_build_object('idx',case when card is not null then i end,'total',jsonb_array_length(r.cards),
    'first',(select count(*) from (select distinct on (idx) ok from rw_private.desk_attempts where task=r.id order by idx,at) h where h.ok),
    'question',case when card is null then null when writing then jsonb_build_object('mode','dictation','meaning',card->>'zh','pos',case card->>'kind' when 'sentence' then '英文句子' when 'phrase' then '英文短语' else '英文单词' end)
      else rw_private.cloze_card(lib,card,r.id::text||i)||jsonb_build_object('mode','cloze','base',card->>'en','study',true) end);
 end if;
 raw:=btrim(p->>'answer');rid:=(p->>'id')::uuid;
 if p_action is distinct from 'answer' or raw is null or length(raw)>1000 or card is null or i<0 then raise exception '无效作答';end if;
 select * into prior from rw_private.desk_attempts where id=rid and task=r.id and idx=i;
 if found then ok0:=prior.ok;
 else
  if (r.kind<>2 and i<>r.done) or exists(select from rw_private.desk_attempts where task=r.id and idx=i and ok) then raise exception '进度已变化，请重新进入';end if;
  ok0:=coalesce(case when r.kind=2 then rw_private.recall_zh(card,raw) when writing then lower(regexp_replace(raw,'\s+',' ','g'))=lower(card->>'en') else raw=card->>'zh' end,false);
  insert into rw_private.desk_attempts values(rid,r.id,i,now(),raw,ok0);
  if ok0 then update rw_private.desk_tasks set done=done+1 where id=r.id;end if;
 end if;
 return jsonb_build_object('ok',ok0,'advance',ok0,'word',case when writing then card->>'en' else card->>'zh' end)
  ||case when not ok0 and not writing and r.kind<>2 then rw_private.cloze_feedback(lib,card) else '{}'::jsonb end;
end $$;
revoke all on function public.rw_desk_practice(text,jsonb) from public,anon;
grant execute on function public.rw_desk_practice(text,jsonb) to authenticated;
-- Manual weekly work uses the same allocator as cron but can only target this selection.
do $$
declare src text;
begin
 src:=pg_get_functiondef('rw_private.publish_pool(date)'::regprocedure);
 src:=replace(src,'publish_pool(d date)','desk_pool(d date,scope uuid[])');
 src:=replace(src,'rw_private.desk_enabled(m.user_id,wk0,1)','m.user_id=any(scope)');
 src:=replace(src,'where wk=wk0 and required and not exists','where student=any(scope) and wk=wk0 and required and not exists');
 if position('student=any(scope)' in src)=0 or position('m.user_id=any(scope)' in src)=0 then raise exception 'allocator version';end if;
 execute src;
 src:=pg_get_functiondef('rw_private.publish_recall(timestamp)'::regprocedure);
 src:=replace(src,'publish_recall(local_time timestamp without time zone)','desk_oral(local_time timestamp without time zone,scope uuid[])');
 src:=replace(src,'rw_private.desk_enabled(w.student,monday,2)','w.student=any(scope)');
 if position('w.student=any(scope)' in src)=0 then raise exception 'oral allocator version';end if;
 execute src;
end$$;
revoke all on function rw_private.desk_pool(date,uuid[]),rw_private.desk_oral(timestamp,uuid[]) from public,anon,authenticated;

create function public.rw_teacher_desk(p_action text,p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
<<desk>>
declare u uuid:=auth.uid();localnow timestamp:=now() at time zone 'Asia/Shanghai';today date:=localnow::date;
 wk date:=date_trunc('week',localnow)::date;g text:=p->>'cohort';k int;startday date;oid0 uuid;scope uuid[];m uuid;
 lib public.rw_libraries;title0 text;rep bool;lo int;hi int;nums int[];cards jsonb;fullpin bool;
 receipt0 jsonb;students0 int:=0;tests0 int:=0;existing0 int:=0;skipped0 int:=0;added bool;d int;before_ids uuid[];
begin
 if rw_private.in_student_view() or not exists(select from public.rw_members where user_id=u and role='teacher') then raise exception '仅教师可管理任务' using errcode='42501';end if;
 if p_action='status' then
  return jsonb_build_object('today',today,'week',wk,'rules',(select to_jsonb(x) from rw_private.desk_rules x),
   'orders',(select coalesce(jsonb_agg(to_jsonb(o) order by at desc),'[]') from (select at,plan,receipt from rw_private.desk_orders where teacher=u order by at desc limit 150)o));
 elsif p_action='rules' then
  if (p->>'oral')::bool and not (p->>'review')::bool then raise exception '口答需要本周生词复习计划';end if;
  update rw_private.desk_rules set review=(p->>'review')::bool,oral=(p->>'oral')::bool,revision=revision+1 where revision=(p->>'revision')::int;
  if not found then raise exception '设置已更新，请重新进入';end if;
  return (select to_jsonb(x) from rw_private.desk_rules x);
 end if;
 if p_action is distinct from 'publish' then raise exception '无效操作';end if;
 k:=(p->>'kind')::int;rep:=coalesce((p->>'redo')::bool,false);oid0:=(p->>'id')::uuid;startday:=(p->>'date')::date;
 perform pg_advisory_xact_lock(hashtextextended('desk-publish',0));
 select receipt into receipt0 from rw_private.desk_orders where id=oid0 and teacher=u and plan=p;
 if found then return receipt0;end if;
 if k is null or k not in (0,1,2,3,7,9) or startday is null or g is null or length(p::text)>20000 then raise exception '缺少发布内容';end if;
 if k in (1,2) and rep and (p->>'part' is null or (p->>'part')::int not between (case when k=1 then 0 else 1 end) and 3) then raise exception '请选择原批次';end if;
 if k in (1,2) and not rep then
  if g='MySelf' or startday not in (wk,wk+7) then raise exception '请选择常规班本周或下周';end if;
  if startday=wk and (today>wk+3 or localnow<wk+time '10:00') then raise exception '本周发布窗口为周一10点到周四，请改选下周';end if;
 elsif startday<today or startday>today+90 then raise exception '请选择未来 90 天内的日期';end if;
 if k in (0,3,7) then
  select * into lib from public.rw_libraries where id=(p->>'library')::uuid and updated_at is not distinct from (p->>'version')::timestamptz;
  if not found then raise exception '词书版本已更新，请刷新后再发布';end if;
  lo:=(p->>'lo')::int;hi:=(p->>'hi')::int;
  if lo is null or hi is null or lo<1 or hi<lo or hi>jsonb_array_length(lib.words) then raise exception '词书范围有误';end if;
  fullpin:=k=0 and not rep and lo=1 and hi=jsonb_array_length(lib.words);
  if k=3 then
   nums:=array[(p->>'amount')::int,(p->>'phrases')::int,(p->>'sentences')::int];
   if lib.category<>'writing' or array_position(nums,null) is not null or 0>any(nums) or nums[1]+nums[2]+nums[3]<1 or exists(
    select from generate_series(1,3) j where nums[j]>(select count(*) from jsonb_array_elements(lib.words) v where v->>'kind'=(array['word','phrase','sentence'])[j])) then raise exception '请检查作文词书和各类数量';end if;
  end if;
 end if;
 title0:=left(case k when 0 then lib.title||' · 筛词' when 1 then '生词复习' when 2 then '生词口答' when 3 then '作文默写 · '||lib.title when 7 then '词汇学习 · '||lib.title when 9 then nullif(trim(p->>'text'),'') end,70);
 if title0 is null then raise exception '请填写任务名称';end if;
 if rep then title0:='重做 · '||title0;end if;
 select array_agg(user_id order by user_id) into scope from public.rw_members
 where role='student' and not is_test and cohort=g and rw_private.in_class(user_id)
 and user_id in(select value::uuid from jsonb_array_elements_text(p->'students'));
 if scope is null or cardinality(scope)<>jsonb_array_length(p->'students') then raise exception '学生名单有变化，请刷新';end if;
 if k not in (1,2) and not rep and exists(select from rw_private.desk_orders o where o.plan-'id'=p-'id') then raise exception '同一安排已发布，请查看发布记录';end if;
 insert into rw_private.desk_orders(id,teacher,plan) values(oid0,u,p);
 scope:=scope||array(select user_id from public.rw_members where role='student' and is_test and test_active and cohort=g);
 if k in (1,2) and not rep then
  if k=2 and startday>wk and not (select review from rw_private.desk_rules) and exists(select from unnest(scope) s where not exists(select from rw_private.desk_optins where student=s and desk_optins.wk=startday and kind=1)) then raise exception '请先为同一批学生安排复习';end if;
  if startday=wk then
   select array_agg(distinct student) into before_ids from (
    select student from rw_private.pool_runs r where k=1 and r.wk=startday and part<4
    union all select student from rw_private.recall_tasks r where k=2 and r.wk=startday) prev;
   if k=1 then
    perform pg_advisory_xact_lock(hashtextextended('weekly-pool-'||startday,0));
    perform rw_private.desk_pool(today,scope);
   else perform rw_private.desk_oral(localnow,scope);end if;
  end if;
 end if;
 foreach m in array scope loop
  added:=false;
  if k in (1,2) and not rep then
   if startday>wk then
    insert into rw_private.desk_optins values(m,startday,k,g) on conflict do nothing;
    added:=found;
   elsif m=any(coalesce(before_ids,'{}')) then
    existing0:=existing0+1;continue;
   else
    added:=case when k=1 then exists(select from rw_private.pool_runs r where r.student=m and r.wk=startday and part<4)
     else exists(select from rw_private.recall_tasks r where r.student=m and r.wk=startday) end;
   end if;
  elsif fullpin or k=9 then
   if fullpin and (select is_test from public.rw_members where user_id=m) then continue;end if;
   if exists(select from public.rw_pinned_tasks t where t.active and (t.recipient=m or t.recipient is null and (t.cohort=g or t.cohort is null))
    and (t.ends_on is null or t.ends_on>=startday) and ((k=0 and t.kind='screening' and t.library=lib.id) or (k=9 and t.kind='note' and t.title=title0))) then existing0:=existing0+1;continue;end if;
   insert into public.rw_pinned_tasks(id,title,kind,library,starts_on,created_by,recipient,cohort,instructions)
    values(gen_random_uuid(),title0,case when k=0 then 'screening' else 'note' end,lib.id,startday,u,m,g,case when k=9 then title0 else '' end);
   added:=true;
  else
   for d in 0..(case when k=3 then 2 else 0 end) loop
    if k in (1,2) then
     select jsonb_agg(w.card||jsonb_build_object('lib',w.lib) order by w.seq) into cards from rw_private.pool_words w where w.student=m and w.wk=date_trunc('week',today::timestamp)::date and required and personal_volume is null
     and ((p->>'part') is null or (k=1 and exists(select from rw_private.pool_runs a where a.student=m and a.wk=w.wk and a.part=(p->>'part')::int and w.sig=any(a.words))) or
       (k=2 and exists(select from rw_private.recall_tasks a where a.student=m and a.wk=w.wk and a.part=(p->>'part')::int and w.sig=any(a.words))));
    else
     with entries as (select w,n,row_number() over(partition by w->>'kind' order by n) rn,
       nums[array_position(array['word','phrase','sentence'],w->>'kind')] qty
       from jsonb_array_elements(lib.words) with ordinality e(w,n))
     select jsonb_agg(w||jsonb_build_object('index',n-1,'lib',lib.id,'writing',lib.category='writing') order by n) into cards from entries
     where case when k=3 then rn<=qty and (d=2 or (d=0 and rn<=(qty+1)/2) or (d=1 and rn>(qty+1)/2))
      else n between lo and hi and (rep or not exists(select from public.rw_book_screening s where s.student=m and s.library=lib.id and s.signature=rw_private.screen_signature(w) and s.decided and (k=0 or s.familiar))) end;
    end if;
    if cards is not null and not exists(select from rw_private.desk_tasks x where x.student=m and x.day=startday+d and x.kind=k and x.title=title0 and x.cards=desk.cards) then
     insert into rw_private.desk_tasks(student,origin,day,kind,title,cards) values(m,oid0,startday+d,k,title0,cards);added:=true;
    end if;
   end loop;
  end if;
  if added then
   if (select is_test from public.rw_members where user_id=m) then tests0:=tests0+1;else students0:=students0+1;end if;
  else skipped0:=skipped0+1;end if;
 end loop;
 receipt0:=jsonb_build_object('added',students0,'tests',tests0,'existing',existing0,'skipped',skipped0,'title',title0);
 if students0=0 then raise exception '没有需要新增的学生任务。请检查已安排任务和生词范围。';end if;
 update rw_private.desk_orders set receipt=receipt0 where id=oid0;
 return receipt0;
end$$;
revoke all on function public.rw_teacher_desk(text,jsonb) from public,anon;
grant execute on function public.rw_teacher_desk(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
