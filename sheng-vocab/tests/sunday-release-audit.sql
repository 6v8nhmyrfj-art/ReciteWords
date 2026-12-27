-- Verify the published next week on Sunday. All test submissions roll back.
begin isolation level repeatable read;
set local statement_timeout='150s';
do $$
declare local_now timestamp:=now() at time zone 'Asia/Shanghai';
 week0 date:=date_trunc('week',local_now)::date+7;
 m record; teacher uuid; forms jsonb; n int:=0; t int:=0; cr int:=0; co int:=0; cnt int:=0; u uuid;
 rid uuid; q jsonb; req jsonb; res jsonb; ans text;
begin
 if rw_private.release_day(week0-1+time '02:59:59') is not null or rw_private.release_day(week0-1+time '03:00') is distinct from week0
 or rw_private.release_day(week0+time '00:00') is distinct from week0 or has_function_privilege('authenticated','rw_private.publish_scheduled(timestamp)','execute')
 then raise exception 'Sunday boundary or grants';end if;
 if rw_private.release_day(local_now) is distinct from week0 then return;end if;
 if week0>=date '2026-12-28' then perform rw_private.audit_month50(week0);end if;
 create temp table simulated on commit drop as
 select user_id,cohort,is_test,count(sig) n from public.rw_members s left join rw_private.pool_words p on p.student=s.user_id and p.wk=week0 and p.required
 where role='student' and cohort<>'MySelf' and (not is_test or test_active) and rw_private.in_class(user_id) group by 1,2,3;
 if rw_private.publish_scheduled(local_now)<>0 then raise exception 'Sunday replay';end if;
 select user_id into strict teacher from public.rw_members where role='teacher';
 if rw_private.publish_pool(week0)<>0 or rw_private.publish_recall(week0+time '10:15')<>0 then raise exception 'replay';end if;
 if week0<date '2026-12-28' and exists(select from simulated s where s.n>200 or s.n<>(select coalesce(sum(size),0) from rw_private.pool_runs r where r.student=s.user_id and r.wk=week0 and r.part<3) or s.n<>(select coalesce(sum(size),0) from rw_private.pool_runs r where r.student=s.user_id and r.wk=week0 and r.part=3) or s.n<>(select coalesce(sum(cardinality(words)),0) from rw_private.recall_tasks r where r.student=s.user_id and r.wk=week0)) then raise exception 'batch sizes';end if;
 for m in select * from simulated loop
  u:=m.user_id;
  if m.is_test then
   perform set_config('request.jwt.claim.sub',u::text,true);
   forms:=public.rw_form_cards('list','{"upcoming":true,"book_goals":true,"pool_v1":true}');
   t:=t+1;
  else
   perform set_config('request.jwt.claim.sub',teacher::text,true);
   forms:=public.rw_student_view(u,'/rest/v1/rpc/rw_form_cards','POST','{}','{"p_action":"list","p":{"upcoming":true,"book_goals":true,"pool_v1":true}}');
   n:=n+1;
   select cr+count(*)filter(where x->>'pool'='true'),co+count(*)filter(where x->>'recall'='true') into cr,co from rw_private.pool_items(u,week0-7,week0-1) x where x->>'complete'='false';
   if exists(select from rw_private.pool_items(u,week0-7,week0-1) x where x->>'complete'='false') then cnt:=cnt+1;end if;
  end if;
  if exists(select from rw_private.pool_items(u,week0-7,week0+6) x where (x->>'complete'='false' or (x->>'date')::date>=week0) and
    ((select count(*) from jsonb_array_elements(forms) f where f->>'id'=x->>'id' and f->>'done'=x->>'done' and f->>'total'=x->>'total' and f->>'date'=x->>'date')<>1
    or ((x->>'date')::date>=week0 and not exists(select from rw_private.weekly_small_tasks(u,week0,week0+6) f where f->>'id'=x->>'id' and f->>'total'=x->>'total')))) then raise exception 'missing or duplicate details';end if;

  if m.is_test and m.n>0 then
   select id into rid from rw_private.pool_runs where student=u and wk=week0 and part=3 and cursor=0;
   if found then
    q:=public.rw_form_cards('open',jsonb_build_object('task',rid));
    select case when (p.card->>'writing')::boolean then p.card->>'en' else p.card->>'zh' end into strict ans
     from rw_private.pool_runs z join rw_private.pool_words p on p.student=z.student and p.wk=z.wk and p.sig=z.words[z.cursor+1] where z.id=rid;
    req:=jsonb_build_object('task',rid,'idx',q->'idx','id',gen_random_uuid(),'answer',ans);
    res:=public.rw_form_cards('answer',req);
    if res->>'ok' is distinct from 'true' or res is distinct from public.rw_form_cards('answer',req) then raise exception 'advance review';end if;
   end if;
   select id into rid from rw_private.recall_tasks where student=u and wk=week0 and hits=0 order by day desc limit 1;
   if found then
    q:=public.rw_recall_task('open',jsonb_build_object('task',rid,'direction','en-zh'));
    req:=jsonb_build_object('task',rid,'direction','en-zh','idx',0,'id',gen_random_uuid(),'answer',q->'words'->0->>'zh');
    res:=public.rw_recall_task('answer',req);
    if res->>'ok' is distinct from 'true' or res is distinct from public.rw_recall_task('answer',req) then raise exception 'advance oral';end if;
   end if;
  end if;
 end loop;
 raise notice 'Compared teacher/student sources for % real + % tests. Unfinished weekly review %, oral %, students %',n,t,cr,co,cnt;
end $$;
rollback;
