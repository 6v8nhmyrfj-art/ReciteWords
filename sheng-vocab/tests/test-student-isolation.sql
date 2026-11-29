begin;
do $$declare teacher uuid;n int;r jsonb;g jsonb;begin
 select user_id into teacher from public.rw_members where role='teacher' limit 1;
 select count(*) into n from public.rw_members where role='student' and not is_test;
 perform set_config('request.jwt.claim.sub',teacher::text,true);
 r:=public.rw_dashboard();if jsonb_array_length(r->'members')<>n then raise exception 'Dashboard counts include tests';end if;
 if exists(select 1 from jsonb_array_elements(r->'answers') a join rw_members m on m.user_id=(a->>'student')::uuid where m.is_test) then raise exception 'Test answers leaked into aggregates';end if;
 r:=public.rw_teacher_weekly();if jsonb_array_length(r->'students')<>n then raise exception 'Weekly counts include tests';end if;
 r:=public.rw_classroom('catalog','{}');if jsonb_array_length(r->'members')<>n then raise exception 'Classroom counts include tests';end if;
 r:=public.rw_test_roster();for g in select * from jsonb_array_elements(r->'groups') loop if jsonb_array_length(g->'students')<>1 then raise exception 'Expected one test per cohort';end if;end loop;
 raise notice 'PASS % real students; each cohort has one independent test identity',n;
end $$;
rollback;
