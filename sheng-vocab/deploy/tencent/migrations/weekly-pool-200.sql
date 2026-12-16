-- Tencent: consolidated weekly review. Apply once before installing the scheduler.
begin;
set local lock_timeout='5s';
create table rw_private.pool_words(
 student uuid not null references public.rw_members(user_id), wk date not null, sig text not null,
 lib uuid not null, card jsonb not null, seq int not null, required boolean not null,
 primary key(student,wk,sig), unique(student,wk,seq),check(not required or seq between 1 and 200)
);
create table rw_private.pool_runs(
 id uuid primary key default gen_random_uuid(), student uuid not null references public.rw_members(user_id),
 wk date not null, day date not null, part int not null, title text not null,
 words text[] not null, cursor int not null default 0, hits int not null default 0,
 size int not null check(size>0), unique(student,wk,part),
 check(cursor between 0 and cardinality(words) and hits between 0 and size)
);
create index pool_run_student_day on rw_private.pool_runs(student,day);
create table rw_private.pool_answers(
 id uuid primary key, run uuid not null references rw_private.pool_runs(id), idx int not null,
 sig text not null, ok boolean not null, response text not null, at timestamptz not null default now(),
 unique(run,idx)
);
create index pool_answer_time on rw_private.pool_answers(at);
create table rw_private.pool_memory(
 student uuid not null, sig text not null, streak int default 0 not null, last_day date,
 observe date, mastered date, missed date, primary key(student,sig)
);
revoke all on rw_private.pool_words,rw_private.pool_runs,rw_private.pool_answers,rw_private.pool_memory from public,anon,authenticated;
alter table rw_private.pool_words enable row level security;
alter table rw_private.pool_runs enable row level security;
alter table rw_private.pool_answers enable row level security;
alter table rw_private.pool_memory enable row level security;

create function rw_private.publish_pool(d date) returns int language plpgsql security definer set search_path='' as $$
declare wk0 date:=date_trunc('week',d::timestamp)::date; added int; 
begin
 if not pg_try_advisory_xact_lock(hashtextextended('weekly-pool-'||wk0,0)) then return 0;end if;
 if d>wk0+3 or (d=wk0 and (now() at time zone 'Asia/Shanghai')::date=d and (now() at time zone 'Asia/Shanghai')::time<time '10:00') then return 0;end if;
 if not exists(select from public.rw_members m where role='student' and (not is_test or test_active)
  and cohort<>'MySelf' and rw_private.in_class(user_id) and not exists(select from rw_private.pool_words w where w.student=m.user_id and w.wk=wk0)
  and (is_test or exists(select from public.rw_book_screening s where s.student=m.user_id and s.decided and not s.familiar))) then return 0;end if;
 -- Materialize the catalog once. A week is a frozen, server-owned snapshot.
 with members as materialized(
  select user_id u,cohort,is_test from public.rw_members m where role='student' and (not is_test or test_active)
  and cohort<>'MySelf' and rw_private.in_class(user_id) and not exists(select from rw_private.pool_words w where w.student=m.user_id and w.wk=wk0)
 ), vocab as materialized (
  select l.id lib,rw_private.screen_signature(w) sig,w||jsonb_build_object('writing',l.category='writing','book',l.title) card
  from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) e(w)
  where nullif(trim(w->>'en'),'') is not null and nullif(trim(w->>'zh'),'') is not null
 ), candidates as materialized(
  select m.u,v.* from members m join public.rw_book_screening s on s.student=m.u and s.decided and not s.familiar
   join vocab v on v.lib=s.library and v.sig=s.signature
  union all
  -- Independent practice material for each class test login, never copied answers.
  select m.u,v.* from members m join rw_private.series_catalog c on c.grade=case when m.cohort like '七年级%' then 7 when m.cohort like '八年级%' then 8 else 9 end
   join vocab v on v.lib=c.library where m.is_test and c.tier=1
 ), unique_words as materialized(
  select distinct on(u,sig) * from candidates order by u,sig,(card->>'writing')::boolean desc,lib
 ), prev as materialized(
  select r.student u,a.sig,max((a.at at time zone 'Asia/Shanghai')::date) studied,
   max((a.at at time zone 'Asia/Shanghai')::date) filter(where not a.ok) missed,
   bool_or(r.day between wk0 and d and b.review) credited
  from rw_private.cycle_runs r join members m on m.u=r.student join rw_private.cycle_answers a on a.run=r.id
  left join rw_private.personal_batches b on b.run=r.id group by 1,2
 ), eligible as (
  select v.*,coalesce(p.credited,false) credited,greatest(p.studied,h.last_day) last_day,
   case when greatest(p.missed,h.missed)>=d-14 and coalesce(h.streak,0)<2 then 1
    when h.observe+7<=d or greatest(h.last_day,p.studied) between d-27 and d-2 then 2
    when greatest(h.last_day,p.studied) is null then 3 else 4 end bucket,
    h.observe
  from unique_words v left join prev p using(u,sig) left join rw_private.pool_memory h on h.student=v.u and h.sig=v.sig
  where h.mastered is null and (h.observe is null or h.observe+7<=d)
 ), ranked as (
  select *,row_number() over(partition by u,bucket order by credited desc,observe nulls last,last_day nulls first,md5(sig||wk0::text||u)) rn
  from eligible
 ), numbered as (
  select *,row_number() over(partition by u order by credited desc,(rn<=case bucket when 1 then 80 when 2 then 60 when 3 then 40 else 20 end) desc,
    last_day nulls first,bucket,rn) n from ranked
 )
 insert into rw_private.pool_words(student,wk,sig,lib,card,seq,required)
 select u,wk0,sig,lib,card||jsonb_build_object('credited',credited),n,n<=200 from numbered;
 get diagnostics added=row_count;
 with batch as (
  select student,sig,seq,count(*) over(partition by student) qty,card
  from rw_private.pool_words w where wk=wk0 and required and not exists(select from rw_private.pool_runs r where r.student=w.student and r.wk=wk0)
 ), chunks as (
  select student,k,array_agg(sig order by md5(sig||student::text||wk0||k)) words
  from batch cross join generate_series(0,3) k
  where wk0+k>=d and (k=3 or (not (card->>'credited')::boolean and k=case when seq<=floor(qty*.30) then 0 when seq<=floor(qty*.60) then 1 else 2 end))
  group by student,k
 )
 insert into rw_private.pool_runs(student,wk,day,part,title,words,size)
 select student,wk0,wk0+k,k,case when k=3 then '周四生词总复习' else '生词复习 · 第 '||(k+1)||' 轮' end,words,cardinality(words) from chunks;
 return added;
