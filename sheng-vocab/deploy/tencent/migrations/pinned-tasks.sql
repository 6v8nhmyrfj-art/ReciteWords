begin;
create table public.rw_pinned_tasks (
 id uuid primary key default gen_random_uuid(), title text not null check(length(title) between 1 and 80),
 instructions text not null default '' check(length(instructions)<=1000),cohort text,
 kind text not null check(kind in ('screening','library','weekly','classroom','note')),
 library uuid references public.rw_libraries(id),target uuid references public.rw_weekly_targets(id),
 starts_on date not null default (now() at time zone 'Asia/Shanghai')::date, ends_on date,
 active boolean not null default true, revision int not null default 1,
 created_by uuid not null references public.rw_members(user_id), created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(ends_on is null or ends_on>=starts_on),
 check((kind in ('screening','library'))=(library is not null)),check((kind='weekly')=(target is not null))
);
alter table public.rw_pinned_tasks enable row level security;
revoke all on public.rw_pinned_tasks from public,anon,authenticated;
create index rw_pinned_active on public.rw_pinned_tasks(cohort,starts_on) where active;
create function public.rw_pinned(p_action text,p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();m public.rw_members;r public.rw_pinned_tasks;p jsonb:=p_payload;d date:=(now() at time zone 'Asia/Shanghai')::date;task_id uuid;tg public.rw_weekly_targets;
begin
 select * into m from public.rw_members where user_id=u;
 if m.user_id is null or m.role not in ('teacher','student') or (m.role='student' and not m.password_changed) then raise exception '请先登录并完成改密';end if;
 if p_action='list' then
 return jsonb_build_object('today',d,'tasks',(select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('library_title',l.title,'word_count',jsonb_array_length(l.words)) order by t.created_at desc,t.id),'[]') from public.rw_pinned_tasks t left join public.rw_libraries l on l.id=t.library where m.role='teacher' or (t.active and t.starts_on<=d and (t.ends_on is null or t.ends_on>=d) and (t.cohort is null or t.cohort=m.cohort))));
 end if;
 if p_action='items' then
 select * into r from public.rw_pinned_tasks where rw_pinned_tasks.id=(p->>'id')::uuid;
 if r.id is null or r.kind<>'weekly' or (m.role<>'teacher' and (not r.active or r.starts_on>d or r.ends_on<d or (r.cohort is not null and r.cohort is distinct from m.cohort))) then raise exception '置顶任务已取消或不可访问，请刷新';end if;
 return jsonb_build_object('today',d,'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'date',i.due_date,'start',i.start_index,'end',i.end_index,'kind',t.kind,'title',g.title)||rw_private.screen_item(i.id,u) order by i.due_date),'[]') from public.rw_weekly_items i join public.rw_weekly_targets t on t.id=i.target join public.rw_class_goals g on g.id=t.goal where t.id=r.target));
 end if;
 if m.role<>'teacher' then raise exception '只有教师可以管理置顶任务';end if;
 if p_action='catalog' then
 return jsonb_build_object('cohorts',(select coalesce(jsonb_agg(c order by c),'[]') from (select distinct cohort c from public.rw_members where role='student' and cohort is not null) x),'libraries',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'word_count',jsonb_array_length(words)) order by title),'[]') from public.rw_libraries),'targets',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'cohort',t.cohort,'title',g.title,'kind',t.kind,'week',t.week_start,'start',t.start_index,'end',t.end_index) order by t.week_start desc,t.created_at desc),'[]') from public.rw_weekly_targets t join public.rw_class_goals g on g.id=t.goal));
 end if;
 task_id:=(p->>'id')::uuid;if task_id is null then raise exception '缺少任务编号';end if;
 perform pg_advisory_xact_lock(hashtextextended(task_id::text,72));
 select * into r from public.rw_pinned_tasks where rw_pinned_tasks.id=task_id for update;
 if r.id is not null and r.revision is distinct from (p->>'revision')::int then raise exception '任务已更新，请关闭后重新打开';end if;
 if p_action='toggle' then
 if r.id is null then raise exception '任务不存在';end if;
 update public.rw_pinned_tasks set active=(p->>'active')::boolean,revision=revision+1,updated_at=now() where rw_pinned_tasks.id=task_id;
 elsif p_action='save' then
 if nullif(trim(p->>'title'),'') is null or p->>'kind' is null or p->>'starts_on' is null then raise exception '请填写任务标题、类型和开始日期';end if;
 if nullif(p->>'cohort','') is not null and not exists(select 1 from public.rw_members where cohort=p->>'cohort' and role='student') then raise exception '班级不存在';end if;
 if p->>'kind'='weekly' then
 select * into tg from public.rw_weekly_targets where rw_weekly_targets.id=(p->>'target')::uuid;
 if tg.id is null or tg.cohort is distinct from nullif(p->>'cohort','') then raise exception '周任务必须发布给原班级';end if;
 end if;
 insert into public.rw_pinned_tasks as dest(id,title,instructions,cohort,kind,library,target,starts_on,ends_on,created_by)
 values(task_id,trim(p->>'title'),coalesce(p->>'instructions',''),nullif(p->>'cohort',''),p->>'kind',nullif(p->>'library','')::uuid,nullif(p->>'target','')::uuid,(p->>'starts_on')::date,nullif(p->>'ends_on','')::date,u)
 on conflict on constraint rw_pinned_tasks_pkey do update set title=excluded.title,instructions=excluded.instructions,cohort=excluded.cohort,kind=excluded.kind,library=excluded.library,target=excluded.target,starts_on=excluded.starts_on,ends_on=excluded.ends_on,revision=dest.revision+1,updated_at=now();
 else raise exception '不支持的操作';end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.rw_pinned(text,jsonb) from public,anon;
grant execute on function public.rw_pinned(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
