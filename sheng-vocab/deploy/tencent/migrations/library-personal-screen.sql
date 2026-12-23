begin;
set local lock_timeout='5s';
-- A new round is an overlay. Original vocabulary decisions remain available to weekly review.
create table if not exists rw_private.screen_round (
 pin uuid primary key references public.rw_pinned_tasks(id) on delete cascade,
 student uuid not null references public.rw_members(user_id),
 library uuid not null references public.rw_libraries(id),
 original jsonb not null, marked jsonb not null default '{}'
);
create index if not exists screen_round_student on rw_private.screen_round(student,library);
alter table rw_private.screen_round enable row level security;
revoke all on rw_private.screen_round from public,anon,authenticated;
create or replace function rw_private.screen_round_visible(pin_id uuid, sig text)
returns boolean language sql stable set search_path='' as $$
 select not exists(select from rw_private.screen_round r where r.pin=pin_id and not (r.marked ? sig))
$$;
revoke all on function rw_private.screen_round_visible(uuid,text) from public,anon,authenticated;

-- Preserve the existing authentication, signature matching and reveal/confirm contract.
do $patch$
declare f record;src text;
begin
 for f in select * from (values
 ('rw_private.pin_progress(uuid,uuid)','s.signature=rw_private.screen_signature(x)',' and rw_private.screen_round_visible(p_id,s.signature)'),
 ('public.rw_teacher_pinned()','s.signature=e.signature',' and rw_private.screen_round_visible(p.id,s.signature)'),
 ('rw_private.screening_sheet(uuid,uuid)','s.signature=rw_private.screen_signature(w)',' and rw_private.screen_round_visible(pin_id,s.signature)'),
 ('public.rw_screen_book(text,uuid,integer,uuid)','rs.signature=rw_private.screen_signature(x.w)',$q$ and not exists(
  select from rw_private.screen_round rd join public.rw_pinned_tasks t on t.id=rd.pin
  where rd.student=u and rd.library=p_library and t.active and (t.ends_on is null or t.ends_on>=(now() at time zone 'Asia/Shanghai')::date)
  and not(rd.marked ? rs.signature))$q$)
 ) as a(fn,needle,suffix) loop
  src:=pg_get_functiondef(f.fn::regprocedure);
  if strpos(src,f.suffix)>0 then continue;end if;
  if array_length(string_to_array(src,f.needle),1)<>2 then raise exception 'Unexpected %',f.fn;end if;
  src:=replace(src,f.needle,f.needle||f.suffix);
  if f.fn like 'public.rw_screen_book%' then
   if strpos(src,'perform rw_private.assign_next_handbook')=0 then raise exception 'Unexpected screen function';end if;
   src:=replace(src,'perform rw_private.assign_next_handbook',$q$
    update rw_private.screen_round rd set marked=rd.marked||jsonb_build_object(sig,p_action='confirm')
    from public.rw_pinned_tasks t where t.id=rd.pin and rd.student=u and rd.library=p_library and t.active
    and (t.ends_on is null or t.ends_on>=(now() at time zone 'Asia/Shanghai')::date);
    perform rw_private.assign_next_handbook$q$);
  end if;
  execute src;
 end loop;
end $patch$;

create or replace function public.rw_assign_screening(p_cohort text,p_library uuid,p_students uuid[],p_start date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t uuid:=auth.uid();d date:=(now() at time zone 'Asia/Shanghai')::date;
 l public.rw_libraries;u uuid;pid uuid;qty int:=0;again int:=0;prior jsonb;total int;
begin
 if not exists(select from public.rw_members where user_id=t and role='teacher') then raise exception '仅教师可布置任务' using errcode='42501';end if;
 if p_start is null or p_start<d or coalesce(cardinality(p_students),0)<1 or cardinality(p_students)>300 or coalesce(trim(p_cohort),'')='' then raise exception '请检查班级、名单和日期';end if;
 select * into strict l from public.rw_libraries where id=p_library for share;
 total:=jsonb_array_length(l.words);
 if coalesce(total,0)=0 then raise exception '空词书不能布置';end if;
 for u in select distinct x from unnest(p_students) x order by x loop
  perform 1 from public.rw_members where user_id=u and role='student' and not is_test and cohort=p_cohort and rw_private.in_class(user_id) for share;
  if not found then raise exception '班级名单已变更，请刷新后重新选择';end if;
  perform pg_advisory_xact_lock(hashtextextended('personal-screen:'||u||':'||l.id,0));
  if exists(select from public.rw_pinned_tasks p where p.kind='screening' and p.active and p.library=l.id
    and (p.cohort is null or p.cohort=p_cohort) and (p.recipient is null or p.recipient=u)
    and (p.ends_on is null or p.ends_on>=d)) then continue;end if;
  select jsonb_object_agg(s.signature,jsonb_build_object('familiar',s.familiar,'at',s.updated_at,'index',s.word_index)) into prior
   from jsonb_array_elements(l.words) x join public.rw_book_screening s on s.student=u and s.library=l.id and s.decided and s.signature=rw_private.screen_signature(x);
  insert into public.rw_pinned_tasks(title,instructions,cohort,kind,library,starts_on,created_by,recipient)
  values(left(replace(l.title,'词汇手册',''),66)||' · 全书生词筛选','接续筛词 · 每组50个，随时暂停后继续。生词纳入个人周复习计划。',p_cohort,'screening',l.id,p_start,t,u) returning id into pid;
  if prior is not null and (rw_private.pin_progress(pid,u)->>'complete')::boolean then
   insert into rw_private.screen_round(pin,student,library,original) values(pid,u,l.id,prior);
   again:=again+1;
  end if;
  qty:=qty+1;
 end loop;
 return jsonb_build_object('created',qty,'restarted',again,'skipped',(select count(distinct x) from unnest(p_students)x)-qty);
end $$;
revoke all on function public.rw_assign_screening(text,uuid,uuid[],date) from public,anon;
grant execute on function public.rw_assign_screening(text,uuid,uuid[],date) to authenticated;
notify pgrst,'reload schema';
commit;
