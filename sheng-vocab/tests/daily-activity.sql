begin;
do $$
declare pupil uuid;lib uuid:=gen_random_uuid();w text:='qa_'||gen_random_uuid()::text;v jsonb;tok uuid;before_total int;after_total int;rejected boolean;
begin
 select user_id into pupil from rw_members where role='student' and password_changed and not is_test limit 1;
 perform set_config('request.jwt.claim.sub',pupil::text,true);
 before_total:=(rw_passed_periods()->'day'->>'total')::int;
 insert into rw_libraries(id,title,words) values(lib,'Rollback activity fixture',jsonb_build_array(jsonb_build_object('en',w,'zh','测试')));
 v:=rw_screen_book('reveal',lib,0);tok:=(v->>'token')::uuid;
 if (rw_passed_periods()->'day'->>'total')::int<>before_total then raise exception 'Reveal was counted';end if;
 perform rw_screen_book('confirm',lib,0,tok);
 if (rw_passed_periods()->'day'->>'total')::int<>before_total+1 then raise exception 'Screening missing';end if;
 perform rw_screen_book('unknown',lib,0);
 insert into rw_answers(id,student,word,correct) values(gen_random_uuid(),pupil,upper(w),true),(gen_random_uuid(),pupil,w,true);
 if (rw_passed_periods()->'day'->>'total')::int<>before_total+1 then raise exception 'Duplicates across sources counted';end if;
 insert into rw_answers(id,student,word,correct) values(gen_random_uuid(),pupil,w||'_wrong',false);
 if (rw_passed_periods()->'day'->>'total')::int<>before_total+1 then raise exception 'Wrong answer counted';end if;
 v:=rw_passed_periods();
 if (select sum((x->>'total')::int) from jsonb_array_elements(v->'day'->'points')x)<>(v->'day'->>'total')::int then raise exception 'Chart does not reconcile';end if;
 if jsonb_array_length(v->'day'->'points')<>24 or jsonb_array_length(v->'year'->'points')<>12 then raise exception 'Wrong bucket count';end if;
 insert into rw_screening_activity(student,day,word,at) values(pupil,(now() at time zone 'Asia/Shanghai')::date-1,w,now()-interval '1 day');
 if (rw_passed_periods()->'day'->>'total')::int<>before_total+1 then raise exception 'Prior day leaked';end if;
 perform set_config('request.jwt.claim.sub','',true);rejected:=false;
 begin perform rw_passed_periods();exception when insufficient_privilege then rejected:=true;end;
 if not rejected then raise exception 'Anonymous read accepted';end if;
 raise notice 'PASS screening decision, correct/incorrect answers, cross-source/day deduplication, chart totals, authorization; fixtures rolled back';
end $$;
rollback;
