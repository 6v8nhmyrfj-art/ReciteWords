begin;
create function rw_private.in_student_view() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rw_members where user_id=nullif(current_setting('rw.student_view_teacher',true),'')::uuid and role='teacher')
$$;
revoke all on function rw_private.in_student_view() from public,anon,authenticated;
-- A teacher can inspect setup-pending students without changing their password/setup flags.
do $$declare f regprocedure;s text;begin
 foreach f in array array['rw_private.weekly(text,jsonb)'::regprocedure,'rw_private.classroom(text,jsonb)'::regprocedure,'public.rw_pinned(text,jsonb)'::regprocedure,'public.rw_screen_book(text,uuid,int,uuid)'::regprocedure,'public.rw_student_summary()'::regprocedure,'public.rw_mastery_books()'::regprocedure] loop
 s:=pg_get_functiondef(f);
 s:=replace(s,'and password_changed','and (password_changed or rw_private.in_student_view())');
 s:=replace(s,'not m.password_changed','(not m.password_changed and not rw_private.in_student_view())');
 s:=replace(s,'not who.password_changed','(not who.password_changed and not rw_private.in_student_view())');
 execute s;
 end loop;
end $$;
create function public.rw_student_view(p_student uuid,p_path text,p_method text default 'GET',p_query jsonb default '{}',p_body jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare teacher uuid:=auth.uid();member public.rw_members;result jsonb;oldsub text:=current_setting('request.jwt.claim.sub',true);oldclaims text:=current_setting('request.jwt.claims',true);oldview text:=current_setting('rw.student_view_teacher',true);n int;off int;book uuid;action text:=p_body->>'p_action';
begin
 if not exists(select 1 from public.rw_members where user_id=teacher and role='teacher') then raise exception '仅教师可查看学生端' using errcode='42501';end if;
 select * into member from public.rw_members where user_id=p_student and role='student' and not is_test;
 if member.user_id is null then raise exception '班级学生不存在';end if;
 if p_method not in ('GET','POST') then raise exception '学生端查看为只读，请在教师端管理任务' using errcode='42501';end if;
 perform set_config('rw.student_view_teacher',teacher::text,true);
 perform set_config('request.jwt.claim.sub',p_student::text,true);
 perform set_config('request.jwt.claims',(coalesce(nullif(oldclaims,''),'{}')::jsonb||jsonb_build_object('sub',p_student))::text,true);
 n:=least(greatest(coalesce((p_query->>'limit')::int,1000),1),1000);off:=least(greatest(coalesce((p_query->>'offset')::int,0),0),100000);
 if p_method='GET' then
 case p_path
 when '/auth/v1/user' then result:=jsonb_build_object('id',p_student);
 when '/rest/v1/rw_members' then result:=jsonb_build_array(to_jsonb(member));
 when '/rest/v1/rw_bookshelf' then select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from(select * from public.rw_bookshelf where student=p_student order by added_at desc limit n offset off)x;
 when '/rest/v1/rw_review_cards' then select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from(select * from public.rw_review_cards where student=p_student and due_at<=now() order by due_at limit n offset off)x;
 when '/rest/v1/rw_known_checks' then select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from(select * from public.rw_known_checks where student=p_student and due_at<=now() order by due_at limit n offset off)x;
 when '/rest/v1/rw_answers' then select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from(select * from public.rw_answers where student=p_student order by at desc limit n offset off)x;
 when '/rest/v1/rw_book_tests' then select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from(select * from public.rw_book_tests where student=p_student order by at desc limit n offset off)x;
 when '/rest/v1/rw_group_tests' then select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from(select * from public.rw_group_tests where student=p_student order by at desc limit n offset off)x;
 when '/rest/v1/rw_libraries' then
 book:=substring(p_query->>'id' from '^eq\.([0-9a-fA-F-]{36})$')::uuid;
 select coalesce(jsonb_agg(to_jsonb(l)),'[]') into result from public.rw_libraries l where id=book;
 when '/rest/v1/rw_tasks' then
 book:=substring(p_query->>'id' from '^eq\.([0-9a-fA-F-]{36})$')::uuid;
 select coalesce(jsonb_agg(to_jsonb(t)),'[]') into result from public.rw_tasks t where id=book and (cohort is null or cohort=member.cohort);
 else raise exception '此操作不在学生端只读查看范围' using errcode='42501';
 end case;
 else
 case p_path
 when '/rest/v1/rpc/rw_weekly' then if action<>'list' or action is null then raise exception '只读查看不能提交作答';end if;result:=public.rw_weekly('list',coalesce(p_body->'p_payload','{}'));
 when '/rest/v1/rpc/rw_pinned' then if action not in ('list','items') or action is null then raise exception '只读查看不能修改任务';end if;result:=public.rw_pinned(action,coalesce(p_body->'p_payload','{}'));
 when '/rest/v1/rpc/rw_classroom' then if action not in ('catalog','detail','resume') or action is null then raise exception '只读查看不能开始或提交测试，请使用测试学生';end if;result:=public.rw_classroom(action,coalesce(p_body->'p_payload','{}'));
 when '/rest/v1/rpc/rw_screen_book' then if action<>'list' or action is null then raise exception '只读查看不能修改筛选结果';end if;result:=public.rw_screen_book('list',(p_body->>'p_library')::uuid);
 when '/rest/v1/rpc/rw_student_summary' then result:=public.rw_student_summary();
 when '/rest/v1/rpc/rw_passed_periods' then result:=public.rw_passed_periods();
 when '/rest/v1/rpc/rw_mastery_books' then result:=public.rw_mastery_books();
 when '/rest/v1/rpc/rw_library_catalog' then select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from public.rw_library_catalog() x;
 when '/rest/v1/rpc/rw_task_catalog' then select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from public.rw_task_catalog() x;
 when '/rest/v1/rpc/rw_completed_tasks' then select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from public.rw_completed_tasks(least(greatest(coalesce((p_body->>'p_limit')::int,30),1),100),greatest(coalesce((p_body->>'p_offset')::int,0),0)) x;
 when '/rest/v1/rpc/rw_class_progress' then result:=public.rw_class_progress(p_student,greatest(coalesce((p_body->>'p_page')::int,0),0));
 else raise exception '学生端查看为只读，请用测试学生试做任务' using errcode='42501';
 end case;
 end if;
 perform set_config('request.jwt.claim.sub',coalesce(oldsub,''),true);
 perform set_config('request.jwt.claims',coalesce(oldclaims,''),true);
 perform set_config('rw.student_view_teacher',coalesce(oldview,''),true);
 return result;
end $$;
revoke all on function public.rw_student_view(uuid,text,text,jsonb,jsonb) from public,anon;
grant execute on function public.rw_student_view(uuid,text,text,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
