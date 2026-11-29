begin;
create table if not exists public.rw_book_screening(
 student uuid not null references public.rw_members(user_id),library uuid not null references public.rw_libraries(id),
 signature text not null,word_index int not null,familiar boolean not null default false,
 revealed uuid,decided boolean not null default false,updated_at timestamptz not null default now(),
 primary key(student,library,signature)
);
alter table public.rw_book_screening enable row level security;
revoke all on public.rw_book_screening from public,anon,authenticated;
create or replace function rw_private.screen_signature(w jsonb) returns text language sql immutable set search_path='' as $$select md5(coalesce(w->>'en','')||chr(10)||coalesce(w->>'zh',''))$$;
create or replace function rw_private.screen_familiar(s uuid,l uuid,w jsonb) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.rw_book_screening r where r.student=s and r.library=l and r.signature=rw_private.screen_signature(w) and r.familiar and r.decided)$$;
revoke all on function rw_private.screen_signature(jsonb),rw_private.screen_familiar(uuid,uuid,jsonb) from public,anon,authenticated;
create or replace function public.rw_screen_book(p_action text,p_library uuid,p_index int default null,p_token uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();words jsonb;w jsonb;sig text;r public.rw_book_screening;
begin
if not exists(select 1 from public.rw_members where user_id=u and role='student' and password_changed) then raise exception '请使用已改密的学生账号';end if;
select l.words into words from public.rw_libraries l where l.id=p_library;
if words is null then raise exception '词书不存在';end if;
if p_action='list' then return jsonb_build_object('rows',(select coalesce(jsonb_agg(jsonb_build_object('index',x.idx-1,'familiar',rs.familiar,'decided',rs.decided,'word',x.w->>'en','meaning',x.w->>'zh') order by x.idx),'[]') from jsonb_array_elements(words) with ordinality x(w,idx) join public.rw_book_screening rs on rs.student=u and rs.library=p_library and rs.signature=rw_private.screen_signature(x.w)));end if;
if p_index is null or p_index<0 or p_index>=jsonb_array_length(words) then raise exception '词条范围无效';end if;
w:=words->p_index;sig:=rw_private.screen_signature(w);
insert into public.rw_book_screening(student,library,signature,word_index) values(u,p_library,sig,p_index) on conflict do nothing;
select * into r from public.rw_book_screening where student=u and library=p_library and signature=sig for update;
if p_action='reveal' then
 update public.rw_book_screening set revealed=gen_random_uuid(),updated_at=now() where student=u and library=p_library and signature=sig returning * into r;
 return jsonb_build_object('word',w->>'en','meaning',w->>'zh','token',r.revealed);
elsif p_action='confirm' then
 if p_token is null or r.revealed is distinct from p_token then raise exception '请先点认识并核对词义';end if;
 update public.rw_book_screening set familiar=true,decided=true,updated_at=now() where student=u and library=p_library and signature=sig;
elsif p_action='unknown' then
 update public.rw_book_screening set familiar=false,decided=true,revealed=null,updated_at=now() where student=u and library=p_library and signature=sig;
else raise exception '不支持的操作';end if;
return jsonb_build_object('ok',true);
end $$;
revoke all on function public.rw_screen_book(text,uuid,int,uuid) from public,anon;
grant execute on function public.rw_screen_book(text,uuid,int,uuid) to authenticated;
create or replace function rw_private.screen_item(p_item uuid,p_student uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare i public.rw_weekly_items;t public.rw_weekly_targets;l uuid;words jsonb;result jsonb;
begin
select * into i from public.rw_weekly_items where id=p_item;
select * into t from public.rw_weekly_targets where id=i.target;
select g.library into l from public.rw_class_goals g where g.id=t.goal;
if t.kind<>'vocabulary' or not exists(select 1 from public.rw_book_screening where student=p_student and library=l and familiar and decided) then
 return jsonb_build_object('total',i.end_index-i.start_index+1,'done',(select count(*) from public.rw_weekly_checks c where c.item=i.id and c.student=p_student and c.word_index between i.start_index and i.end_index),'skipped',0,'screening_signature',null);
end if;
select g.words into words from public.rw_class_goals g where g.id=t.goal;
select jsonb_build_object('total',count(*) filter(where not coalesce(r.familiar and r.decided,false)),
'done',count(*) filter(where not coalesce(r.familiar and r.decided,false) and c.item is not null),
'skipped',count(*) filter(where r.familiar and r.decided),
'screening_signature',md5(coalesce(string_agg(x.idx::text,',' order by x.idx) filter(where not coalesce(r.familiar and r.decided,false)),''))) into result
from jsonb_array_elements(words) with ordinality x(w,idx)
left join public.rw_book_screening r on r.student=p_student and r.library=l and r.signature=rw_private.screen_signature(x.w)
left join public.rw_weekly_checks c on c.student=p_student and c.item=p_item and c.word_index=x.idx
where x.idx between i.start_index and i.end_index;
return result;
end $$;
revoke all on function rw_private.screen_item(uuid,uuid) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION rw_private.weekly(p_action text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare u uuid:=auth.uid();m public.rw_members;g public.rw_class_goals;t public.rw_weekly_targets;it public.rw_weekly_items;s public.rw_class_sessions;today date:=(now() at time zone 'Asia/Shanghai')::date;wk date;cohort_name text;a int;b int;d int;lo int;hi int;n int;id uuid;idx int;indices int[];questions jsonb:='[]';w jsonb;opts jsonb;data jsonb;
begin
 select * into m from public.rw_members where user_id=u;
 if u is null or m.user_id is null or m.role not in ('teacher','student') or (m.role='student' and not m.password_changed) then raise exception '请先登录并完成首次改密';end if;
 if p_action='publish' then
  if m.role<>'teacher' then raise exception '只有教师可以发布周任务';end if;
  id:=(p->>'id')::uuid;wk:=(p->>'week')::date;a:=(p->>'start')::int;b:=(p->>'end')::int;
  select * into g from public.rw_class_goals where rw_class_goals.id=(p->>'goal')::uuid for share;
  if id is null or g.id is null or wk is null or extract(isodow from wk)<>1 or wk<date_trunc('week',today)::date then raise exception '请选择本周或未来的周一和有效课堂目标';end if;
  if a is null or b is null or a<g.start_index or b>g.end_index or b<a then raise exception '范围须在课堂目标之内';end if;
  if p->>'kind' is null or p->>'kind' not in ('vocabulary','review','transform') or p->>'mode' is null or p->>'mode' not in ('reading','writing') or (p->>'kind'='transform' and p->>'mode'<>'writing') then raise exception '任务类型或题型不正确';end if;
  perform pg_advisory_xact_lock(hashtextextended(id::text,55));
  select * into t from public.rw_weekly_targets where rw_weekly_targets.id=id;
  if found then
   if t.created_by<>u or t.goal<>g.id or t.week_start<>wk or t.kind<>p->>'kind' or t.mode<>p->>'mode' or t.start_index<>a or t.end_index<>b then raise exception '发布编号冲突';end if;
   return jsonb_build_object('id',id);
  end if;
  perform pg_advisory_xact_lock(hashtextextended(g.id::text||wk::text|| (p->>'kind') || (p->>'mode') ||a::text||':'||b::text,57));
  select * into t from public.rw_weekly_targets wt where wt.goal=g.id and wt.week_start=wk and wt.kind=p->>'kind' and wt.mode=p->>'mode' and wt.start_index=a and wt.end_index=b;
  if found then return jsonb_build_object('id',t.id);end if;
  insert into public.rw_weekly_targets(id,cohort,week_start,goal,kind,mode,start_index,end_index,created_by) values(id,g.cohort,wk,g.id,p->>'kind',p->>'mode',a,b,u);
  n:=b-a+1;
  for d in 0..4 loop
   lo:=a+floor(n*d/5.0)::int;hi:=a+floor(n*(d+1)/5.0)::int-1;
   if hi>=lo then insert into public.rw_weekly_items(target,due_date,start_index,end_index) values(id,wk+d,lo,hi);end if;
  end loop;
  return jsonb_build_object('id',id);
 end if;
 if p_action='list' then
  cohort_name:=case when m.role='teacher' then p->>'cohort' else m.cohort end;
  wk:=coalesce((p->>'week')::date,date_trunc('week',today)::date);
  if extract(isodow from wk)<>1 then raise exception '日期须为周一';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'target',wt.id,'date',i.due_date,'start',i.start_index,'end',i.end_index,'kind',wt.kind,'mode',wt.mode,'title',cg.title,'goal',cg.id)||rw_private.screen_item(i.id,u) order by i.due_date,wt.created_at),'[]') into data
  from public.rw_weekly_items i join public.rw_weekly_targets wt on wt.id=i.target join public.rw_class_goals cg on cg.id=wt.goal
  where wt.cohort=cohort_name and (wt.week_start=wk or (m.role='student' and i.due_date<today and wt.week_start<wk and (select count(*) from public.rw_weekly_checks c where c.item=i.id and c.student=u)<i.end_index-i.start_index+1));
  return jsonb_build_object('today',today,'week',wk,'cohort',cohort_name,'items',data,'oral_dates',(select coalesce(jsonb_agg(d order by d),'[]'::jsonb) from (select distinct (x->>'date')::date d from jsonb_array_elements(data) x where (x->>'date')::date<=today and not exists(select 1 from rw_private.withdrawn_oral_weeks w where (x->>'date')::date between w.week_start and w.week_start+6)) dates),'targets',(select coalesce(jsonb_agg(jsonb_build_object('id',wt.id,'title',cg.title,'start',wt.start_index,'end',wt.end_index,'kind',wt.kind,'mode',wt.mode) order by wt.created_at),'[]') from public.rw_weekly_targets wt join public.rw_class_goals cg on cg.id=wt.goal where wt.cohort=cohort_name and wt.week_start=wk));
 end if;
 if p_action='begin' then
  if m.role<>'student' then raise exception '请用学生账号完成周任务';end if;
  id:=(p->>'id')::uuid;
  if id is null then raise exception '缺少测试编号';end if;
  perform pg_advisory_xact_lock(hashtextextended(id::text,56));
  select * into it from public.rw_weekly_items where rw_weekly_items.id=(p->>'item')::uuid;
  select * into t from public.rw_weekly_targets where rw_weekly_targets.id=it.target;
  select * into g from public.rw_class_goals where rw_class_goals.id=t.goal for share;
  if it.id is null or t.cohort is distinct from m.cohort then raise exception '无法访问这个班级任务';end if;
  if it.due_date>today then raise exception '任务尚未到安排日期';end if;
  if t.kind='vocabulary' and t.pronunciation_required and not exists(select 1 from public.rw_pronunciation_sessions ps where ps.student=u and ps.item=it.id and ps.revision=g.revision and ps.state->>'phase'='complete') then raise exception '请先完成本次发音过关';end if;
  if it.start_index<g.start_index or it.end_index>g.end_index then raise exception '课堂范围已调整，请老师恢复该任务范围后继续';end if;
  select * into s from public.rw_class_sessions where rw_class_sessions.id=id;
  if found then
   if s.actor<>u or s.weekly_item is distinct from it.id then raise exception '测试编号冲突';end if;
   if s.revision<>g.revision then raise exception '课堂目标已更新，请重新进入任务';end if;
   return to_jsonb(s);
  end if;
  select array_agg(i order by random()) into indices from generate_series(it.start_index,it.end_index)i where not (t.kind='vocabulary' and rw_private.screen_familiar(u,g.library,g.words->(i-1))) and not exists(select 1 from public.rw_weekly_checks c where c.item=it.id and c.student=u and c.word_index=i);
  if coalesce(cardinality(indices),0)=0 then raise exception '该任务已完成';end if;
  foreach idx in array indices loop
   w:=g.words->(idx-1);opts:='[]';
   if t.mode='reading' then
    select coalesce(jsonb_agg(jsonb_build_object('en',en,'zh',zh)),'[]') into opts from (select distinct on(x->>'zh') x->>'en' en,x->>'zh' zh from jsonb_array_elements(g.words)x where x->>'zh'<>w->>'zh' and rw_private.mastery_norm(x->>'en')<>rw_private.mastery_norm(w->>'en') and coalesce(x->>'zh','')<>'')d;
    select coalesce(jsonb_agg(x),'[]') into opts from (select x from jsonb_array_elements(opts)x order by random() limit 3)d;
    if jsonb_array_length(opts)<3 then raise exception '词书至少需要四个不同释义';end if;
    opts:=opts||jsonb_build_array(jsonb_build_object('en',w->>'en','zh',w->>'zh'));
    select jsonb_agg(x order by random()) into opts from jsonb_array_elements(opts)x;
   end if;
   questions:=questions||jsonb_build_array(jsonb_build_object('index',idx,'word',w,'options',opts));
  end loop;
  insert into public.rw_class_sessions(id,actor,student,goal,revision,mode,indices,questions,weekly_item) values(id,u,u,g.id,g.revision,t.mode,indices,questions,it.id) returning * into s;
  return to_jsonb(s);
 end if;
 raise exception '不支持的周任务操作';
