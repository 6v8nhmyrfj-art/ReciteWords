begin;
create or replace function public.rw_sheet_scopes(p_cohort text default null,p_student uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=auth.uid();u uuid:=coalesce(p_student,caller);
 mon date:=date_trunc('week',now() at time zone 'Asia/Shanghai')::date;
 firstday date:=date_trunc('month',mon)::date; result jsonb;
begin
 if caller is null or (p_cohort is not null and p_student is not null) then raise exception '无权访问';end if;
 if p_cohort is not null or p_student is not null then
 if rw_private.in_student_view() or not exists(select from public.rw_members where role='teacher' and user_id=caller)
 then raise exception '仅教师可查看班级';end if;
 elsif not exists(select from public.rw_members where user_id=caller and role='student' and password_changed and (not is_test or test_active)) then raise exception '请先登录';end if;
 with roster as materialized (
 select user_id,display_name from public.rw_members m where role='student'
 and case when p_cohort is not null then not is_test and rw_private.in_class(user_id) and coalesce(cohort,'待分班')=p_cohort
 when p_student is not null then not is_test and rw_private.in_class(user_id) and user_id=u else user_id=u end
 ), marked as materialized (
 select s.student,s.signature sig,s.library lib from public.rw_book_screening s join roster r on r.user_id=s.student
 left join rw_private.pool_memory h on h.student=s.student and h.sig=s.signature
 where s.decided and not s.familiar and h.mastered is null
 ), planned as materialized (
 select w.student,w.sig,w.lib,w.wk,w.seq,w.card,w.required from rw_private.pool_words w join roster r on r.user_id=w.student
 where w.wk between firstday and mon and (w.required or exists(select from rw_private.pool_runs z where z.student=w.student and z.wk=w.wk and z.part>=4 and w.sig=any(z.words[1:z.size])))
 ), books as materialized (
 select distinct on(l.id,rw_private.screen_signature(b)) l.id,rw_private.screen_signature(b) sig,b,i,l.title
 from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(b,i)
 where l.id in (select lib from marked union select lib from planned) and not l.retired_reading
 order by l.id,rw_private.screen_signature(b),i
 ), candidates as (
 select p.student,p.sig,p.card,b.i,coalesce(b.title,p.card->>'book') title,p.wk,p.seq,p.required,false as unknown_word
 from planned p left join books b on b.id=p.lib and b.sig=p.sig
 union all select m.student,m.sig,b.b,b.i,b.title,null,null,false,true from marked m join books b on b.id=m.lib and b.sig=m.sig
 ), chosen as (
 select distinct on(student,sig) *,bool_or(unknown_word) over g as active,
 bool_or(required and wk=mon) over g as thisweek,
 bool_or(required and (extract(day from wk)<=21 or wk=mon)) over g as thismonth
 from candidates where card->>'en'<>'' and card->>'zh'<>''
 window g as (partition by student,sig)
 order by student,sig,required desc,wk desc nulls last,title,i
 ), lists as (
 select student,jsonb_agg(jsonb_strip_nulls(jsonb_build_object('book',title,'sourceNo',i,'en',card->>'en','zh',card->>'zh','pos',card->>'pos','forms',card->'forms','source_forms',card->>'source_forms','phonetic',coalesce(nullif(card->>'phonetic',''),card->>'source_phonetic'),'week',thisweek,'month',thismonth,'all',active,'extra',not required and wk is not null)) order by wk desc nulls last,seq,title,i,sig) words
 from chosen group by student)
 select jsonb_build_object('week',mon,'end',mon+6,'cohort',p_cohort,'students',coalesce(jsonb_agg(jsonb_build_object('name',r.display_name,'id',r.user_id,'words',coalesce(l.words,'[]')) order by r.user_id),'[]')) into result
 from roster r left join lists l on l.student=r.user_id;
 return result;
end$$;
revoke all on function public.rw_sheet_scopes(text,uuid) from public,anon;
grant execute on function public.rw_sheet_scopes(text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
