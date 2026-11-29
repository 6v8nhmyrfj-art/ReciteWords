begin;
do $$
#variable_conflict use_variable
declare teacher uuid;pupil uuid;grp text;lib uuid:=gen_random_uuid();gid uuid;testid uuid:=gen_random_uuid();item uuid;vocab uuid:=gen_random_uuid();review uuid:=gen_random_uuid();vi uuid;ri uuid;sid uuid;oa uuid;today date:=(now() at time zone 'Asia/Shanghai')::date;words jsonb;r jsonb;s jsonb;answers jsonb;denied boolean;idx int;round int;
begin
 select user_id into teacher from rw_members where role='teacher' limit 1;
 select user_id,cohort into pupil,grp from rw_members where role='student' and password_changed and is_test limit 1;
 select jsonb_agg(jsonb_build_object('en','layoutword'||i,'zh','释义'||i,'example','This is layoutword'||i||'.')) into words from generate_series(1,10)i;
 insert into rw_libraries(id,title,words) values(lib,'Rollback layout tests',words);
 perform set_config('request.jwt.claim.sub',teacher::text,true);
 r:=rw_weekly('publish_test',jsonb_build_object('id',testid,'cohort',grp,'library',lib,'date',today+1,'start',1,'end',10));
 perform rw_weekly('publish_test',jsonb_build_object('id',testid,'cohort',grp,'library',lib,'date',today+1,'start',1,'end',10));
 if (select count(*) from rw_weekly_items where target=testid)<>1 then raise exception 'Publication not idempotent';end if;
 select goal into gid from rw_weekly_targets where id=testid;select id into item from rw_weekly_items where target=testid;
 insert into rw_weekly_targets(id,cohort,week_start,goal,kind,mode,start_index,end_index,created_by,pronunciation_required) values(vocab,grp,date_trunc('week',today+1)::date,gid,'vocabulary','reading',1,10,teacher,false),(review,grp,date_trunc('week',today+1)::date,gid,'review','reading',1,10,teacher,false);
 insert into rw_weekly_items(target,due_date,start_index,end_index) values(vocab,today+1,1,10) returning id into vi;
 insert into rw_weekly_items(target,due_date,start_index,end_index) values(review,today+1,1,10) returning id into ri;
 insert into rw_book_screening(student,library,signature,word_index,familiar,decided) values(pupil,lib,rw_private.screen_signature(words->0),0,true,true);
 perform set_config('request.jwt.claim.sub',pupil::text,true);
 r:=rw_weekly('begin',jsonb_build_object('id',gen_random_uuid(),'item',vi));
 if jsonb_array_length(r->'questions')<>9 then raise exception 'Learning did not skip familiar';end if;
 if not exists(select 1 from jsonb_array_elements(rw_weekly('list','{}')->'items')x where x->>'id'=vi::text) then raise exception 'Future learning not listed';end if;
 denied:=false;begin perform rw_weekly('begin',jsonb_build_object('id',gen_random_uuid(),'item',ri));exception when others then denied:=true;end;if not denied then raise exception 'Future review allowed';end if;
 denied:=false;begin perform rw_weekly('begin',jsonb_build_object('id',gen_random_uuid(),'item',item));exception when others then denied:=true;end;if not denied then raise exception 'Future test allowed';end if;
 update rw_weekly_items set due_date=today-1 where id=ri;
 r:=rw_weekly('begin',jsonb_build_object('id',gen_random_uuid(),'item',ri));if jsonb_array_length(r->'questions')<>9 then raise exception 'Makeup review skip incorrect';end if;
 if (rw_private.screen_item(ri,pupil)->>'total')::int<>9 then raise exception 'Review progress total incorrect';end if;
 update rw_weekly_items set due_date=today where id=item;
 for round in 1..2 loop
  sid:=gen_random_uuid();s:=rw_weekly('begin',jsonb_build_object('id',sid,'item',item));
  if jsonb_array_length(s->'questions')<>5 or jsonb_array_length(s->'selected_indices')<>10 or s->>'response_mode'<>'oral' then raise exception 'Test sampling or familiar scope wrong';end if;
  answers:='[]';
  for idx in select (x->>'index')::int from jsonb_array_elements(s->'questions')x loop
   oa:=gen_random_uuid();insert into rw_oral_answers(id,session,actor,question_index,transcript,verdict) values(oa,sid,pupil,idx,'释义',case when round=1 then 'incorrect' else 'correct' end);answers:=answers||jsonb_build_array('oral:'||oa::text);
  end loop;
  r:=rw_classroom('submit',jsonb_build_object('id',gen_random_uuid(),'session',sid,'offset',0,'answers',answers));
  if round=1 and exists(select 1 from rw_weekly_checks where rw_weekly_checks.item=item) then raise exception 'Failed test credited';end if;
  if round=2 and (select count(*) from rw_weekly_checks where rw_weekly_checks.item=item)<>10 then raise exception 'Passed test must credit full range';end if;
 end loop;
 -- Resume/submit cannot bypass the scheduled date either.
 update rw_weekly_items set due_date=today+1 where id=item;
 denied:=false;begin perform rw_classroom('resume',jsonb_build_object('session',sid));exception when others then denied:=true;end;if not denied then raise exception 'Future resume bypass';end if;
 raise notice 'PASS publication retry; future learning; locked review/test/resume; familiar filtering; 50%% oral sampling; failed=0 credit; passed=full scope';
end $$;
rollback;
