-- Tencent weekly spoken recall. Run once. Scheduling is owned by weekly-pool-job.sh.
begin;
set local lock_timeout='5s';
create table rw_private.recall_tasks(
 id uuid primary key default gen_random_uuid(),
 student uuid not null references public.rw_members(user_id), wk date not null,
 part smallint not null check(part between 1 and 3), day date not null,
 words text[] not null, hits int not null default 0,
 unique(student,wk,part),check(day=wk+part and extract(isodow from wk)=1),
 check(cardinality(words) between 1 and 200 and hits between 0 and cardinality(words))
);
create index recall_tasks_day on rw_private.recall_tasks(student,day);
create table rw_private.recall_answers(
 request_id uuid primary key, task uuid not null references rw_private.recall_tasks(id),
 idx int not null check(idx>=0), response text not null, ok boolean not null,
 at timestamptz not null default clock_timestamp()
);
create unique index recall_one_pass on rw_private.recall_answers(task,idx) where ok;
create index recall_attempts on rw_private.recall_answers(task,idx,at);
create index recall_answer_time on rw_private.recall_answers(at);
alter table rw_private.recall_tasks enable row level security;
alter table rw_private.recall_answers enable row level security;
revoke all on rw_private.recall_tasks,rw_private.recall_answers from public,anon,authenticated;

-- Only the nominated personal required pool. The original plan stays frozen even
-- when new words are screened or students choose optional work later in the week.
create function rw_private.publish_recall(local_time timestamp) returns int
 language plpgsql security definer set search_path='' as $$
declare monday date:=date_trunc('week',local_time)::date; added int;
begin
 if local_time is null or monday<date '2026-12-21'
 or local_time<monday+time '10:00' or local_time::date>monday+3 then return 0; end if;
 perform pg_advisory_xact_lock(hashtextextended('weekly-recall-'||monday,0));
 with batch as (
  select w.student,w.sig,row_number() over(partition by w.student order by w.seq) i,
    count(*) over(partition by w.student) n
  from rw_private.pool_words w join public.rw_members m on m.user_id=w.student
  where w.wk=monday and w.required and w.personal_volume is null
   and m.role='student' and m.cohort<>'MySelf' and (not m.is_test or m.test_active) and rw_private.in_class(w.student)
   and not exists(select from rw_private.recall_tasks t where t.student=w.student and t.wk=monday)
 ), portions as (
  select *,case when n<3 then i when i<=round(n*.30) then 1 when i<=round(n*.60) then 2 else 3 end::int k
  from batch
 )
 insert into rw_private.recall_tasks(student,wk,part,day,words)
 select student,monday,k,monday+k,array_agg(sig order by i) from portions group by student,k
 on conflict(student,wk,part) do nothing;
 get diagnostics added=row_count;
 return added;
end$$;
revoke all on function rw_private.publish_recall(timestamp) from public,anon,authenticated;

