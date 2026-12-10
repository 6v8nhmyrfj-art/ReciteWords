-- Threshold regression: test student only, all changes roll back.
begin;
do $$declare pupil uuid; l1 uuid;l2 uuid;l3 uuid;st int; result int; remaining int;begin
select user_id into strict pupil from public.rw_members where is_test and test_active order by user_id limit 1;
select id into strict l1 from public.rw_libraries where title='基础突破词汇手册512';
select id into strict l2 from public.rw_libraries where title='进阶提升词汇手册243';
select id into strict l3 from public.rw_libraries where title='高分冲刺词汇手册178';
-- Use only an existing test identity and roll back every change.
delete from public.rw_book_screening where student=pupil and library in(l1,l2,l3);
insert into public.rw_book_screening(student,library,signature,word_index,familiar,decided)
select pupil,l.id,rw_private.screen_signature(w),n-1,n>99,true
from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n) where l.id=l1;
select max(level) into result from rw_private.handbook_screen_path(pupil);
if result<>2 then raise exception '99 unfamiliar should advance to tier 2: %',result;end if;
update public.rw_book_screening set familiar=false where student=pupil and library=l1 and word_index=99;
select max(level) into result from rw_private.handbook_screen_path(pupil);
if result<>1 then raise exception '100 should stop: %',result;end if;
update public.rw_book_screening set familiar=false where student=pupil and library=l1 and word_index=100;
select max(level) into result from rw_private.handbook_screen_path(pupil);
if result<>1 then raise exception '101 should stop: %',result;end if;
update public.rw_book_screening set familiar=word_index>=98 where student=pupil and library=l1;
insert into public.rw_book_screening(student,library,signature,word_index,familiar,decided)
select pupil,l.id,rw_private.screen_signature(w),n-1,n>1,true
from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n) where l.id=l2 and n<243;
select max(level) into result from rw_private.handbook_screen_path(pupil);
if result<>2 then raise exception 'Unfinished tier 2 must not jump to tier 3: %',result;end if;
insert into public.rw_book_screening(student,library,signature,word_index,familiar,decided)
select pupil,l.id,rw_private.screen_signature(w),n-1,true,true
from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n) where l.id=l2 and n=243;
select max(level) into result from rw_private.handbook_screen_path(pupil);
if result<>3 then raise exception 'Cumulative 99 should advance to tier 3: %',result;end if;
update public.rw_book_screening set familiar=false where student=pupil and library=l2 and word_index=1;
select max(level) into result from rw_private.handbook_screen_path(pupil);
if result<>2 then raise exception 'Cumulative 100 should stop at tier 2: %',result;end if;
update public.rw_book_screening set familiar=true where student=pupil and library=l2 and word_index=1;
insert into public.rw_book_screening(student,library,signature,word_index,familiar,decided)
select pupil,l.id,rw_private.screen_signature(w),n-1,true,true
from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n) where l.id=l3;
select max(level),sum(jsonb_array_length(p.remaining)) into result,remaining from rw_private.handbook_screen_path(pupil) p;
if result<>3 or remaining<>0 then raise exception 'Exhausted series should finish: %, %',result,remaining;end if;
raise notice 'Series path: 99/100/101, unfinished second book, cumulative threshold, all three done passed';
end $$;
rollback;
