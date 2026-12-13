begin;
-- Validate on new, rollback-only test records using existing authorized class identities.
do $$
#variable_conflict use_variable
declare teacher uuid;s uuid;cohort_name text;lib uuid:=gen_random_uuid();pin uuid:=gen_random_uuid();wt uuid;wp uuid:=gen_random_uuid();wr uuid;due date;result jsonb;test_id uuid;orig jsonb;q jsonb;run rw_private.cycle_runs;pb rw_private.personal_batches;
begin
 select user_id into strict teacher from public.rw_members where role='teacher';
 select m.user_id,m.cohort into strict s,cohort_name from public.rw_members m where m.role='student' and not m.is_test and exists(select from public.rw_members t where t.cohort=m.cohort and t.is_test and t.test_active) order by m.user_id limit 1;
 select user_id into strict test_id from public.rw_members where cohort=cohort_name and is_test and test_active limit 1;
 due:=(now() at time zone 'Asia/Shanghai')::date;
 insert into public.rw_libraries(id,title,book,category,words) values(lib,'QA screening review','七年级｜完型填空｜QA','reading','[{"en":"apple","zh":"苹果","pos":"n.","example":"I eat an apple."},{"en":"pear","zh":"梨","pos":"n.","example":"I have a pear."},{"en":"go","zh":"去","pos":"v.","example":"We go to school."},{"en":"read","zh":"阅读","pos":"v.","example":"I read books."},{"en":"run","zh":"跑","pos":"v.","example":"I run fast."},{"en":"swim","zh":"游泳","pos":"v.","example":"I swim every day."}]');
 insert into public.rw_pinned_tasks(id,title,cohort,kind,library,starts_on,created_by,recipient) values(pin,'QA screening',cohort_name,'screening',lib,due,teacher,s);
 set constraints rw_screen_review_publish immediate;
 if (select count(*) from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id where b.screening_review_pin=pin and r.student=s)<>3 then raise exception 'review creation failed';end if;
 if (select count(*) from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id where r.student=test_id and r.lib=lib)<>3 then raise exception 'test review mirror missing';end if;
 if (select count(*) from rw_private.cycle_runs where cycle_runs.lib=lib and student not in(s,test_id))<>0 then raise exception 'wrong class broadcast';end if;
 select r.* into run from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id where b.screening_review_pin=pin and b.screening_review_round=1;
 select * into pb from rw_private.personal_batches where personal_batches.run=run.id;
 if pb.indices<>array[1,2] or run.day<>due+1 then raise exception 'wrong range or date';end if;
 if rw_private.screen_review_queue(run,pb) is not null then raise exception 'must require completed screening';end if;
 -- Simulate screening; the first segment has one familiar and one unfamiliar.
 insert into public.rw_book_screening(student,library,signature,word_index,decided,familiar)
 select s,lib,rw_private.screen_signature(w),n-1,true,n=1 from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n) where l.id=lib;
 q:=rw_private.screen_review_queue(run,pb);
 if jsonb_array_length(q)<>1 or q->0->>'en'<>'pear' then raise exception 'familiar exclusion failed %',q;end if;
 perform set_config('request.jwt.claim.sub',s::text,true);
 -- Test the actual question and answer flow without changing calendar or existing tasks.
 update rw_private.cycle_runs set day=due where id=run.id;
 select * into run from rw_private.cycle_runs where id=run.id;
 result:=rw_private.screen_review_card(run,pb,'open','{}');
 if result->'question'->>'base'<>'pear' or jsonb_array_length(result->'question'->'options')<>4 then raise exception 'question failed';end if;
 select * into run from rw_private.cycle_runs where id=run.id;
 result:=rw_private.screen_review_card(run,pb,'answer',jsonb_build_object('id',gen_random_uuid(),'idx',0,'answer','苹果'));
 if (result->>'ok')::bool or not (result->>'advance')::bool then raise exception 'wrong answer failure';end if;
 select * into run from rw_private.cycle_runs where id=run.id;
 if run.finished or jsonb_array_length(run.queue)<>2 then raise exception 'wrong answer not queued';end if;
 result:=rw_private.screen_review_card(run,pb,'answer',jsonb_build_object('id',gen_random_uuid(),'idx',1,'answer','梨'));
 if not (result->>'ok')::bool then raise exception 'correct answer failure';end if;
 if not (select finished from rw_private.cycle_runs where id=run.id) then raise exception 'review completion failed';end if;
 -- A writing library must use dictation instead of a recognition question.
 wt:=gen_random_uuid();
 insert into public.rw_libraries(id,title,category,words) values(wt,'QA writing','writing','[{"en":"happy","zh":"开心","kind":"word","pos":"adj."}]');
 insert into public.rw_pinned_tasks(id,title,cohort,kind,library,starts_on,created_by,recipient) values(wp,'QA writing',cohort_name,'screening',wt,due,teacher,s);
 insert into public.rw_book_screening(student,library,signature,word_index,decided,familiar) select s,wt,rw_private.screen_signature(w),0,true,false from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) w where l.id=wt;
 select r.* into run from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id where b.screening_review_pin=wp and b.screening_review_round=1;
 update rw_private.cycle_runs set day=due where id=run.id;select * into run from rw_private.cycle_runs where id=run.id;
 select * into pb from rw_private.personal_batches where personal_batches.run=run.id;
 result:=rw_private.screen_review_card(run,pb,'open','{}');
 if result->'question'->>'mode'<>'dictation' or result->'question'->>'meaning'<>'开心' then raise exception 'writing mode incorrect';end if;
 select * into run from rw_private.cycle_runs where id=run.id;
 result:=rw_private.screen_review_card(run,pb,'answer',jsonb_build_object('id',gen_random_uuid(),'idx',0,'answer','happy'));
 if not (result->>'ok')::bool then raise exception 'writing answer failure';end if;
 raise notice 'PASS three segments, real/test isolation, full screening prerequisite, familiar exclusion, four choices, retry, writing dictation (rollback)';
end $$;
rollback;
