begin;
set local lock_timeout='5s';
alter table public.rw_libraries add column if not exists retired_reading boolean not null default false;
do $$begin
update public.rw_libraries l set retired_reading=true from rw_private.series_catalog c
where c.tier=5 and l.id=c.library and l.title like '2026年秋季｜_年级｜阅读｜300词＋100短语' and jsonb_array_length(l.words)=400;
if (select count(*) from rw_libraries where retired_reading)<>3 then raise exception 'unexpected books';end if;
end$$;
create policy hide_retired_reading on public.rw_libraries as restrictive for all to authenticated using (not retired_reading) with check(not retired_reading);
update public.rw_pinned_tasks set active=false,updated_at=now(),revision=revision+1 where active and coalesce(ends_on,current_date)>=current_date and library in(select id from public.rw_libraries where retired_reading);
delete from public.rw_bookshelf where library in(select id from public.rw_libraries where retired_reading);
delete from rw_private.series_catalog where tier=5;
update rw_private.series_catalog set tier=5 where tier=6;
do $patch$
declare r record;src text;
begin
for r in select * from (values
('public.rw_library_catalog()','from public.rw_libraries order','from public.rw_libraries where not retired_reading order'),
('public.rw_search_library(text)',') h;',') h where not l.retired_reading;'),
('rw_private.publish_pool(date)','from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) e(w)','from (select * from public.rw_libraries where not retired_reading) l cross join lateral jsonb_array_elements(l.words) e(w)'),
('rw_private.desk_pool(date,uuid[])','from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) e(w)','from (select * from public.rw_libraries where not retired_reading) l cross join lateral jsonb_array_elements(l.words) e(w)'),
('rw_private.assign_next_handbook(uuid,uuid)','join public.rw_libraries l on l.id=s.library','join public.rw_libraries l on l.id=s.library and not l.retired_reading'),
('public.rw_assign_screening(text,uuid,uuid[],date)','where id=p_library for share','where id=p_library and not retired_reading for share')
) a(fn,needle,newtext) loop
src:=pg_get_functiondef(r.fn::regprocedure);
if strpos(src,r.needle)=0 then raise exception 'Unexpected contract %',r.fn;end if;
execute replace(src,r.needle,r.newtext);
end loop;
if (select count(*) from rw_private.series_catalog where tier=5 and label like '%阅读95%')<>3 then raise exception 'bad final tier';end if;
end $patch$;
notify pgrst,'reload schema';
commit;
