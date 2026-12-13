-- Test only a temporary run on an existing test account. All effects are rolled back.
begin;
do $$declare u uuid;l uuid;r uuid:=gen_random_uuid();d date:=(now() at time zone 'Asia/Shanghai')::date;w1 jsonb;w2 jsonb;g jsonb;resp jsonb;wrongid uuid:=gen_random_uuid();begin
select user_id into strict u from public.rw_members where is_test and test_active order by user_id limit 1;
select id,words->0,words->1 into strict l,w1,w2 from public.rw_libraries where title='G8完形补充词汇手册373';
perform set_config('request.jwt.claim.sub',u::text,true);
insert into rw_private.cycle_runs(id,student,lib,mode,anchor,stage,day,wl,pl,queue)
values(r,u,l,'cloze',d,0,d,325,48,jsonb_build_array(w1||jsonb_build_object('sig',rw_private.screen_signature(w1),'phase','学习'),w1||jsonb_build_object('sig',rw_private.screen_signature(w1),'phase','检测'),w2||jsonb_build_object('sig',rw_private.screen_signature(w2),'phase','学习')));
insert into rw_private.personal_batches(run,title,indices,review,screen_first,handbook_plan) values(r,'QA vocabulary completion',array[1,2],false,true,true);
select x into g from jsonb_array_elements(rw_private.book_first_goals(u,d))x where x->>'library'=l::text;
if (g->>'practice_total')::int<>2 or (g->>'practice_done')::int<>0 then raise exception 'Incorrect unique workload';end if;
resp:=public.rw_form_cards('answer',jsonb_build_object('task',r,'idx',0,'id',wrongid,'answer','incorrect'));
if resp->>'ok'<>'false' or resp->>'feedback_translation' is null or resp->>'feedback_example' is null then raise exception 'Wrong response feedback missing';end if;
-- Repeating an identical transport request must not append a second retry.
perform public.rw_form_cards('answer',jsonb_build_object('task',r,'idx',0,'id',wrongid,'answer','incorrect'));
if (select jsonb_array_length(queue) from rw_private.cycle_runs where id=r)<>4 then raise exception 'Duplicate answer retried';end if;
perform public.rw_form_cards('answer',jsonb_build_object('task',r,'idx',1,'id',gen_random_uuid(),'answer',w1->>'zh'));
select x into g from jsonb_array_elements(rw_private.book_first_goals(u,d))x where x->>'library'=l::text;
if (g->>'practice_done')::int<>0 then raise exception 'Word credited before pending wrong retry completed';end if;
perform public.rw_form_cards('answer',jsonb_build_object('task',r,'idx',2,'id',gen_random_uuid(),'answer',w2->>'zh'));
select x into g from jsonb_array_elements(rw_private.book_first_goals(u,d))x where x->>'library'=l::text;
if (g->>'practice_done')::int<>1 then raise exception 'Completed word not counted';end if;
perform public.rw_form_cards('answer',jsonb_build_object('task',r,'idx',3,'id',gen_random_uuid(),'answer',w1->>'zh'));
select x into g from jsonb_array_elements(rw_private.book_first_goals(u,d))x where x->>'library'=l::text;
if (g->>'practice_done')::int<>2 or (g->>'practice_total')::int<>2 or g->>'complete'<>'true' then raise exception 'Completion mismatch';end if;
raise notice 'Exact deduplication, retry gate, final coverage and feedback translation checked';
end$$;
rollback;
