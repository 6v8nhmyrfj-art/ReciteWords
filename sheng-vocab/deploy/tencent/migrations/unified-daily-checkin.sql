begin;
-- One source for student activity and the teacher's daily check-in totals.
create or replace function rw_private.daily_word_events(p_student uuid,lo timestamptz,hi timestamptz)
returns table(student uuid,word text,at timestamptz) language sql stable set search_path='' as $$
 select a.student,a.word,a.at from public.rw_answers a
 where (p_student is null or a.student=p_student) and a.correct and a.at>=lo and a.at<hi
 union all
 select s.student,s.word,s.at from public.rw_screening_activity s
 where (p_student is null or s.student=p_student) and s.at>=lo and s.at<hi
 union all
 select c.student,g.words->(c.word_index-1)->>'en',c.passed_at
 from public.rw_weekly_checks c join public.rw_weekly_items i on i.id=c.item
 join public.rw_weekly_targets t on t.id=i.target join public.rw_class_goals g on g.id=t.goal
 where (p_student is null or c.student=p_student) and c.passed_at>=lo and c.passed_at<hi
 union all
 select c.student,g.words->(c.word_index-1)->>'en',c.passed_at from public.rw_class_passes c join public.rw_class_goals g on g.id=c.goal
 where (p_student is null or c.student=p_student) and c.passed_at>=lo and c.passed_at<hi
 union all
 select t.student,a->>'word',t.at from public.rw_group_tests t cross join lateral jsonb_array_elements(t.answers)a
 where (p_student is null or t.student=p_student) and t.at>=lo and t.at<hi and a->>'correct'='true'
 union all
 select r.student,r.queue->a.idx->>'en',a.at from rw_private.cycle_answers a join rw_private.cycle_runs r on r.id=a.run
 where (p_student is null or r.student=p_student) and a.ok and a.at>=lo and a.at<hi
 union all
 select a.student,t.questions->a.idx->>'target',a.at from rw_private.form_attempts a join rw_private.form_tasks t on t.id=a.task
 where (p_student is null or a.student=p_student) and a.ok and a.at>=lo and a.at<hi
 union all
 select t.student,w->>'en',t.finished_at from rw_private.self_vocab_tests t cross join lateral jsonb_array_elements(t.words) w
 where (p_student is null or t.student=p_student) and t.finished_at>=lo and t.finished_at<hi
$$;
revoke all on function rw_private.daily_word_events(uuid,timestamptz,timestamptz) from public,anon,authenticated;
create or replace function public.rw_today_checkin() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.rw_members where user_id=auth.uid() and role='teacher') then raise exception '仅教师可查看班级打卡' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(distinct events.student),'[]') from rw_private.daily_word_events(null,date_trunc('day',now() at time zone 'Asia/Shanghai') at time zone 'Asia/Shanghai',now()+interval '1 microsecond') events join public.rw_members m on m.user_id=events.student and m.role='student' and not m.is_test where coalesce(trim(events.word),'')<>'');
end $$;
revoke all on function public.rw_today_checkin() from public,anon;
grant execute on function public.rw_today_checkin() to authenticated;
do $$declare s text; a int;b int;begin
 s:=pg_get_functiondef('public.rw_passed_periods()'::regprocedure);
 if strpos(s,'rw_private.daily_word_events')=0 then
  a:=strpos(s,'raw_events as (');b:=strpos(s,'), events as (');
  if a=0 or b<=a then raise exception 'Unexpected passed periods function';end if;
  execute substring(s from 1 for a-1)||'raw_events as (select e.word,e.at from rw_private.daily_word_events(auth.uid(),(select lo from bounds),(select instant from clock)+interval ''1 microsecond'') e '||substring(s from b);
 end if;
 s:=pg_get_functiondef('public.rw_dashboard()'::regprocedure);
 if strpos(s,'public.rw_today_checkin()')=0 then
  a:=strpos(s,'''checked'',');b:=strpos(s,',''answers'',');
  if a=0 or b<=a then raise exception 'Unexpected dashboard function';end if;
  execute substring(s from 1 for a-1)||$new$'checked',public.rw_today_checkin()$new$||substring(s from b);
 end if;
end $$;
notify pgrst,'reload schema';
commit;
