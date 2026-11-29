begin;
-- Rename the same cohorts in-place; goal IDs, revisions and student progress stay intact.
do $$ declare t text; begin
 foreach t in array array['rw_members','rw_class_goals','rw_tasks','rw_weekly_targets','rw_pinned_tasks'] loop
 execute format('update public.%I set cohort=case cohort when %L then %L when %L then %L end where cohort in (%L,%L)',t,'八年级第一班','八年级青云班','八年级第二班','八年级强化班','八年级第一班','八年级第二班');
 end loop;
end $$;
create or replace function public.rw_move_student(p_student uuid,p_cohort text) returns void language plpgsql security definer set search_path='' as $$begin
 if not exists(select 1 from public.rw_members where user_id=auth.uid() and role='teacher') or p_cohort is null or (p_cohort not in ('七年级','八年级青云班','八年级强化班','九年级强化班') and not exists(select 1 from public.rw_members where cohort=p_cohort and role='student')) then raise exception 'invalid assignment';end if;
 update public.rw_members set cohort=p_cohort where user_id=p_student and role='student';
end $$;
commit;