end $function$

;
CREATE OR REPLACE FUNCTION rw_private.teacher_weekly()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare today date:=(now() at time zone 'Asia/Shanghai')::date;
wk date; result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.rw_members where user_id=auth.uid() and role='teacher') then
  raise exception '仅教师可查看学生周任务进度' using errcode='42501';
 end if;
 wk:=today-(extract(isodow from today)::int-1);
 with items as materialized (
  select i.id,i.due_date,i.start_index,i.end_index,t.cohort,t.kind,g.title,t.goal,
   i.end_index-i.start_index+1 total
  from public.rw_weekly_items i join public.rw_weekly_targets t on t.id=i.target
  join public.rw_class_goals g on g.id=t.goal where t.week_start=wk
 ), checks as (
  select c.student,c.item,count(*) done from public.rw_weekly_checks c join items i on i.id=c.item
  where c.word_index between i.start_index and i.end_index group by c.student,c.item
 ), goal_entries as materialized (
  select g.id,x.idx,(x.word->>'en') ~ '\s' phrase
  from public.rw_class_goals g cross join lateral jsonb_array_elements(g.words) with ordinality x(word,idx)
  where g.id in (select goal from items)
 ), day_entries as (
  select distinct i.cohort,i.due_date,i.goal,x.idx,x.phrase
  from items i join goal_entries x on x.id=i.goal and x.idx between i.start_index and i.end_index
 ), days as (
  select cohort,due_date,case when greatest(count(*) filter(where phrase),count(*) filter(where not phrase))>=4 then 3 else 1 end rounds
  from day_entries where not exists(select 1 from rw_private.withdrawn_oral_weeks w where due_date between w.week_start and w.week_start+6) group by cohort,due_date
 ), task_rows as (
  select m.user_id,jsonb_agg(jsonb_build_object('id',i.id,'date',i.due_date,
   'start',i.start_index,'end',i.end_index,'title',i.title,'kind',i.kind,
   'original_total',i.total)||rw_private.screen_item(i.id,m.user_id) order by i.due_date,i.kind,i.id) rows
  from public.rw_members m join items i on i.cohort=m.cohort
  left join checks c on c.item=i.id and c.student=m.user_id
  where m.role='student' group by m.user_id
 ), oral_rows as (
  select m.user_id,jsonb_agg(jsonb_build_object('date',d.due_date,
   'total',coalesce(nullif(jsonb_array_length(o.questions),0),d.rounds),
   'done',least(greatest(coalesce(o.round,0),0),coalesce(nullif(jsonb_array_length(o.questions),0),d.rounds))) order by d.due_date) rows
  from public.rw_members m join days d on d.cohort=m.cohort
  left join public.rw_daily_oral o on o.student=m.user_id and o.day=d.due_date
  where m.role='student' group by m.user_id
 ) select jsonb_build_object('today',today,'week',wk,'end',wk+6,'students',coalesce(jsonb_agg(
   jsonb_build_object('id',m.user_id,'name',m.display_name,'cohort',coalesce(m.cohort,'待分班'),
    'items',coalesce(t.rows,'[]'::jsonb),'oral',coalesce(o.rows,'[]'::jsonb)) order by m.cohort,m.display_name),'[]'::jsonb))
 into result from public.rw_members m left join task_rows t on t.user_id=m.user_id
 left join oral_rows o on o.user_id=m.user_id where m.role='student';
 return result;
