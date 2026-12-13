-- Audit current Beijing week using read-only teacher preview and rollback any access logs.
-- Run on Tencent production as an authorized database operator after each publication.
begin isolation level repeatable read;
do $$declare teacher uuid;overview jsonb;st jsonb;u uuid;forms jsonb;week jsonb;pins jsonb;tp jsonb;sp jsonb;student_items jsonb;actual jsonb;goal jsonb;n int:=0;counts int:=0;pin_count int:=0;mis int:=0;mis_pin int:=0;today_check jsonb;test_member record;expected int;visible int;test_count int:=0;duplicates int:=0;begin
select user_id into strict teacher from public.rw_members where role='teacher';
perform set_config('request.jwt.claim.sub',teacher::text,true);
overview:=public.rw_teacher_weekly();tp:=public.rw_teacher_pinned();today_check:=public.rw_today_checkin();
if exists(select from jsonb_array_elements(tp->'students') x where not rw_private.in_class((x->>'id')::uuid))
 or exists(select from jsonb_array_elements_text(today_check) x where not rw_private.in_class(x::uuid))
 or exists(select from jsonb_array_elements(public.rw_dashboard()->'members') x where not rw_private.in_class((x->>'user_id')::uuid))
then raise exception 'Paused or archived student included';end if;
for st in select value from jsonb_array_elements(overview->'students') loop
 u:=(st->>'id')::uuid;
 if exists(select 1 from public.rw_members where user_id=u and (is_test or not rw_private.in_class(user_id))) then raise exception 'Non-active or test student included';end if;
 perform set_config('request.jwt.claim.sub',teacher::text,true);
 week:=public.rw_student_view(u,'/rest/v1/rpc/rw_weekly','POST','{}','{"p_action":"list","p_payload":{}}');
 forms:=public.rw_student_view(u,'/rest/v1/rpc/rw_form_cards','POST','{}','{"p_action":"list","p":{"upcoming":true,"book_goals":true}}');
 pins:=public.rw_student_view(u,'/rest/v1/rpc/rw_pinned','POST','{}','{"p_action":"list","p_payload":{}}');
 student_items:=coalesce(week->'items','[]')||coalesce((select jsonb_agg(x) from jsonb_array_elements(forms)x where not coalesce((x->>'book_goal')::bool,false)),'[]');
 for goal in select x from jsonb_array_elements(st->'items') x loop
  select x into actual from jsonb_array_elements(student_items)x where x->>'id'=goal->>'id' limit 1;
  if actual is null or actual->>'date' is distinct from goal->>'date' or (not coalesce((actual->>'upcoming')::bool,false) and (actual->>'done' is distinct from goal->>'done' or actual->>'total' is distinct from goal->>'total')) or (coalesce((actual->>'upcoming')::bool,false) and not coalesce((goal->>'planned')::bool,false)) then mis:=mis+1;end if;
  counts:=counts+1;
  if (select count(*) from jsonb_array_elements(st->'items') x where x->>'id'=goal->>'id')>1 then duplicates:=duplicates+1;end if;
 end loop;
 for goal in select x from jsonb_array_elements(student_items)x where x->>'date'>=overview->>'week' and x->>'date'<=overview->>'end' loop
  if not exists(select 1 from jsonb_array_elements(st->'items') t where t->>'id'=goal->>'id') then mis:=mis+1;end if;
 end loop;
 select x into sp from jsonb_array_elements(tp->'students')x where x->>'id'=u::text;
 for goal in select x from jsonb_array_elements(coalesce(pins->'tasks','[]'))x loop
  pin_count:=pin_count+1;
  if not exists(select 1 from jsonb_array_elements(coalesce(sp->'tasks','[]'))x where x->>'id'=goal->>'id' and x->>'done'=goal->>'done' and x->>'total'=goal->>'total') then mis_pin:=mis_pin+1;end if;
 end loop;
 if jsonb_array_length(coalesce(sp->'tasks','[]'))<>jsonb_array_length(coalesce(pins->'tasks','[]')) then mis_pin:=mis_pin+1;end if;
 n:=n+1;
end loop;
if n<>(select count(*) from public.rw_members where role='student' and not is_test and rw_private.in_class(user_id)) then raise exception 'Teacher overview roster mismatch';end if;
for test_member in select user_id,cohort from public.rw_members where role='student' and is_test and test_active loop
 if exists(select from jsonb_array_elements(overview->'students') x where x->>'id'=test_member.user_id::text)
 or exists(select from jsonb_array_elements(tp->'students') x where x->>'id'=test_member.user_id::text)
 or today_check ? test_member.user_id::text then raise exception 'Test student counted in real overview';end if;
 perform set_config('request.jwt.claim.sub',test_member.user_id::text,true);
 forms:=public.rw_form_cards('list','{"upcoming":true,"book_goals":true}');
 -- Every active real handbook plan's book must be represented on the test account.
 for goal in
  select to_jsonb(r.lib) from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id and b.handbook_plan
  join public.rw_members m on m.user_id=r.student and m.cohort=test_member.cohort and not m.is_test and rw_private.in_class(m.user_id)
  join public.rw_pinned_tasks pin on pin.id=b.pin and pin.active
  where r.anchor between (overview->>'week')::date and (overview->>'end')::date
   and not exists(select from rw_private.retired_assignment a where a.id=r.id::text)
  group by r.lib
 loop
  if not exists(select from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id and b.handbook_plan
   where r.student=test_member.user_id and to_jsonb(r.lib)=goal and r.anchor between (overview->>'week')::date and (overview->>'end')::date) then
   raise exception 'Missing test handbook for %',test_member.cohort;
  end if;
 end loop;
 select count(*) into expected from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id and b.handbook_plan
 where r.student=test_member.user_id and r.anchor between (overview->>'week')::date and (overview->>'end')::date
 and not exists(select from rw_private.retired_assignment a where a.id=r.id::text);
 select count(*) into visible from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id and b.handbook_plan
 where r.student=test_member.user_id and r.anchor between (overview->>'week')::date and (overview->>'end')::date
 and not exists(select from rw_private.retired_assignment a where a.id=r.id::text)
 and exists(select from jsonb_array_elements(forms)x where x->>'id'=r.id::text);
 if visible<>expected then raise exception 'Test student task visibility mismatch: %',test_member.cohort;end if;
 test_count:=test_count+1;
end loop;
if mis+mis_pin+duplicates<>0 then raise exception 'Task overview mismatch: weekly %, pinned %, duplicate %',mis,mis_pin,duplicates;end if;
raise notice 'Active test accounts verified: %',test_count;
raise notice 'students %, weekly entries %, weekly differences %, active pinned items %, pinned differences %, daily check-in list %',n,counts,mis,pin_count,mis_pin,jsonb_array_length(today_check);
end $$;
rollback;
