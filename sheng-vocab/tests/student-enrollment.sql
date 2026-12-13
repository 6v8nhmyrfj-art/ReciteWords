-- Run with psql ON_ERROR_STOP. Isolated simulation on a test identity only.
begin;
do $$
declare t uuid; u uuid; a uuid; rec jsonb; day0 date:=(now() at time zone 'Asia/Shanghai')::date;
    prior uuid; state text; grp text; sample uuid; word text;
begin
 select user_id into strict t from public.rw_members where role='teacher';
 select user_id,cohort into strict u,grp from public.rw_members where is_test and test_active order by user_id limit 1;
 perform set_config('request.jwt.claim.sub',t::text,true);
 begin
  perform public.rw_enrollment('pause',u);
  raise exception 'test account was accepted' using errcode='22000';
 exception when raise_exception then null;end;
 update public.rw_members set is_test=false,test_active=false where user_id=u;
 select id,words->0->>'en' into strict sample,word from public.rw_libraries where jsonb_array_length(words)>0 limit 1;
 perform public.rw_enrollment('pause',u);
 select id into strict prior from rw_private.student_pauses where student=u and resumed_at is null;
 perform public.rw_enrollment('pause',u);
 if not exists(select from rw_private.student_pauses where id=prior and paused_on=day0 and archive_on=(day0+interval '1 month')::date and resumed_at is null)
 then raise exception 'pause not idempotent';end if;
 foreach state in array array['paused','archived'] loop
  if state='archived' then
   update rw_private.student_pauses set paused_on=day0-interval '1 month'-interval '2 days' where id=prior;
  end if;
  select x into strict rec from jsonb_array_elements(public.rw_enrollment()) x where x->>'user_id'=u::text;
  if rec->>'status' is distinct from state or rw_private.in_class(u)
    or exists(select from jsonb_array_elements(public.rw_teacher_class_students('roster',grp)) x where x->>'user_id'=u::text)
  then raise exception 'incorrect roster %',state;end if;
  perform set_config('request.jwt.claim.sub',u::text,true);
  begin
   perform public.rw_enrollment('resume',u,prior);
   raise exception 'student could resume' using errcode='22000';
  exception when insufficient_privilege then null;end;
  perform public.rw_mastery_books();
  a:=gen_random_uuid();
  if public.rw_practice(a,'self',sample,0,word,word) is not true then raise exception 'self practice failed';end if;
  if not exists(select from public.rw_answers where student=u and id=a and correct) then raise exception 'answer not saved';end if;
  perform set_config('request.jwt.claim.sub',t::text,true);
  if public.rw_today_checkin() ? u::text then raise exception 'inactive student included in daily check-ins';end if;
 end loop;
 perform public.rw_enrollment('resume',u,prior);
 if not rw_private.in_class(u) or not exists(select from jsonb_array_elements(public.rw_teacher_class_students('roster',grp)) x where x->>'user_id'=u::text)
 then raise exception 'resume failed';end if;
 perform public.rw_enrollment('pause',u);
 begin
  perform public.rw_enrollment('resume',u,prior);
  raise exception 'stale resume accepted' using errcode='22000';
 exception when raise_exception then null;end;
 if has_function_privilege('anon','public.rw_enrollment(text,uuid,uuid)','EXECUTE')
  or has_table_privilege('authenticated','rw_private.student_pauses','SELECT') then raise exception 'grant leak';end if;
 raise notice 'PASS pause / duplicate / calendar archive / resume / stale request / private access / both states self practice and save';
end $$;
rollback;
