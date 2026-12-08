begin;
create or replace function rw_private.handbook_screen_path(p_student uuid) returns table(level int, lib uuid, short_title text, remaining jsonb)
language sql stable set search_path='' as $$
with tiers(level,title,short_title) as (values
 (1,'基础突破词汇手册512','基础突破512'),(2,'进阶提升词汇手册243','进阶提升243'),(3,'高分冲刺词汇手册178','高分冲刺178')
), progress as materialized (
 select t.level,l.id,t.short_title,
 coalesce(jsonb_agg(e.n-1 order by e.n) filter(where not coalesce(s.decided,false)),'[]') remaining,
 count(*) filter(where s.decided and not s.familiar) unknown_count
 from tiers t join public.rw_libraries l on l.title=t.title
 cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n)
 left join public.rw_book_screening s on s.student=p_student and s.library=l.id and s.signature=rw_private.screen_signature(e.w)
 group by t.level,l.id,t.short_title
)
select p.level,p.id,p.short_title,p.remaining from progress p
where not exists(select from progress prior where prior.level<p.level and jsonb_array_length(prior.remaining)>0)
and coalesce((select sum(prior.unknown_count) from progress prior where prior.level<p.level),0)<100
order by p.level
$$;
revoke all on function rw_private.handbook_screen_path(uuid) from public,anon,authenticated;
create or replace function rw_private.assign_next_handbook(p_student uuid,p_library uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare
 member public.rw_members;
 base public.rw_pinned_tasks;
 next_book record;
 pin uuid;
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 published_any boolean:=false;
 inserted_count int;
begin
 if not exists(select from public.rw_libraries where id=p_library and title in ('基础突破词汇手册512','进阶提升词汇手册243','高分冲刺词汇手册178')) then return false;end if;
 select * into member from public.rw_members where user_id=p_student and role='student' and not is_test;
 if not found then return false;end if;
 select t.* into base from public.rw_pinned_tasks t join public.rw_libraries l on l.id=t.library
 where t.recipient=p_student and t.kind='screening' and t.active and t.starts_on<=today and l.title='基础突破词汇手册512'
 order by t.starts_on desc,t.id limit 1;
 if not found then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('next-handbook:'||p_student,0));
 for next_book in select * from rw_private.handbook_screen_path(p_student) p where p.level>1 and not exists(
  select from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id
  where r.student=p_student and r.lib=p.lib and b.handbook_plan
 ) loop
  pin:=md5('auto-handbook-series:'||p_student||':'||next_book.lib)::uuid;
  insert into public.rw_pinned_tasks(id,recipient,title,cohort,kind,library,starts_on,ends_on,created_by)
  values(pin,p_student,next_book.short_title||' · 全书生词筛选',member.cohort,'screening',next_book.lib,today,today+6,base.created_by)
  on conflict(id) do nothing;
  with template as materialized (
   select distinct on (r.stage) r.stage,r.day-r.anchor as day_offset,r.wl,r.pl,b.title,b.indices,b.review,b.screen_first
   from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id
   where r.lib=next_book.lib and r.anchor='2026-12-07' and b.handbook_plan
   order by r.stage,r.id
  ), published as (
   insert into rw_private.cycle_runs(id,student,lib,mode,anchor,stage,day,wl,pl)
   select md5('auto-handbook-series:'||p_student||':'||next_book.lib||':'||stage)::uuid,p_student,next_book.lib,'cloze',today,stage,today+day_offset,wl,pl from template
   returning id,stage
  )
  insert into rw_private.personal_batches(run,title,indices,review,pin,screen_first,handbook_plan)
  select p.id,t.title,t.indices,t.review,pin,t.screen_first,true from published p join template t using(stage);
  get diagnostics inserted_count=row_count;
  if inserted_count<>6 then raise exception '%缺少完整任务模板',next_book.short_title;end if;
  published_any:=true;
 end loop;
 return published_any;
end $$;
do $$declare src text:=pg_get_functiondef('rw_private.personal_card(rw_private.cycle_runs,rw_private.personal_batches,text,jsonb)'::regprocedure);begin
if strpos(src,'rw_private.handbook_screen_path')=0 then
 if strpos(src,'if r.queue is null and b.handbook_plan then')=0 then raise exception 'Missing handbook study entry';end if;
 execute replace(src,'if r.queue is null and b.handbook_plan then',
 $patch$if r.queue is null and b.handbook_plan and action='open' then
  select jsonb_build_object('screen',p.remaining,'library',p.lib,'whole_book',true,'screen_title',p.short_title)
  into res from rw_private.handbook_screen_path(r.student) p
  where jsonb_array_length(p.remaining)>0 order by p.level limit 1;
  if found then return res;end if;
 end if;
 if r.queue is null and b.handbook_plan then$patch$);
end if;
end $$;
do $$declare m record;base uuid;begin
 select id into strict base from public.rw_libraries where title='基础突破词汇手册512';
 for m in select user_id,display_name from public.rw_members where role='student' and not is_test loop
  if rw_private.assign_next_handbook(m.user_id,base) then raise notice '已追加下一本：%',m.display_name;end if;
 end loop;
end $$;
commit;
