-- Exercise only test identities and discard all writes.
begin;
do $$declare
 pupil uuid; item record; tier_no int; l1 uuid; l2 uuid; total int; report int; actual int;grade_no int;pin_id uuid;
begin
 for grade_no in 7..9 loop
  select user_id into strict pupil from public.rw_members where is_test and test_active and cohort=case grade_no when 7 then '七年级青云班' when 8 then '八年级青云班' else '九年级强化班' end;
  delete from public.rw_book_screening where student=pupil and library in (select library from rw_private.series_catalog);
  select library into strict l1 from rw_private.series_catalog where grade=grade_no and tier=1;
  select library into strict l2 from rw_private.series_catalog where grade=grade_no and tier=2;
  for tier_no in 1..8 loop
   select * into strict item from rw_private.series_catalog where grade=grade_no and tier=tier_no;
   select max(level) into report from rw_private.handbook_screen_path(pupil);
   if report is distinct from tier_no then raise exception 'Expected tier %, got %',tier_no,report;end if;
   if not exists(select from rw_private.handbook_screen_path(pupil) where level=tier_no and lib=item.library and remaining<>'[]') then raise exception 'Wrong grade or scope';end if;
   insert into public.rw_book_screening(student,library,signature,word_index,familiar,decided)
   select pupil,l.id,rw_private.screen_signature(w),n-1,case when tier_no=1 then n>48 when tier_no=2 then n>1 else true end,true
   from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n)
   where l.id=item.library and n<jsonb_array_length(l.words) and rw_private.screen_signature(w)<>rw_private.screen_signature(l.words->-1) on conflict do nothing;
   if (select max(level) from rw_private.handbook_screen_path(pupil)) is distinct from tier_no then raise exception 'Incomplete book skipped';end if;
   insert into public.rw_book_screening(student,library,signature,word_index,familiar,decided)
    select pupil,l.id,rw_private.screen_signature(l.words->-1),jsonb_array_length(words)-1,true,true from public.rw_libraries l where l.id=item.library;
   if tier_no=1 then
    foreach total in array array[49,50,51,48] loop
     update public.rw_book_screening set familiar=word_index>=total where student=pupil and library=l1;
     select max(level) into report from rw_private.handbook_screen_path(pupil);
     if report is distinct from (case when total<50 then 2 else 1 end) then raise exception 'Threshold % failed',total;end if;
    end loop;
   elsif tier_no=2 then
    update public.rw_book_screening set familiar=false where student=pupil and library=l2 and word_index=1;
    if (select max(level) from rw_private.handbook_screen_path(pupil)) is distinct from 2 then raise exception 'Cumulative 50 must stop';end if;
    update public.rw_book_screening set familiar=true where student=pupil and library=l2 and word_index=1;
   end if;
  end loop;
  select count(*),sum(jsonb_array_length(remaining)) into report,actual from rw_private.handbook_screen_path(pupil);
  if report<>8 or actual<>0 then raise exception 'Exhaustion failed';end if;
 end loop;
 if exists(select from rw_private.handbook_screen_path((select user_id from public.rw_members where cohort='MySelf' limit 1))) then raise exception 'Personal account assigned';end if;
 raise notice 'G7-G9, 49/50/51, partial, cumulative and exhausted paths passed';
end$$;
rollback;
