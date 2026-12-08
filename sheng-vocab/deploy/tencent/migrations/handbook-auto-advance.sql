begin;
create or replace function rw_private.assign_next_handbook(p_student uuid,p_library uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare
 base uuid;
 next_book uuid;
 member public.rw_members;
 owner_id uuid;
 pin uuid;
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 counted int;
 unknown_count int;
begin
 select id into base from public.rw_libraries where title='基础突破词汇手册512' and jsonb_array_length(words)=512;
 if base is null or p_library is distinct from base then return false;end if;
 select * into member from public.rw_members where user_id=p_student and role='student' and not is_test;
 if not found or not exists(select from public.rw_pinned_tasks t where t.recipient=p_student and t.library=base and t.kind='screening' and t.active and t.starts_on<=today) then return false;end if;
 select id into next_book from public.rw_libraries where title='进阶提升词汇手册243' and jsonb_array_length(words)=243;
 if next_book is null then return false;end if;
 if exists(select from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id where r.student=p_student and r.lib=next_book and b.handbook_plan) then return false;end if;
 perform pg_advisory_xact_lock(hashtextextended('next-handbook:'||p_student,0));
 if exists(select from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id where r.student=p_student and r.lib=next_book and b.handbook_plan) then return false;end if;
 select count(*) filter(where s.decided),count(*) filter(where s.decided and not s.familiar)
 into counted,unknown_count from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) w
 left join public.rw_book_screening s on s.student=p_student and s.library=base and s.signature=rw_private.screen_signature(w)
 where l.id=base;
 if counted<>512 or unknown_count>=100 then return false;end if;
 select t.created_by into owner_id from public.rw_pinned_tasks t where t.recipient=p_student and t.library=base and t.kind='screening' order by t.starts_on desc,t.id limit 1;
 pin:=md5('auto-handbook-243:'||p_student)::uuid;
 insert into public.rw_pinned_tasks(id,recipient,title,cohort,kind,library,starts_on,ends_on,created_by)
 values(pin,p_student,'进阶提升243 · 全书生词筛选',member.cohort,'screening',next_book,today,today+6,owner_id)
 on conflict(id) do nothing;
 with template as materialized (
  select distinct on (r.stage) r.stage,r.day-r.anchor as day_offset,r.wl,r.pl,b.title,b.indices,b.review,b.screen_first
  from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id
  where r.lib=next_book and r.anchor='2026-12-07' and b.handbook_plan
  order by r.stage,r.id
 ), published as (
  insert into rw_private.cycle_runs(id,student,lib,mode,anchor,stage,day,wl,pl)
  select md5('auto-handbook-243:'||p_student||':'||stage)::uuid,p_student,next_book,'cloze',today,stage,today+day_offset,wl,pl from template
  returning id,stage
 )
 insert into rw_private.personal_batches(run,title,indices,review,pin,screen_first,handbook_plan)
 select p.id,t.title,t.indices,t.review,pin,t.screen_first,true from published p join template t using(stage);
 if not found then raise exception '进阶提升243缺少任务模板';end if;
 return true;
end $$;
revoke all on function rw_private.assign_next_handbook(uuid,uuid) from public,anon,authenticated;
do $$declare s text;begin
 s:=pg_get_functiondef('public.rw_screen_book(text,uuid,integer,uuid)'::regprocedure);
 if strpos(s,'rw_private.assign_next_handbook')=0 then
  execute replace(s,'return jsonb_build_object(''ok'',true);','perform rw_private.assign_next_handbook(u,p_library);return jsonb_build_object(''ok'',true);');
 end if;
 s:=pg_get_functiondef('public.rw_form_cards(text,jsonb)'::regprocedure);
 if strpos(s,'''handbook_type''')=0 then
  execute replace(s,'''planned'',z.queue is null)',
  '''planned'',z.queue is null)||coalesce((select jsonb_build_object(''handbook_type'',case when b.review then ''review'' else ''study'' end,''book_level'',case l.title when ''基础突破词汇手册512'' then 1 when ''进阶提升词汇手册243'' then 2 else 3 end) from rw_private.personal_batches b join public.rw_libraries l on l.id=z.lib where b.run=z.id and b.handbook_plan),''{}''::jsonb)');
 end if;
end $$;
do $$declare s record;base uuid;begin
 select id into strict base from public.rw_libraries where title='基础突破词汇手册512';
 for s in select user_id,display_name from public.rw_members where role='student' and not is_test loop
  if rw_private.assign_next_handbook(s.user_id,base) then raise notice '已追加：%',s.display_name;end if;
 end loop;
end $$;
commit;
