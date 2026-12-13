-- Only the best hit per visible book is needed for the teacher's list.
begin;
create or replace function public.rw_search_library(p_query text)
returns table(id uuid, en text, zh text, position_in_book bigint)
language plpgsql stable security invoker set search_path='' as $$
declare term text:=lower(btrim(p_query));
begin
 if not exists(select 1 from public.rw_members m where m.user_id=auth.uid() and m.role='teacher') then
  raise exception '仅教师可搜索词库' using errcode='42501';
 end if;
 if term is null or length(term) not between 1 and 100 then return; end if;
 return query select l.id,h.en,h.zh,h.n from public.rw_libraries l
 cross join lateral (
  select w->>'en' as en,w->>'zh' as zh,n
  from jsonb_array_elements(l.words) with ordinality a(w,n)
  where strpos(lower(w->>'en'),term)>0 or strpos(lower(w->>'zh'),term)>0
  order by case when lower(w->>'en')=term or lower(w->>'zh')=term then 0
                when strpos(lower(w->>'en'),term)=1 then 1 else 2 end,n limit 1
 ) h;
end $$;
revoke all on function public.rw_search_library(text) from public,anon;
grant execute on function public.rw_search_library(text) to authenticated;
notify pgrst,'reload schema';
commit;