end$$;

create function rw_private.pool_summary(u uuid,w date) returns jsonb language sql stable set search_path='' as $$
 with counts as (select count(*) n,count(*) filter(where required) req from rw_private.pool_words where student=u and wk=w),
 covered as (select sig from rw_private.pool_words where student=u and wk=w and required and card->>'credited'='true'
 union select a.sig from rw_private.pool_answers a join rw_private.pool_runs r on r.id=a.run where r.student=u and r.wk=w and r.part<4 and a.ok),
 ex as (select coalesce(sum(size),0) n,coalesce(sum(hits),0) done,
 (array_agg(id) filter(where hits<size))[1] active from rw_private.pool_runs where student=u and wk=w and part>=4)
 select jsonb_build_object('total',c.n,'required',c.req,'reviewed',(select count(*) from covered),
 'remaining',c.n-c.req-ex.n,'extra',ex.done,'chosen',ex.n,'resume',ex.active)
 from counts c,ex where c.n>0
$$;

create function rw_private.pool_items(u uuid,a date,b date) returns setof jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',id,'date',day,'kind','form','cycle',true,'pool',true,'part',part,
 'title',title,'done',hits,'total',size,'complete',hits=size,'upcoming',day>(now() at time zone 'Asia/Shanghai')::date,
 'planned',day>(now() at time zone 'Asia/Shanghai')::date,'entries',size)
 from rw_private.pool_runs where student=u and day between a and b and part<4 order by day
$$;
create function rw_private.pool_card(action text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'Asia/Shanghai')::date; monday date:=date_trunc('week',d::timestamp)::date;
 r rw_private.pool_runs; v rw_private.pool_words; res jsonb; q jsonb; right_answer text; answer text; correct boolean; request_id uuid;
 take int; picked text[]; writing boolean; prior rw_private.pool_answers; read_only boolean:=rw_private.in_student_view();
