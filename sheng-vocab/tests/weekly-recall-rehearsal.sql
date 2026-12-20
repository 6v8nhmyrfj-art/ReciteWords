-- Rehearse the next scheduled week. Only independent test accounts submit
-- answers. All newly generated plans and all test answers are rolled back.
begin;
do $$
declare now_cn timestamp:=now() at time zone 'Asia/Shanghai';
 w date:=greatest(date '2026-12-21',date_trunc('week',now_cn)::date+14);
 old_w date:=date_trunc('week',now_cn)::date-7; t uuid; x uuid; y uuid; id0 uuid; id1 uuid;
 teacher uuid; info jsonb; req jsonb; res jsonb; ans text; expected int; actual int; tested int:=0; denied bool;
begin
 perform rw_private.publish_pool(w);
 select sum(least(3,n)) into expected from (
  select count(*) n from rw_private.pool_words p join public.rw_members m on m.user_id=p.student
  where p.wk=w and required and personal_volume is null and m.role='student' and m.cohort<>'MySelf'
   and (not is_test or test_active) and rw_private.in_class(m.user_id) group by student
 ) e;
 if rw_private.publish_recall(w-1+time '09:59:59')<>0 or rw_private.publish_recall(w+4+time '10:00')<>0 then raise exception 'schedule guards';end if;
 actual:=rw_private.publish_recall(w-1+time '10:00');
 if actual is distinct from expected or rw_private.publish_recall(w+time '10:15')<>0 then raise exception 'recall release or replay';end if;
 if exists(select from rw_private.recall_tasks r cross join lateral unnest(r.words) s where r.wk=w group by student,s having count(*)>1)
 or exists(select from rw_private.recall_tasks r cross join lateral unnest(r.words) s where r.wk=w
  and not exists(select from rw_private.pool_words p where p.student=r.student and p.sig=s and p.wk=w and p.required))
 or exists(select from rw_private.pool_words p join public.rw_members m on m.user_id=p.student where p.wk=w and p.required and not m.is_test
  and not exists(select from public.rw_book_screening b where b.student=p.student and b.signature=p.sig and b.decided and not b.familiar))
 then raise exception 'personal scope';end if;
 select user_id into strict teacher from public.rw_members where role='teacher';
 for x in select user_id from public.rw_members where is_test and test_active and rw_private.in_class(user_id) and cohort<>'MySelf' loop
  select id into strict t from rw_private.recall_tasks where student=x and wk=w and part=1;
  perform set_config('request.jwt.claim.sub',x::text,true);
  denied:=false;
  begin perform public.rw_recall_task('open',jsonb_build_object('direction','en-zh','task',t));exception when raise_exception then denied:=true;end;
  if denied then raise exception 'published oral not accessible';end if;
  -- Simulate last week's unfinished work, without modifying any previous plan.
  while exists(select from rw_private.pool_words where student=x and wk=old_w) loop old_w:=old_w-7;end loop;
  insert into rw_private.pool_words(student,wk,sig,card,lib,seq,required)
   select student,old_w,sig,card,lib,seq,required from rw_private.pool_words where student=x and wk=w and seq=1;
  insert into rw_private.recall_tasks(student,wk,part,day,words)
   select student,old_w,1,old_w+1,array[sig] from rw_private.pool_words where student=x and wk=old_w returning id into id0;
  if not exists(select from jsonb_array_elements(public.rw_form_cards('list','{"upcoming":true}')) f where f->>'id'=id0::text and f->>'complete'='false')
  then raise exception 'overdue missing';end if;
  select user_id into strict y from public.rw_members where is_test and test_active and user_id<>x limit 1;
  perform set_config('request.jwt.claim.sub',y::text,true);
  denied:=false;
  begin perform public.rw_recall_task('open',jsonb_build_object('direction','en-zh','task',id0));exception when raise_exception then denied:=true;end;
  if not denied then raise exception 'cross student';end if;
  perform set_config('request.jwt.claim.sub',x::text,true);
  info:=public.rw_recall_task('open',jsonb_build_object('direction','en-zh','task',id0));
  if info->>'direction' is distinct from 'en-zh' then raise exception 'direction';end if;
  ans:=info->'words'->0->>'zh';
  req:=jsonb_build_object('direction','en-zh','task',id0,'idx',0,'answer',info->'words'->0->>'en','id',gen_random_uuid(),'ok',true);
  denied:=false;
  begin perform public.rw_recall_task('answer',req-'direction');exception when raise_exception then denied:=true;end;
  if not denied then raise exception 'stale client graded';end if;
  res:=public.rw_recall_task('answer',req);
  if res->>'ok' is distinct from 'false' or res is distinct from public.rw_recall_task('answer',req) then raise exception 'false positive';end if;
  info:=public.rw_recall_task('open',jsonb_build_object('direction','en-zh','task',id0));
  if info->'words'->0->>'passed' is distinct from 'false' or info->>'done'<>'0' then raise exception 'resume';end if;
  req:=jsonb_build_object('direction','en-zh','task',id0,'idx',0,'answer',ans||'。','id',gen_random_uuid());
  res:=public.rw_recall_task('answer',req);
  if res->>'ok' is distinct from 'true' or res is distinct from public.rw_recall_task('answer',req)
    or (select hits from rw_private.recall_tasks where id=id0)<>1 then raise exception 'answer or replay';end if;
  if exists(select from jsonb_array_elements(public.rw_form_cards('list','{"upcoming":true}')) f where f->>'id'=id0::text)
    or not exists(select from jsonb_array_elements(public.rw_form_cards('list','{"history":"completed"}')) f where f->>'id'=id0::text)
  then raise exception 'cross-week history';end if;
  perform set_config('request.jwt.claim.sub',teacher::text,true);
  if jsonb_array_length(public.rw_task_history(x,null,null,id0::text))<>2 or public.rw_today_checkin() ? x::text then raise exception 'teacher details';end if;
  tested:=tested+1;
 end loop;
 if tested=0 then raise exception 'no active test logins';end if;
 raise notice 'Rehearsal %: % tasks, % test students, ownership, retry, late completion and history passed',w,actual,tested;
end$$;
rollback;