end $function$

;
CREATE OR REPLACE FUNCTION public.rw_pronunciation_open(p_item uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.rw_members;i public.rw_weekly_items;t public.rw_weekly_targets;g public.rw_class_goals;s public.rw_pronunciation_sessions;idx jsonb;
begin
select * into m from public.rw_members where user_id=auth.uid();
if m.role is distinct from 'student' or not m.password_changed then raise exception '请用已改密学生账号';end if;
select * into i from public.rw_weekly_items where id=p_item;
select * into t from public.rw_weekly_targets where id=i.target;
if i.id is null or t.cohort is distinct from m.cohort then raise exception '无法访问任务';end if;
if t.kind<>'vocabulary' or not t.pronunciation_required then return jsonb_build_object('required',false);end if;
if i.due_date>(now() at time zone 'Asia/Shanghai')::date then raise exception '任务尚未开始';end if;
select * into g from public.rw_class_goals where id=t.goal;
select coalesce(jsonb_agg(n order by n),'[]'::jsonb) into idx from generate_series(i.start_index,i.end_index)n where not rw_private.screen_familiar(m.user_id,g.library,g.words->(n-1));
if jsonb_array_length(idx)=0 then return jsonb_build_object('required',false);end if;
insert into public.rw_pronunciation_sessions(student,item,revision,words,state)
values(m.user_id,i.id,g.revision,g.words,jsonb_build_object('version',1,'indices',idx,'passed','[]'::jsonb,'queue',idx,'missed','[]'::jsonb,'cursor',0,'round',1,'phase','test')) on conflict do nothing;
select * into s from public.rw_pronunciation_sessions where student=m.user_id and item=i.id and revision=g.revision;
if s.state->'indices' is distinct from idx then
 update public.rw_pronunciation_sessions set version=version+1,state=jsonb_build_object('version',1,'indices',idx,
 'passed',(select coalesce(jsonb_agg(v),'[]'::jsonb) from jsonb_array_elements(s.state->'passed') v where idx @> jsonb_build_array(v)),
 'queue',(select coalesce(jsonb_agg(v),'[]'::jsonb) from jsonb_array_elements(idx) v where not (s.state->'passed' @> jsonb_build_array(v))),
 'missed','[]'::jsonb,'cursor',0,'round',1,'phase',case when s.state->'passed' @> idx then 'complete' else 'test' end)
 where id=s.id returning * into s;
end if;
return to_jsonb(s)||jsonb_build_object('required',true);
end $function$
;
notify pgrst,'reload schema';
commit;