begin
 if not exists(select from public.rw_members where user_id=u and role='student' and (password_changed or read_only) and (not is_test or test_active)) then raise exception '任务未开放';end if;
 if action='pool_add' then
  if read_only or not rw_private.in_class(u) then raise exception '当前不能加量';end if;
  perform pg_advisory_xact_lock(hashtextextended('pool-extra:'||u,0));
  select * into r from rw_private.pool_runs where student=u and wk=monday and part>=4 and hits<size limit 1;
  if found then return jsonb_build_object('id',r.id,'title',r.title,'cycle',true);end if;
  take:=(p->>'amount')::int;
  if take is null or take<1 then raise exception '请选择有效词数';end if;
  select array_agg(sig order by seq) into picked from (
   select w.sig,w.seq from rw_private.pool_words w where w.student=u and w.wk=monday and not w.required
   and not exists(select from rw_private.pool_runs z where z.student=u and z.wk=monday and z.part>=4 and w.sig=any(z.words))
   order by w.seq limit take
  ) s;
  if cardinality(picked) is distinct from take then raise exception '可加量词数已变化，请刷新';end if;
  insert into rw_private.pool_runs(student,wk,day,part,title,words,size)
    select u,monday,d,greatest(4,coalesce(max(part)+1,4)),'自主加量',picked,take from rw_private.pool_runs where student=u and wk=monday returning * into r;
  return jsonb_build_object('id',r.id,'title',r.title,'cycle',true);
 end if;
 select * into r from rw_private.pool_runs where id=(p->>'task')::uuid and student=u and day<=d for update;
 if not found then raise exception '任务未开放';end if;
 if action='answer' then
  if read_only then raise exception '只读查看';end if;
  request_id:=(p->>'id')::uuid;
  select * into prior from rw_private.pool_answers where run=r.id and id=request_id;
  if found then
   select * into v from rw_private.pool_words where student=u and wk=r.wk and sig=prior.sig;
   return jsonb_build_object('ok',prior.ok,'advance',true,'word',case when (v.card->>'writing')::boolean then v.card->>'en' else v.card->>'zh' end)||case when not prior.ok and not coalesce((v.card->>'writing')::boolean,false) then rw_private.cloze_feedback(v.lib,v.card) else '{}'::jsonb end;
  end if;
  if r.hits>=r.size or r.cursor is distinct from (p->>'idx')::int or nullif(trim(p->>'answer'),'') is null or length(p->>'answer')>1000 then raise exception '进度已变化，请重新进入';end if;
 end if;
 if r.hits<r.size then
  select * into strict v from rw_private.pool_words where student=u and wk=r.wk and sig=r.words[r.cursor+1];
  writing:=coalesce((v.card->>'writing')::bool,false);
 end if;
 if action='answer' then
  answer:=p->>'answer';
  right_answer:=case when writing then v.card->>'en' else v.card->>'zh' end;
  correct:=case when writing then rw_private.mastery_norm(answer)=rw_private.mastery_norm(right_answer) else answer=right_answer end;
  if writing and not correct and jsonb_typeof(v.card->'alternatives')='array' then
    select exists(select from jsonb_array_elements_text(v.card->'alternatives') t where rw_private.mastery_norm(t)=rw_private.mastery_norm(answer)) into correct;
  end if;
  insert into rw_private.pool_answers(id,run,idx,sig,ok,response) values(request_id,r.id,r.cursor,v.sig,correct,answer);
  update rw_private.pool_runs set cursor=cursor+1,hits=hits+correct::int,words=case when correct then words else array_append(words,v.sig) end where id=r.id;
  -- A retry can finish the exercise, but never counts as a first-try memory hit.
  if r.cursor<r.size then
   insert into rw_private.pool_memory as h(student,sig,last_day,streak,missed)
   values(u,v.sig,d,correct::int,case when not correct then d end)
   on conflict(student,sig) do update set
    streak=case when not correct then 0 when h.last_day=d then h.streak else h.streak+1 end,
    last_day=d,missed=case when not correct then d else h.missed end,
    observe=case when not correct then null when h.streak>=1 and h.last_day<d then coalesce(h.observe,d) else h.observe end,
    mastered=case when not correct then null when h.observe+7<=d then d else h.mastered end;
  end if;
  return jsonb_build_object('ok',correct,'word',right_answer,'advance',true)||case when not correct and not writing then rw_private.cloze_feedback(v.lib,v.card) else '{}'::jsonb end;
 end if;
 if r.hits<r.size then
  if writing then
   q:=jsonb_build_object('mode','dictation','stem','','meaning',v.card->>'zh','pos',case when v.card->>'en' like '% %' then '英文短语或句子' else '英文单词' end);
  else
   begin
    q:=rw_private.cloze_card(v.lib,v.card,r.id::text||r.cursor);
   exception when raise_exception then
    q:=rw_private.cloze_card((select library from rw_private.series_catalog where grade=7 and tier=1),v.card,r.id::text||r.cursor);
   end;
   q:=q||jsonb_build_object('mode','cloze','base',v.card->>'en','study',true,'phase',case when r.cursor>=r.size then '错题复习' else r.title end);
  end if;
 end if;
 return jsonb_build_object('question',q,'idx',case when r.hits<r.size then r.cursor end,'total',cardinality(r.words),'original',r.size,
 'first',(select count(*) from rw_private.pool_answers a where a.run=r.id and a.idx<r.size and a.ok));