-- Grade the English transcript, never a client-supplied verdict. No recording is stored.
create function rw_private.recall_key(s text) returns text
 language sql immutable strict set search_path='' as $$
 select btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
   translate(lower(normalize(btrim(s),NFKC)),'’‘‐‑','''''--'),
   '[,.!?。[:space:]]+$','','g'),'\m(can''t|cannot)\M','can not','g'),'\mwon''t\M','will not','g'),
   '\m(do|does|did|would|could|should|must|might|is|are|was|were|have|has|had|need)n''t\M','\1 not','g'),
   '[,[:space:]]+',' ','g'))
$$;
revoke all on function rw_private.recall_key(text) from public,anon,authenticated;

create function public.rw_recall_task(p_action text,p jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); t rw_private.recall_tasks; idx0 int; rid uuid; prior rw_private.recall_answers;
  raw text; k text; card0 jsonb; correct boolean; cards jsonb;
begin
 if u is null or rw_private.in_student_view() or not exists(
  select from public.rw_members where user_id=u and role='student' and password_changed and (not is_test or test_active)
 ) then raise exception '请使用学生账号完成口答'; end if;
 select * into t from rw_private.recall_tasks where id=(p->>'task')::uuid and student=u for update;
 if not found then raise exception '找不到这项口答任务'; end if;
 if t.day>(now() at time zone 'Asia/Shanghai')::date then raise exception '尚未到口答日期';end if;
 if p_action='open' then
  select jsonb_agg(jsonb_build_object('en',v.card->>'en','zh',v.card->>'zh','pos',v.card->>'pos',
   'kind',v.card->>'kind','passed',a.passed) order by w.i) into cards
  from unnest(t.words) with ordinality w(sig,i)
  join rw_private.pool_words v on v.student=t.student and v.wk=t.wk and v.sig=w.sig
  left join (select idx,bool_or(ok) passed from rw_private.recall_answers where task=t.id group by idx)a on a.idx=w.i-1;
  if jsonb_array_length(cards) is distinct from cardinality(t.words) then raise exception '请联系老师检查本周词单';end if;
  return jsonb_build_object('words',cards,'done',t.hits);
 end if;
 if p_action is distinct from 'answer' then raise exception '操作无效';end if;
 idx0:=(p->>'idx')::int; rid:=(p->>'id')::uuid; raw:=btrim(p->>'answer');
 if idx0 is null or idx0<0 or idx0>=cardinality(t.words) or rid is null or raw is null or length(raw)>500 then
  raise exception '请检查提交内容';end if;
 select * into prior from rw_private.recall_answers where request_id=rid;
 if found then
  if prior.task<>t.id or prior.idx<>idx0 or prior.response<>raw then raise exception '请刷新任务'; end if;
  return jsonb_build_object('ok',prior.ok);
 end if;
 if exists(select from rw_private.recall_answers where task=t.id and idx=idx0 and ok) then
  raise exception '此词已在其他页面过关，请重新打开任务';end if;
 select card into strict card0 from rw_private.pool_words where student=u and wk=t.wk and sig=t.words[idx0+1];
 k:=rw_private.recall_key(raw);
 correct:=k<>'' and exists(
  select from (
   select card0->>'en' v union all select regexp_split_to_table(card0->>'en','\s+/\s+')
   union all select jsonb_array_elements_text(case when jsonb_typeof(card0->'alternatives')='array' then card0->'alternatives' else '[]' end)
  ) vs where rw_private.recall_key(v)=k
 );
 insert into rw_private.recall_answers(request_id,task,idx,response,ok) values(rid,t.id,idx0,raw,correct);
 if correct then update rw_private.recall_tasks set hits=hits+1 where id=t.id; end if;
 return jsonb_build_object('ok',correct);
end$$;
revoke all on function public.rw_recall_task(text,jsonb) from public,anon;
grant execute on function public.rw_recall_task(text,jsonb) to authenticated;

-- Student list, preview, history, task counts and teacher dashboard share this source.
create function pg_temp.recall_hook(f regprocedure,needle text,patch text) returns void language plpgsql as $$
declare src text:=pg_get_functiondef(f);
begin
 if array_length(string_to_array(src,needle),1)<>2 then raise exception 'Unexpected % version at %',f,needle;end if;
 execute replace(src,needle,patch);
end$$;
select pg_temp.recall_hook('rw_private.pool_items(uuid,date,date)',
 'from rw_private.pool_runs where student=u and day between a and b and part<4 order by day',
 $q$from rw_private.pool_runs where student=u and day between a and b and part<4
 union all select jsonb_build_object('id',id,'date',day,'kind','form','cycle',true,'recall',true,'part',part,
 'title','生词口答 · 第 '||part||' 天','done',hits,'total',cardinality(words),'complete',hits=cardinality(words),
 'upcoming',day>(now() at time zone 'Asia/Shanghai')::date,'planned',day>(now() at time zone 'Asia/Shanghai')::date,'entries',cardinality(words))
 from rw_private.recall_tasks where student=u and day between a and b$q$);
select pg_temp.recall_hook('public.rw_task_history(uuid,date,date,text)','if p_key is not null then',$q$if p_key is not null then
 if exists(select from rw_private.recall_tasks where id::text=p_key and student=p_student) then
  return coalesce((select jsonb_agg(jsonb_build_object('word',v.card->>'en','answer',a.response,'status',case when a.ok then '答对' else '待巩固' end,'at',a.at) order by a.at)
    from rw_private.recall_tasks t join rw_private.recall_answers a on a.task=t.id
    join rw_private.pool_words v on v.student=t.student and v.wk=t.wk and v.sig=t.words[a.idx+1]
    where t.id::text=p_key and t.student=p_student),'[]');
 end if;$q$);
select pg_temp.recall_hook('rw_private.daily_word_events(uuid,timestamptz,timestamptz)','select a.student,a.word,a.at from public.rw_answers a',$q$
 select t.student,v.card->>'en',a.at from rw_private.recall_answers a join rw_private.recall_tasks t on a.task=t.id
 join rw_private.pool_words v on v.student=t.student and v.wk=t.wk and v.sig=t.words[a.idx+1]
 where (p_student is null or t.student=p_student) and a.ok and a.at>=lo and a.at<hi
 union all select a.student,a.word,a.at from public.rw_answers a$q$);
notify pgrst,'reload schema';
commit;
