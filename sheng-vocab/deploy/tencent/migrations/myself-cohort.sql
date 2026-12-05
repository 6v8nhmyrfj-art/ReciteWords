begin;
create or replace function public.rw_move_student(p_student uuid,p_cohort text) returns void language plpgsql security definer set search_path='' as $$begin
 if not exists(select 1 from public.rw_members where user_id=auth.uid() and role='teacher') or p_cohort is null or (p_cohort not in ('七年级青云班','七年级强化班','八年级青云班','八年级强化班','九年级强化班','MySelf') and not exists(select 1 from public.rw_members where cohort=p_cohort and role='student')) then raise exception 'invalid assignment';end if;
 update public.rw_members set cohort=p_cohort where user_id=p_student and role='student';
end $$;
commit;
