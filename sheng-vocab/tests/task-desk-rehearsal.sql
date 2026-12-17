-- Run with ON_ERROR_STOP. Uses a real roster inside a rolled-back transaction only.
begin;
do $$
declare teacher uuid;u uuid;g text;today date:=(now() at time zone 'Asia/Shanghai')::date;
 mon date:=date_trunc('week',today::timestamp)::date;l public.rw_libraries;plan jsonb;k int;r jsonb;x rw_private.desk_tasks;item jsonb;result0 jsonb;
begin
 select user_id into strict teacher from public.rw_members where role='teacher';
 select m.user_id,m.cohort into strict u,g from public.rw_members m where not is_test and role='student' and password_changed and rw_private.in_class(user_id)
 and exists(select from rw_private.pool_words w where w.student=m.user_id and w.wk=mon and required and personal_volume is null)
 and exists(select from rw_private.recall_tasks a where a.student=m.user_id and a.wk=mon and a.part=3)
 and exists(select from public.rw_members t where t.cohort=m.cohort and t.is_test and t.test_active) limit 1;
 perform set_config('request.jwt.claim.sub',u::text,true);
 begin perform public.rw_teacher_desk('status');raise exception 'student can publish';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',teacher::text,true);
 r:=public.rw_teacher_desk('status')->'rules';
 perform public.rw_teacher_desk('rules',r||'{"oral":false}'::jsonb);
 perform rw_private.desk_pool(today,array[u]);
 perform rw_private.desk_oral(today+time '12:00',array[u]);
 foreach k in array array[0,1,2,3,7,9,11,12,10] loop
  select * into strict l from public.rw_libraries where category=case when k=3 then 'writing' else 'reading' end and jsonb_array_length(words)>10 and (k<>3 or exists(select from jsonb_array_elements(words) w where w->>'kind'='word')) order by jsonb_array_length(words) desc limit 1;
  plan:=jsonb_build_object('id',gen_random_uuid(),'students',array[u],'cohort',g,'kind',k%10,'redo',k<3 or k=7,
    'date',case when k in (11,12) then mon+7 else today end,'library',l.id,'version',l.updated_at,'lo',1,'hi',case when k=10 then jsonb_array_length(l.words) else 3 end,
    'part',case when k=1 or k=2 then 3 end,'text','回滚演练','amount',4,'phrases',0,'sentences',0);
  r:=public.rw_teacher_desk('publish',plan);
  if (r->>'added')::int<>1 or r is distinct from public.rw_teacher_desk('publish',plan) then raise exception 'duplicate';end if;
  if k in (0,1,2,3,7) then
   select * into strict x from rw_private.desk_tasks where origin=(plan->>'id')::uuid and student=u and day=today;
   if exists(select from rw_private.desk_tasks t join public.rw_members m on m.user_id=t.student where t.origin=x.origin and t.student<>u and not m.is_test) or (r->>'tests')::int=0 then raise exception 'scope';end if;
   if not exists(select from jsonb_array_elements(public.rw_teacher_weekly()->'students') a cross join lateral jsonb_array_elements(a->'items') b where b->>'id'=x.id::text) then raise exception 'missing from overview';end if;
   perform set_config('request.jwt.claim.sub',u::text,true);
   if not exists(select from jsonb_array_elements(public.rw_form_cards('list','{"upcoming":true}')) a where a->>'id'=x.id::text) then raise exception 'missing from student';end if;
   item:=jsonb_build_object('task',x.id,'idx',0,'p_index',0,'id',gen_random_uuid(),'answer',case when k=3 then x.cards->0->>'en' else x.cards->0->>'zh' end);
   perform public.rw_desk_practice(case when k=0 then 'list' else 'open' end,item);
   result0:=public.rw_desk_practice(case when k=0 then 'unknown' else 'answer' end,item);
   if k<>0 and result0 is distinct from public.rw_desk_practice('answer',item) then raise exception 'retry';end if;
   if (select done from rw_private.desk_tasks where id=x.id)<>1 then raise exception 'progress %',k;end if;
   perform set_config('request.jwt.claim.sub',teacher::text,true);
  end if;
  raise notice 'task % OK',k;
 end loop;
end$$;
rollback;