end$$;

-- Independent retests can bring mastered words back. Leave screening history intact.
create function rw_private.pool_retest() returns trigger language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Asia/Shanghai')::date;
begin
 if tg_table_name='rw_book_tests' then
  if jsonb_typeof(new.answers)='array' then
   update rw_private.pool_memory h set streak=0,observe=null,mastered=null,missed=d,last_day=d where h.student=new.student
    and h.sig in(select md5((x->>'word')||chr(10)||(x->>'meaning')) from jsonb_array_elements(new.answers)x where x->>'correct'='false');
  end if;
 else
  update rw_private.pool_memory h set streak=0,observe=null,mastered=null,missed=d,last_day=d where h.student=new.student
   and h.sig in(select rw_private.screen_signature(w) from jsonb_array_elements(new.words) with ordinality a(w,i) where new.answers->>((i-1)::text)='false');
 end if;
 return new;
end$$;
create trigger pool_mastery_miss after insert on public.rw_book_tests for each row execute function rw_private.pool_retest();
create trigger pool_self_miss after update of finished_at on rw_private.self_vocab_tests for each row when(old.finished_at is null and new.finished_at is not null) execute function rw_private.pool_retest();
revoke all on function rw_private.pool_retest(),rw_private.pool_card(text,jsonb),rw_private.publish_pool(date),rw_private.pool_summary(uuid,date),rw_private.pool_items(uuid,date,date) from public,anon,authenticated;
-- Preserve existing RPC grants and preview checks. Abort if the deployed
-- implementation has drifted rather than silently installing a partial hook.
create function pg_temp.pool_hook(f regprocedure,needle text,patch text) returns void language plpgsql as $$
declare src text:=pg_get_functiondef(f);
begin
 if array_length(string_to_array(src,needle),1)<>2 then raise exception 'Unexpected % version at %',f,needle;end if;
 execute replace(src,needle,patch);
