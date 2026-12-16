-- Execute with psql ON_ERROR_STOP. No real answers are changed.
begin;
do $$
declare
 d date:=(now() at time zone 'Asia/Shanghai')::date; w date:=date_trunc('week',d::timestamp)::date;
 pupil uuid; teacher uuid; a record; info jsonb; extra_id uuid; first_id uuid; r jsonb; snap jsonb; res jsonb; ans text; key uuid; n int:=0; attempted int:=0; closed boolean:=false;
begin
 select user_id into strict teacher from public.rw_members where role='teacher';
 if exists(select student from rw_private.pool_words where wk=w group by student having count(*)filter(where required)<>least(case when max(personal_volume) is null then 200 else 600 end,count(*))) then raise exception 'cap';end if;
 if exists(select from rw_private.pool_runs z where z.wk=w and z.part=3 and (
 z.size<>(select count(*) from rw_private.pool_words p where p.student=z.student and p.wk=w and p.required)
 or exists(select from rw_private.pool_words p where p.student=z.student and p.wk=w and p.required and not p.sig=any(z.words)))) then raise exception 'Thursday scope';end if;
 if exists(select from rw_private.pool_runs z cross join lateral unnest(z.words[1:z.size]) x where z.wk=w and z.part<3 group by student,x having count(*)>1) then raise exception 'duplicate';end if;
 if exists(select from rw_private.pool_runs z cross join lateral unnest(z.words[1:z.size]) x join rw_private.pool_words p on p.student=z.student and p.wk=z.wk and p.sig=x where z.wk=w and (z.part<4) is distinct from p.required) then raise exception 'overlap';end if;
 for a in select distinct on(m.cohort) m.user_id,m.cohort,z.id from public.rw_members m join rw_private.pool_runs z on z.student=m.user_id where z.wk=w and z.day<=d and z.part<4 and not is_test order by m.cohort,z.day desc loop
  perform set_config('request.jwt.claim.sub',teacher::text,true);
  info:=public.rw_student_view(a.user_id,'/rest/v1/rpc/rw_form_cards','POST','{}',jsonb_build_object('p_action','open','p',jsonb_build_object('task',a.id)));
  if not (info ? 'question') then raise exception 'missing preview';end if;
  n:=n+1;
 end loop;
 for pupil in select user_id from public.rw_members where is_test and test_active and rw_private.in_class(user_id) loop
  perform set_config('request.jwt.claim.sub',pupil::text,true);
  select id into strict first_id from rw_private.pool_runs where student=pupil and wk=w and part=3;
  if d<w+3 then
   closed:=false;
   begin perform public.rw_form_cards('open',jsonb_build_object('task',first_id));exception when raise_exception then closed:=true;end;
   if not closed then raise exception 'early access';end if;
  end if;
  select rw_private.week_task_counts(pupil,d) into snap;
  info:=public.rw_form_cards('pool_add','{"amount":10}');
  extra_id:=(info->>'id')::uuid;
  if extra_id is null or public.rw_form_cards('pool_add','{"amount":20}')->>'id'<>extra_id::text then raise exception 'double submit';end if;
  r:=public.rw_form_cards('open',jsonb_build_object('task',extra_id));
  key:=gen_random_uuid();
  res:=public.rw_form_cards('answer',jsonb_build_object('task',extra_id,'idx',r->'idx','id',key,'answer','__wrong__'));
  if (res->>'ok')::bool or res is distinct from public.rw_form_cards('answer',jsonb_build_object('task',extra_id,'idx',r->'idx','id',key,'answer','__wrong__')) then raise exception 'retry';end if;
  r:=public.rw_form_cards('open',jsonb_build_object('task',extra_id));
  select case when (p.card->>'writing')::boolean then p.card->>'en' else p.card->>'zh' end into strict ans
   from rw_private.pool_runs z join rw_private.pool_words p on p.student=z.student and p.wk=z.wk and p.sig=z.words[z.cursor+1] where z.id=extra_id;
  res:=public.rw_form_cards('answer',jsonb_build_object('task',extra_id,'idx',r->'idx','id',gen_random_uuid(),'answer',ans));
  if res->>'ok'<>'true' or snap is distinct from rw_private.week_task_counts(pupil,d) then raise exception 'extra affected required progress';end if;
  attempted:=attempted+1;
 end loop;
 if has_function_privilege('authenticated','rw_private.publish_pool(date)','execute') or has_table_privilege('anon','rw_private.pool_answers','select') then raise exception 'privileges';end if;
 raise notice 'Preview cohorts %, test students %, cap, Thursday, duplicate, optional, retries and authorization passed',n,attempted;
end$$;
rollback;
