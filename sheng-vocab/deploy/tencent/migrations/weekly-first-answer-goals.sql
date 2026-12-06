begin;
create or replace function rw_private.book_first_goals(student_id uuid, today date) returns jsonb language sql stable set search_path='' as $$
with runs as materialized (
 select r.*,date_trunc('week',r.day::timestamp)::date wk from rw_private.cycle_runs r
 where r.student=student_id and r.day between date_trunc('week',today::timestamp)::date and today+7
), first_answers as (
 select distinct on (r.wk,r.lib,a.sig) r.wk,r.lib,a.sig,a.ok
 from runs r join rw_private.cycle_answers a on a.run=r.id
 order by r.wk,r.lib,a.sig,a.at,a.id
), goals as (
 select r.wk,r.lib,l.title,least(jsonb_array_length(l.words),max(r.wl+r.pl)) total,array_agg(r.id order by r.day,r.stage) tasks,
 bool_and(r.finished) complete from runs r join public.rw_libraries l on l.id=r.lib group by r.wk,r.lib,l.id
)
select coalesce(jsonb_agg(jsonb_build_object('book_goal',true,'week',g.wk,'library',g.lib,'title',g.title,'total',g.total,'tasks',g.tasks,'complete',g.complete,'correct',(select count(*) from first_answers f where f.wk=g.wk and f.lib=g.lib and f.ok)) order by g.wk,g.title),'[]') from goals g
$$;
revoke all on function rw_private.book_first_goals(uuid,date) from public,anon,authenticated;
do $$declare src text:=pg_get_functiondef('public.rw_form_cards(text,jsonb)'::regprocedure);a text:='return rows||added;';b text:='if p->>''book_goals''=''true'' then added:=added||rw_private.book_first_goals(u,d);end if;return rows||added;';begin
if strpos(src,b)=0 then if strpos(src,a)=0 then raise exception 'Missing task list';end if;execute replace(src,a,b);end if;end $$;
commit;
