begin;
-- Retire this specific publication batch. Future assignments from the same
-- books remain possible; archive membership uses immutable assignment IDs.
create table if not exists rw_private.retired_assignment(id text primary key);
create table if not exists rw_private.task_archive(student uuid not null, id text not null, snapshot jsonb not null, complete boolean not null, primary key(student,id));
create table if not exists rw_private.retired_cycle_library(lib uuid primary key);
create temporary table keep_books on commit drop as select id from public.rw_libraries where title in ('基础突破词汇手册512','进阶提升词汇手册243','高分冲刺词汇手册178');
do $$begin if (select count(*) from keep_books)<>3 then raise exception 'Check handbook identities';end if;end$$;
insert into rw_private.retired_cycle_library select distinct lib from rw_private.cycle_books where lib not in(select id from keep_books) on conflict do nothing;
insert into rw_private.retired_assignment
select id::text from rw_private.cycle_runs where lib not in(select id from keep_books) and day<='2026-12-13'
union select i.id::text from public.rw_weekly_items i join public.rw_weekly_targets t on t.id=i.target join public.rw_class_goals g on g.id=t.goal where g.library not in(select id from keep_books) and i.due_date<='2026-12-13'
union select id::text from rw_private.form_tasks where day<='2026-12-06'
union select id::text from public.rw_pinned_tasks where kind='screening' and library not in(select id from keep_books) and starts_on<='2026-12-06'
on conflict do nothing;
do $$declare m record;begin
 for m in select user_id from public.rw_members where role='student' loop
 perform set_config('request.jwt.claim.sub',m.user_id::text,true);
 insert into rw_private.task_archive
 select m.user_id,x->>'id',x,coalesce((x->>'complete')::bool,false) or (coalesce((x->>'total')::int,0)>0 or coalesce((x->>'skipped')::int,0)>0) and coalesce((x->>'done')::int,0)>=(x->>'total')::int
 from jsonb_array_elements(public.rw_task_history(m.user_id,null,'2026-12-13',null))x
 where exists(select from rw_private.retired_assignment a where a.id=x->>'id') or (x->>'kind'='oral' and x->>'date'<='2026-12-06')
 on conflict do nothing;
 end loop;
end$$;
update public.rw_pinned_tasks set active=false,revision=revision+1,updated_at=now() where active and id::text in(select id from rw_private.retired_assignment);
create function pg_temp.patch(fn regprocedure, needle text, replacement text) returns void language plpgsql as $$
declare src text:=pg_get_functiondef(fn);begin
 if strpos(src,replacement)>0 then return;end if;
 if strpos(src,needle)=0 then raise exception 'Missing marker in %',fn;end if;
 execute replace(src,needle,replacement);
end$$;
select pg_temp.patch('rw_private.schedule_cycles(date)','where m.role=''student''','where not exists(select from rw_private.retired_cycle_library k where k.lib=b.lib) and m.role=''student''');
select pg_temp.patch('rw_private.book_first_goals(uuid,date)','where r.student=student_id','where not exists(select from rw_private.retired_assignment a where a.id=r.id::text) and r.student=student_id');
select pg_temp.patch('public.rw_form_cards(text,jsonb)','if p_action=''list'' and p->>''history''=''completed'' then',
$patch$if p_action='list' and p->>'history'='archive' then
 return (select coalesce(jsonb_agg(snapshot order by snapshot->>'date' desc,id),'[]') from rw_private.task_archive where student=u and not complete);
end if;
if p_action in ('open','answer') and exists(select from rw_private.retired_assignment a where a.id=p->>'task') then raise exception '这项任务已归档';end if;
if p_action='list' and p->>'history'='completed' then$patch$);
select pg_temp.patch('public.rw_form_cards(text,jsonb)','return rows||added;', $p$return (select coalesce(jsonb_agg(x order by n),'[]') from jsonb_array_elements(rows||added) with ordinality e(x,n) where not exists(select from rw_private.retired_assignment a where a.id=x->>'id'));$p$);
select pg_temp.patch('rw_private.weekly(text,jsonb)','return jsonb_build_object(''today'',today,''week'',wk,''cohort'',cohort_name,''items'',data',
$p$if m.role='student' then select coalesce(jsonb_agg(x order by n),'[]') into data from jsonb_array_elements(data) with ordinality e(x,n) where not exists(select from rw_private.retired_assignment a where a.id=x->>'id');end if;
return jsonb_build_object('today',today,'week',wk,'cohort',cohort_name,'items',data$p$);
select pg_temp.patch('rw_private.weekly(text,jsonb)','where wt.cohort=cohort_name and wt.week_start=wk));',
'where wt.cohort=cohort_name and wt.week_start=wk and (m.role<>''student'' or exists(select from public.rw_weekly_items keep where keep.target=wt.id and not exists(select from rw_private.retired_assignment a where a.id=keep.id::text)))));');
select pg_temp.patch('rw_private.weekly(text,jsonb)','if it.id is null or t.cohort','if exists(select from rw_private.retired_assignment a where a.id=it.id::text) then raise exception ''这项任务已归档'';end if;
  if it.id is null or t.cohort');
select pg_temp.patch('rw_private.teacher_weekly()','where t.week_start=wk','where t.week_start=wk and not exists(select from rw_private.retired_assignment a where a.id=i.id::text)');
select pg_temp.patch('rw_private.teacher_weekly()','rw_private.weekly_small_tasks(m.user_id,wk,wk+6)x)', 'rw_private.weekly_small_tasks(m.user_id,wk,wk+6)x where not exists(select from rw_private.retired_assignment a where a.id=x->>''id''))');
commit;
