begin;
create or replace function rw_private.screening_sheet(pin_id uuid, pupil uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or pupil is null or (actor<>pupil and not exists(select from public.rw_members where user_id=actor and role='teacher')) then raise exception '无权查看该学生' using errcode='42501';end if;
 select jsonb_build_object('student',m.display_name,'title',l.title,'words',
 (select jsonb_agg(jsonb_build_object('n',n,'en',w->>'en','zh',w->>'zh','pos',w->>'pos',
 'status',case when not coalesce(s.decided,false) then '待筛选' when s.familiar then '熟悉' else '不熟悉' end) order by n)
 from jsonb_array_elements(l.words) with ordinality entries(w,n) left join public.rw_book_screening s on s.student=pupil and s.library=l.id and s.signature=rw_private.screen_signature(w)))
 into result from public.rw_pinned_tasks t join public.rw_libraries l on l.id=t.library join public.rw_members m on m.user_id=pupil and m.role='student'
 where t.id=pin_id and t.kind='screening' and (t.cohort is null or t.cohort=m.cohort) and (t.recipient is null or t.recipient=pupil);
 if result is null then raise exception '该学生没有这项筛选任务';end if;
 return result;
end $$;
revoke all on function rw_private.screening_sheet(uuid,uuid) from public,anon,authenticated;
do $$declare s text:=pg_get_functiondef('public.rw_pinned(text,jsonb)'::regprocedure);begin
if strpos(s,'rw_private.screening_sheet')=0 then execute replace(s,'if p_action=''items'' then',
'if p_action=''items'' and p->>''view''=''screening'' then return rw_private.screening_sheet((p->>''id'')::uuid,coalesce((p->>''student'')::uuid,u));end if;
 if p_action=''items'' then');end if;end $$;
commit;
