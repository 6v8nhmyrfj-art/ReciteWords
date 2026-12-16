-- Teacher preview only. Rollback: drop function public.rw_teacher_recall(uuid);
begin;
create or replace function public.rw_teacher_recall(p_student uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  monday date := date_trunc('week', now() at time zone 'Asia/Shanghai')::date;
  result jsonb;
begin
  if not exists (
    select from public.rw_members m where m.user_id=auth.uid() and m.role='teacher'
  ) or rw_private.in_student_view() then
    raise exception '仅教师可查看本周口答词单' using errcode='42501';
  end if;
  if not exists (
    select from public.rw_members m
    where m.user_id=p_student and m.role='student'
      and (not m.is_test or m.test_active) and rw_private.in_class(m.user_id)
  ) then
    raise exception '学生不在当前班级名单中' using errcode='42501';
  end if;

  -- pool_words has a unique (student, wk, sig) key. Reading the weekly
  -- snapshot once avoids duplicating daily drills, Thursday and retries.
  -- Only the first size entries of an extra run belong to the original draw.
  with chosen as (
    select unnest(r.words[1:r.size]) as sig
    from rw_private.pool_runs r
    where r.student=p_student and r.wk=monday and r.part>=4
  )
  select jsonb_build_object(
    'week', monday,
    'required', count(*) filter (where w.required),
    'extra', count(*) filter (where not w.required),
    'words', coalesce(jsonb_agg(jsonb_build_object(
      'en', w.card->>'en', 'zh', w.card->>'zh', 'pos', coalesce(w.card->>'pos',''),
      'kind', w.card->>'kind', 'extra', not w.required,
      'alternatives', case when jsonb_typeof(w.card->'alternatives')='array'
                           then w.card->'alternatives' else '[]'::jsonb end
    ) order by w.seq), '[]'::jsonb)
  ) into result
  from rw_private.pool_words w
  where w.student=p_student and w.wk=monday
    and (w.required or w.sig in (select c.sig from chosen c));
  return result;
end $$;
revoke all on function public.rw_teacher_recall(uuid) from public,anon;
grant execute on function public.rw_teacher_recall(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
