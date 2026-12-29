begin;
create or replace function public.rw_practice_sheet(p_student uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=coalesce(p_student,auth.uid()); d date:=(now() at time zone 'Asia/Shanghai')::date;
 mon date:=date_trunc('week',d)::date; m date:=date_trunc('month',d)::date;
 term date:=make_date(extract(year from d)::int,case when extract(month from d)>=9 then 9 when extract(month from d)>=2 then 2 else 1 end,1);
 result jsonb;
begin
 if extract(month from d)=1 then term:=make_date(extract(year from d)::int-1,9,1);end if;
 if not exists(select from public.rw_members s where s.user_id=u and s.role='student' and (not s.is_test or s.test_active)
 and ((auth.uid()=u and s.password_changed) or (not s.is_test and rw_private.in_class(u) and exists(select from public.rw_members where user_id=auth.uid() and role='teacher'))))
 then raise exception '无权访问';end if;
 with items as (
 select p.sig,p.card,p.wk dt from rw_private.pool_words p where p.student=u and p.wk between least(term,mon) and mon
 and (p.required or exists(select from rw_private.pool_runs r where r.wk=p.wk and r.student=u and r.part>=4 and p.sig=any(r.words)))
 union all
 select s.signature,l.words->s.word_index,(s.updated_at at time zone 'Asia/Shanghai')::date
 from public.rw_book_screening s join public.rw_libraries l on l.id=s.library and not l.retired_reading
 where s.student=u and s.decided and not s.familiar and (s.updated_at at time zone 'Asia/Shanghai')::date between least(term,mon) and d
 and rw_private.screen_signature(l.words->s.word_index)=s.signature
 ), uniq as (
 select distinct on(sig) sig,card,max(dt) over(partition by sig) dt from items where card->>'en'<>'' and card->>'zh'<>''
 order by sig,(nullif(card->>'example','') is not null) desc,dt desc
 )
 select jsonb_build_object('grade',(select cohort from public.rw_members where user_id=u),'words',coalesce(jsonb_agg(jsonb_build_object('en',card->>'en','zh',card->>'zh','pos',card->>'pos','example',card->>'example','translation',card->>'translation','week',dt>=mon,'month',dt>=m,'term',dt>=term) order by dt desc,sig),'[]')) into result from uniq;
 return result;
end $$;
revoke all on function public.rw_practice_sheet(uuid) from public,anon;
grant execute on function public.rw_practice_sheet(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