end$$;
select pg_temp.pool_hook('public.rw_form_cards(text,jsonb)','begin
if p_action=''list'' and p->>''history''=''archive'' then',$q$begin
if p_action='pool_add' or (p_action in ('open','answer') and exists(select from rw_private.pool_runs z where z.id=(p->>'task')::uuid)) then
 return rw_private.pool_card(p_action,p);
end if;
if p_action='list' and p->>'history'='archive' then$q$);
select pg_temp.pool_hook('public.rw_form_cards(text,jsonb)','if p->>''book_goals''=''true'' then',$q$
added:=added||coalesce((select jsonb_agg(x) from rw_private.pool_items(u,'-infinity',case when p->>'upcoming'='true' then d+7 else d end)x
 where (x->>'date')::date>=date_trunc('week',d::timestamp)::date or x->>'complete'='false'),'[]'::jsonb);
if p->>'pool_v1'='true' then
 added:=added||jsonb_build_array(jsonb_build_object('book_goal',true,'week_summary',true,'pool_info',coalesce(rw_private.pool_summary(u,date_trunc('week',d::timestamp)::date),'{}')));
end if;
if p->>'book_goals'='true' then$q$);
do $$
declare src text:=pg_get_functiondef('rw_private.weekly_small_tasks(uuid,date,date)'::regprocedure);
begin
 execute regexp_replace(src,'\$function\$\s*$',' union all select x from rw_private.pool_items(u,a,b)x
 $function$');
end$$;
select pg_temp.pool_hook('rw_private.teacher_weekly()', $s$'items',coalesce(t.rows$s$, $s$'pool',rw_private.pool_summary(m.user_id,wk),'items',coalesce(t.rows$s$);
select pg_temp.pool_hook('public.rw_task_history(uuid,date,date,text)','if p_key is not null then',$q$if p_key is not null then
 if exists(select from rw_private.pool_runs where id::text=p_key and student=p_student) then
  return coalesce((select jsonb_agg(jsonb_build_object('word',v.card->>'en','answer',a.response,'status',case when a.ok then '答对' else '答错' end,'at',a.at) order by a.idx)
   from rw_private.pool_runs r join rw_private.pool_answers a on a.run=r.id join rw_private.pool_words v on v.student=r.student and v.wk=r.wk and v.sig=a.sig where r.id::text=p_key and r.student=p_student),'[]');
 end if;$q$);
select pg_temp.pool_hook('rw_private.daily_word_events(uuid,timestamptz,timestamptz)','select a.student,a.word,a.at from public.rw_answers a',$q$
 select r.student,v.card->>'en',a.at from rw_private.pool_answers a join rw_private.pool_runs r on a.run=r.id
 join rw_private.pool_words v on v.student=r.student and v.wk=r.wk and a.sig=v.sig
 where (p_student is null or r.student=p_student) and a.ok and a.at>=lo and a.at<hi
 union all select a.student,a.word,a.at from public.rw_answers a$q$);
-- Retain the independent screening mirror. Its drills are now scheduled by the
-- pooled weekly plan, avoiding three duplicate mandatory sets per book.
select pg_temp.pool_hook('rw_private.ensure_screen_review_tasks(uuid)','-- Fresh publication only;', $q$
 if m.cohort<>'MySelf' then continue;end if;
 -- Fresh publication only;$q$);
-- Class-series promotions use the active cross-book count. Never revoke a
-- teacher's existing pin. The next unfinished book still follows the grade order.
select pg_temp.pool_hook('rw_private.assign_next_handbook(uuid,uuid)',
 $q$select * into nxt from rw_private.handbook_screen_path(p_student) h where h.remaining<>'[]' order by h.level limit 1;$q$,
 $q$if (select count(distinct s.signature) from public.rw_book_screening s
      join public.rw_libraries l on l.id=s.library
      left join rw_private.pool_memory h on h.student=s.student and h.sig=s.signature
      where s.student=p_student and s.decided and not s.familiar and h.mastered is null
       and (h.observe is null or h.observe+7<=d)
       and (rw_private.screen_signature(l.words->s.word_index)=s.signature
          or exists(select from jsonb_array_elements(l.words) e where rw_private.screen_signature(e)=s.signature)))>=150 then return false;end if;
 select * into nxt from rw_private.series_status(p_student) h where h.remaining<>'[]'
  and (select count(*) from rw_private.series_status(p_student) prior where prior.level<h.level and prior.remaining='[]')=h.level-1
  order by h.level limit 1;$q$);
-- Keep completed and started work. Archive superseded automatic reviews only.
do $$
declare d date:=(now() at time zone 'Asia/Shanghai')::date; wk date:=date_trunc('week',d::timestamp)::date;
begin
 perform rw_private.publish_pool(d);
 with superseded as materialized(
 select r.student,r.id,r.day,b.title,cardinality(b.indices) n
 from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id
 join public.rw_members m on m.user_id=r.student
 where m.role='student' and m.cohort<>'MySelf' and (not m.is_test or m.test_active) and rw_private.in_class(m.user_id)
 and r.day between wk and wk+6 and b.review and (b.screening_review_pin is not null or b.handbook_plan or (r.anchor=wk and r.stage between 9 and 12 and b.title like '%生词%复习%'))
 and not r.finished and r.cursor=0 and not exists(select from rw_private.cycle_answers a where a.run=r.id)
 and not exists(select from rw_private.retired_assignment a where a.id=r.id::text)
 for update of r
 ), archived as (
 insert into rw_private.task_archive(student,id,snapshot,complete)
 select student,id::text,jsonb_build_object('title',title,'id',id,'date',day,'kind','form','done',0,'total',n,'planned',true,'archived',true),false from superseded on conflict do nothing returning id
 )
 insert into rw_private.retired_assignment(id) select id::text from superseded on conflict do nothing;
end$$;
notify pgrst,'reload schema';
commit;
