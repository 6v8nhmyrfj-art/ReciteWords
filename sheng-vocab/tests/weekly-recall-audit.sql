-- Run with ON_ERROR_STOP on Tencent. No answers or access logs persist.
begin isolation level repeatable read;
do $$
declare d timestamp:=now() at time zone 'Asia/Shanghai'; w date:=date_trunc('week',d)::date;
  teacher uuid; overview jsonb; forms jsonb; r record; n int:=0; nt int:=0; missed int;
begin
 if has_function_privilege('anon','public.rw_recall_task(text,jsonb)','execute')
 or not has_function_privilege('authenticated','public.rw_recall_task(text,jsonb)','execute')
 or has_function_privilege('authenticated','rw_private.publish_recall(timestamp)','execute')
 or has_table_privilege('authenticated','rw_private.recall_tasks','select')
 or has_table_privilege('anon','rw_private.recall_answers','select') then raise exception 'oral access grants';end if;
 -- Include the grading direction in every scheduled publication audit.
 if has_function_privilege('authenticated','rw_private.recall_zh(jsonb,text)','execute')
    or not rw_private.recall_zh('{"en":"protect","zh":"保护"}','保卫')
    or rw_private.recall_zh('{"en":"protect","zh":"保护"}','protect')
    or rw_private.recall_zh('{"en":"protect","zh":"保护"}','不保护')
 then raise exception 'oral grading contract';end if;
 -- The launch week was backfilled Thursday. Later weeks still start Monday at 10.
 if d<timestamp '2026-12-17 16:00' then
  if exists(select from rw_private.recall_tasks where wk=w) then raise exception 'premature weekly recall';end if;
  raise notice 'No early weekly recall before the scheduled release';return;
 end if;
 if rw_private.publish_recall(d)<>0 then raise exception 'weekly recall missing on replay';end if;
 if w>=date '2026-12-28' then perform rw_private.audit_month50(w);return;end if;
 -- Full membership, order and disjoint day slices. Current enrolment can change
 -- after a publication. Check old assignments against their frozen pool too.
 with candidates as (
  select m.user_id u,w0.sig,w0.seq,row_number() over(partition by m.user_id order by w0.seq) i,
   count(*) over(partition by m.user_id) qty
  from public.rw_members m join rw_private.pool_words w0 on w0.student=m.user_id and w0.wk=w and w0.required
  where w0.personal_volume is null and ((m.role='student' and m.cohort<>'MySelf' and (not m.is_test or m.test_active)
   and rw_private.in_class(m.user_id) and rw_private.desk_enabled(m.user_id,w,2)) or exists(select from rw_private.recall_tasks t where t.student=m.user_id and t.wk=w))
 ), expected as (
  select u,sig,case when qty<=2 then i when i<=round(qty*.30) then 1 when i<=round(qty*.60) then 2 else 3 end part from candidates
 ), actual as (
  select student u,sig,part from rw_private.recall_tasks t cross join lateral unnest(t.words) v(sig) where t.wk=w
 )
 select count(*) into missed from ((select * from expected except all select * from actual)
    union all (select * from actual except all select * from expected)) differences;
 if missed<>0 then raise exception 'weekly oral scope differences %',missed;end if;
 if exists(select from rw_private.recall_tasks t where t.wk=w and
  (t.hits<>(select count(*) from rw_private.recall_answers a where a.task=t.id and a.ok) or t.day<>w+t.part))
 then raise exception 'recall answers or date mismatch';end if;
 select user_id into strict teacher from public.rw_members where role='teacher';
 perform set_config('request.jwt.claim.sub',teacher::text,true);overview:=public.rw_teacher_weekly();
 for r in select m.user_id u,m.is_test from public.rw_members m
   where m.role='student' and m.cohort<>'MySelf' and (not m.is_test or m.test_active) and rw_private.in_class(m.user_id) loop
  if r.is_test then
   if exists(select from jsonb_array_elements(overview->'students') st where st->>'id'=r.u::text) then raise exception 'test counted';end if;
   perform set_config('request.jwt.claim.sub',r.u::text,true);
   forms:=public.rw_form_cards('list','{"upcoming":true,"book_goals":true,"pool_v1":true}');
   if exists(select from rw_private.recall_tasks t where t.student=r.u and t.wk=w
    and (public.rw_recall_task('open',jsonb_build_object('task',t.id,'direction','en-zh'))->>'direction') is distinct from 'en-zh')
   then raise exception 'unexpected oral direction';end if;
   nt:=nt+1;
  else
   perform set_config('request.jwt.claim.sub',teacher::text,true);
   forms:=public.rw_student_view(r.u,'/rest/v1/rpc/rw_form_cards','POST','{}','{"p_action":"list","p":{"upcoming":true,"book_goals":true,"pool_v1":true}}');
   n:=n+1;
  end if;
  if exists(select from rw_private.recall_tasks t where t.student=r.u and (t.wk=w or t.hits<cardinality(t.words))
   and (select count(*) from jsonb_array_elements(forms) f where f->>'id'=t.id::text and f->>'recall'='true'
   and f->>'date'=t.day::text and f->>'done'=t.hits::text and f->>'total'=cardinality(t.words)::text
   and (f->>'upcoming')::boolean=(t.day>d::date))<>1) then raise exception 'oral student visible differences';end if;
  if not r.is_test and exists(select from rw_private.recall_tasks t where t.student=r.u and t.wk=w
   and (select count(*) from jsonb_array_elements(overview->'students') st cross join lateral jsonb_array_elements(st->'items') it
    where st->>'id'=r.u::text and it->>'id'=t.id::text and it->>'recall'='true'
    and it->>'done'=t.hits::text and it->>'total'=cardinality(t.words)::text)<>1) then raise exception 'oral overview differences';end if;
 end loop;
 raise notice 'Oral assignment differences %, real roster %, active tests %, tasks %',missed,n,nt,(select count(*) from rw_private.recall_tasks where wk=w);
end$$;
rollback;
