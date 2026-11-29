begin;
create or replace function public.rw_test_configure(p_action text,p_id uuid default null,p_cohort text default null,p_slot int default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare n int;begin
 if p_action='lookup' then return jsonb_build_object('id',(select id from auth.users where raw_app_meta_data->>'rw_preview'='true' and raw_app_meta_data->>'rw_preview_cohort'=p_cohort and raw_app_meta_data->>'rw_preview_slot'=p_slot::text limit 1));end if;
 if p_action='plan' then return jsonb_build_object('groups',(select coalesce(jsonb_agg(jsonb_build_object('cohort',r.cohort,'count',r.n,'students',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'slot',m.test_slot)),'[]') from public.rw_members m where m.is_test and m.test_slot is not null and m.cohort=r.cohort))),'[]') from(select cohort,count(*) n from public.rw_members where role='student' and not is_test and cohort is not null group by cohort)r));end if;
 if p_action='set' then
 select count(*) into n from public.rw_members where role='student' and not is_test and cohort=p_cohort;
 if p_slot is null or p_slot<>1 or n<1 or not exists(select 1 from auth.users where id=p_id and raw_app_meta_data->>'rw_preview'='true' and email like 'rw_preview_%@students.recitewords.invalid') then raise exception 'Invalid test identity';end if;
 update public.rw_members set cohort=p_cohort,is_test=true,test_active=true,test_slot=p_slot,password_changed=true,display_name='测试学生'||lpad(p_slot::text,2,'0') where user_id=p_id and role='student';
 if not found then raise exception 'Test member missing';end if;
 elsif p_action='finish' then
 update public.rw_members m set test_active=(m.test_slot=1 and 1<=(select count(*) from public.rw_members r where r.role='student' and not r.is_test and r.cohort=m.cohort)) where m.is_test;
 else raise exception 'Unsupported action';end if;
 return jsonb_build_object('ok',true);
end $$;
notify pgrst,'reload schema';
commit;
