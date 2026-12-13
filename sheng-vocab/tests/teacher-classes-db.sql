begin;
do $$
declare teacher uuid; pupil uuid; cohort_name text; b jsonb; got jsonb; s jsonb; k int; wrong_count int; test_pupil uuid; book jsonb;
begin
 select user_id into teacher from public.rw_members where role='teacher' limit 1;
 select user_id,cohort into pupil,cohort_name from public.rw_members m where role='student' and not is_test and exists(select from public.rw_book_screening r where r.student=m.user_id and r.decided and not r.familiar) limit 1;
 perform set_config('request.jwt.claim.sub',teacher::text,true);
 for cohort_name in select distinct coalesce(cohort,'待分班') from public.rw_members where role='student' and not is_test loop
  got:=public.rw_teacher_class_students('roster',cohort_name);
  if jsonb_array_length(got)<>(select count(*) from public.rw_members where role='student' and not is_test and coalesce(cohort,'待分班')=cohort_name) then raise exception 'roster mismatch';end if;
  for s in select value from jsonb_array_elements(got) loop
   b:=public.rw_teacher_class_students('books',p_student=>(s->>'user_id')::uuid);
   if (select coalesce(sum((x->>'unknown')::int),0) from jsonb_array_elements(b) x)<>(s->>'unknown')::int then raise exception 'book/roster count mismatch';end if;
   if (public.rw_class_progress((s->>'user_id')::uuid,0)->>'total')::int<>(s->>'passed')::int then raise exception 'pass count mismatch';end if;
  end loop;
 end loop;
 b:=public.rw_teacher_class_students('books',p_student=>pupil);
 for book in select value from jsonb_array_elements(b) loop
  got:=public.rw_teacher_class_students('words',p_student=>pupil,p_library=>(book->>'id')::uuid);
  if (select count(*) from jsonb_array_elements(got->'words') x where x->>'status'='不熟悉')<>(book->>'unknown')::int then raise exception 'detail count mismatch';end if;
 end loop;
 got:=public.rw_teacher_class_students('passes',p_student=>pupil);
 if jsonb_typeof(got->'records')<>'array' then raise exception 'invalid pass shape';end if;
 select user_id into test_pupil from public.rw_members where is_test limit 1;
 if test_pupil is not null then
  begin perform public.rw_teacher_class_students('books',p_student=>test_pupil);raise exception 'test access was not rejected';exception when others then if sqlerrm='test access was not rejected' then raise;end if;end;
 end if;
 perform set_config('request.jwt.claim.sub',pupil::text,true);
 begin perform public.rw_teacher_class_students('roster',cohort_name);raise exception 'student access allowed';exception when insufficient_privilege then null;end;
 raise notice 'PASS teacher roster vs books and class progress for all real students; word detail; student denial; test isolation';
end $$;
-- Auth trigger check on an isolated row; transaction is rolled back.
do $$
declare id uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email,raw_app_meta_data) values(id,'qa-class-'||id||'@students.recitewords.invalid','{"rw_student_name":"回滚验证","rw_student_cohort":"七年级青云班"}');
 if not exists(select 1 from public.rw_members m where m.user_id=id and m.cohort='七年级青云班' and m.role='student' and not m.password_changed and not m.is_test) then raise exception 'enrollment trigger failed';end if;
 raise notice 'PASS atomic class assignment on account creation (rollback)';
end $$;
rollback;
