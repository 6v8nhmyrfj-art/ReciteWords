-- Additive, read-only. Roll back the frontend before dropping rw_recall_source(text,uuid,uuid).
begin;
create function public.rw_recall_source(p_mode text, p_student uuid default null, p_library uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 pupil uuid:=coalesce(p_student,actor);
 monday date:=date_trunc('week',now() at time zone 'Asia/Shanghai')::date;
 teacher boolean:=exists(select from public.rw_members where user_id=actor and role='teacher');
 result jsonb;
begin
 if actor is null or rw_private.in_student_view() or (not teacher and actor<>pupil)
    or not exists(select from public.rw_members m where m.user_id=pupil and m.role='student'
      and (not m.is_test or m.test_active)
      and ((teacher and rw_private.in_class(m.user_id)) or (not teacher and m.password_changed))) then
  raise exception '无权读取该口答词单' using errcode='42501';
 end if;
 if p_mode='week' then
  -- Same snapshot as rw_teacher_recall, including only the original draw of extra runs.
  with chosen as (
   select unnest(r.words[1:r.size]) sig from rw_private.pool_runs r
   where r.student=pupil and r.wk=monday and r.part>=4
  )
  select jsonb_build_object('week',monday,'extra',count(*) filter(where not w.required),
    'words',coalesce(jsonb_agg(jsonb_build_object(
      'en',w.card->>'en','zh',w.card->>'zh','pos',w.card->>'pos','kind',w.card->>'kind',
      'alternatives',w.card->'alternatives','title',w.card->>'book','library',w.lib
    ) order by w.seq),'[]'::jsonb))
  into result from rw_private.pool_words w
  where w.student=pupil and w.wk=monday and (w.required or w.sig in(select sig from chosen));
 elsif p_mode='catalog' then
  -- Match current English + meaning, never a stale offset after a book revision.
  select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,'book',l.book,'category',l.category,
     'word_count',jsonb_array_length(l.words),'done',c.done,'unknown',c.unknown)
     order by c.unknown desc,c.done desc,l.title,l.id),'[]'::jsonb)
  into result from public.rw_libraries l cross join lateral (
    select count(*) filter(where s.decided) done,count(*) filter(where s.decided and not s.familiar) unknown
    from jsonb_array_elements(l.words) e(w) join public.rw_book_screening s
    on s.student=pupil and s.library=l.id and s.signature=rw_private.screen_signature(e.w)
  ) c where jsonb_array_length(l.words)>0;
 elsif p_mode='book' then
  select jsonb_build_object('id',l.id,'title',l.title,'version',l.updated_at,'words',
    (select jsonb_agg(jsonb_build_object('en',e.w->>'en','zh',e.w->>'zh','pos',e.w->>'pos',
       'kind',e.w->>'kind','alternatives',e.w->'alternatives','n',e.n,
       'familiar',case when s.decided then s.familiar end) order by e.n)
     from jsonb_array_elements(l.words) with ordinality e(w,n) left join public.rw_book_screening s
     on s.student=pupil and s.library=l.id and s.signature=rw_private.screen_signature(e.w)))
  into result from public.rw_libraries l where l.id=p_library and jsonb_array_length(l.words)>0;
  if result is null then raise exception '词书不可用';end if;
 else raise exception '口答范围无效';
 end if;
 return result;
end $$;
revoke all on function public.rw_recall_source(text,uuid,uuid) from public,anon;
grant execute on function public.rw_recall_source(text,uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
