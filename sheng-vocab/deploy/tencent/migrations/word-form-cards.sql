begin;
create table if not exists rw_private.form_tasks(id uuid primary key,cohort text not null,title text not null,day date not null,questions jsonb not null,teacher uuid not null);
create table if not exists rw_private.form_attempts(id uuid primary key,task uuid not null references rw_private.form_tasks,student uuid not null,idx int not null,answer text not null,ok boolean not null,at timestamptz not null default clock_timestamp());
create index if not exists form_attempt_student on rw_private.form_attempts(task,student,idx,at);
create or replace function public.rw_form_cards(p_action text,p jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.rw_members;t rw_private.form_tasks;result jsonb;q jsonb;idx int;val text;today date:=(now() at time zone 'Asia/Shanghai')::date;
begin
select * into strict m from public.rw_members where user_id=auth.uid();
if p_action='publish' and m.role='teacher' then
 if not exists(select 1 from public.rw_members where cohort=p->>'cohort' and role='student') or nullif(trim(p->>'title'),'') is null or length(p->>'title')>80 or jsonb_typeof(p->'questions') is distinct from 'array' or jsonb_array_length(p->'questions') not between 1 and 100 then raise exception '请检查班级、名称与题目';end if;
 for q in select value from jsonb_array_elements(p->'questions') loop
 if exists(select 1 from unnest(array['base','target','pos','meaning']) k where coalesce(trim(q->>k),'')='') then raise exception '题目字段不完整';end if;end loop;
 insert into rw_private.form_tasks values((p->>'id')::uuid,p->>'cohort',trim(p->>'title'),(p->>'day')::date,p->'questions',m.user_id) on conflict do nothing;return 'true';
elsif p_action='overview' and m.role='teacher' then
 return jsonb_build_object('tasks',(select coalesce(jsonb_agg(to_jsonb(f)-'teacher' order by day desc,title),'[]') from rw_private.form_tasks f where cohort=p->>'cohort'),
 'students',(select coalesce(jsonb_agg(jsonb_build_object('id',user_id,'name',display_name) order by display_name),'[]') from public.rw_members where cohort=p->>'cohort' and role='student' and not is_test),
 'attempts',(select coalesce(jsonb_agg(to_jsonb(a) order by a.at,a.id),'[]') from rw_private.form_attempts a join rw_private.form_tasks f on f.id=a.task join public.rw_members s on s.user_id=a.student where f.cohort=p->>'cohort' and s.cohort=f.cohort and not s.is_test));
end if;
if m.role<>'student' or (not m.password_changed and not rw_private.in_student_view()) then raise exception '需要学生账号';end if;
if p_action='list' then
 select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'date',day,'title',title,'kind','form','total',jsonb_array_length(questions),'done',(select count(distinct a.idx) from rw_private.form_attempts a where a.task=f.id and a.student=m.user_id and ok)) order by day,title),'[]') into result from rw_private.form_tasks f where cohort=m.cohort and day<=today;return result;
end if;
select * into strict t from rw_private.form_tasks where id=(p->>'task')::uuid and cohort=m.cohort and day<=today;
perform pg_advisory_xact_lock(hashtextextended(t.id::text||m.user_id::text,19));
select min(n) into idx from generate_series(0,jsonb_array_length(t.questions)-1)n where not exists(select 1 from rw_private.form_attempts a where a.task=t.id and a.student=m.user_id and a.idx=n and ok);
if p_action='answer' then
 if rw_private.in_student_view() then raise exception '只读预览';end if;
 select to_jsonb(a) into result from rw_private.form_attempts a where a.id=(p->>'id')::uuid and a.student=m.user_id and a.task=t.id;
 if result is null then
 if idx is null or idx is distinct from (p->>'idx')::int then raise exception '进度已更新，请重新进入';end if;
 q:=t.questions->idx;val:=lower(trim(p->>'answer'));if coalesce(val,'')='' or length(val)>128 then raise exception '请输入英文答案';end if;
 insert into rw_private.form_attempts as a values((p->>'id')::uuid,t.id,m.user_id,idx,val,val=lower(q->>'target') or (coalesce(q->>'stem','')<>'' and lower(q->>'stem')||val=lower(q->>'target')),default) returning to_jsonb(a) into result;
 end if;
 return jsonb_build_object('ok',result->'ok','word',case when (result->>'ok')::boolean then t.questions->((result->>'idx')::int)->>'target' end);
elsif p_action<>'open' then raise exception '不支持的操作';end if;
return jsonb_build_object('idx',idx,'total',jsonb_array_length(t.questions),'question',(t.questions->idx)-'target','first',(select count(*) from (select distinct on(a.idx) a.ok from rw_private.form_attempts a where task=t.id and student=m.user_id order by a.idx,at,id)x where ok));
end $$;
revoke all on function public.rw_form_cards(text,jsonb) from public,anon;
grant execute on function public.rw_form_cards(text,jsonb) to authenticated;
do $$declare def text;needle text:='when ''/rest/v1/rpc/rw_weekly''';begin
select pg_get_functiondef('public.rw_student_view(uuid,text,text,jsonb,jsonb)'::regprocedure) into def;
if position('rw_form_cards' in def)=0 then
if position(needle in def)=0 then raise exception '预览接口版本不匹配';end if;
execute replace(def,needle,'when ''/rest/v1/rpc/rw_form_cards'' then if action not in (''list'',''open'') or action is null then raise exception ''只读查看'';end if;result:=public.rw_form_cards(action,p_body->''p''); '||needle);
end if;end $$;
notify pgrst,'reload schema';
commit;
