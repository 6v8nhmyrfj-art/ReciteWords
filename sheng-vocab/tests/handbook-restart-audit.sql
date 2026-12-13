-- Test-only simulation. All mutations roll back, including task publication.
begin;
set constraints all deferred;
do $$
declare u uuid; grp text; lib1 uuid; lib2 uuid; old uuid; fresh uuid:=gen_random_uuid();paired uuid:=gen_random_uuid();
 t uuid; today date:=(now() at time zone 'Asia/Shanghai')::date; first_day date; k int;
begin
 select user_id into strict t from public.rw_members where role='teacher';
 select id into strict lib1 from public.rw_libraries where title='基础突破词汇手册512';
 select id into strict lib2 from public.rw_libraries where title='进阶提升词汇手册243';
 select m.user_id,m.cohort,p.id into strict u,grp,old from public.rw_members m join public.rw_pinned_tasks p on p.recipient=m.user_id
 where m.is_test and m.test_active and p.library=lib1 and p.kind='screening' and p.starts_on<=today
 and exists(select from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id where r.student=m.user_id and r.lib=lib2 and b.handbook_plan)
 order by p.starts_on desc,p.id limit 1;
 select greatest(today+1,max(anchor)+1) into first_day from rw_private.cycle_runs where student=u and lib=lib2;
 update public.rw_pinned_tasks set active=false where recipient=u and library in(lib1,lib2);
 insert into rw_private.retired_assignment(id)
 select id::text from rw_private.cycle_runs where student=u and lib=lib2 on conflict do nothing;
 insert into public.rw_pinned_tasks(id,recipient,title,cohort,kind,library,starts_on,ends_on,created_by)
 values(fresh,u,'基础突破512 · 再次筛词',grp,'screening',lib1,today,first_day+6,t);
 insert into rw_private.handbook_restarts(previous_pin,new_base,student,first_day,records) values(old,fresh,u,first_day,'[]');
 delete from public.rw_book_screening where student=u and library in(lib1,lib2);
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform public.rw_screen_book('unknown',lib1,0);
 if not exists(select from rw_private.handbook_screen_path(u) where level=1 and jsonb_array_length(remaining)=511) then raise exception 'First word failed';end if;
 insert into public.rw_book_screening(student,library,signature,word_index,familiar,decided)
 select u,lib1,rw_private.screen_signature(w),n-1,true,true from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality e(w,n)
 where l.id=lib1 and n between 2 and 511;
 if rw_private.assign_next_handbook(u,lib1) then raise exception 'advanced early';end if;
 -- A pre-assigned second screening with its own reviews blocks duplicate auto-publication.
 insert into public.rw_pinned_tasks(id,recipient,title,cohort,kind,library,starts_on,ends_on,created_by)
 values(paired,u,'进阶提升243 · 再次筛词',grp,'screening',lib2,today,first_day+6,t);
 perform rw_private.ensure_screen_review_tasks(paired);
 perform public.rw_screen_book('unknown',lib1,511);
 if (select count(*) from rw_private.personal_batches where screening_review_pin=paired)<>3
   or exists(select from public.rw_pinned_tasks where recipient=u and active and library=lib2 and id<>paired)
 then raise exception 'Paired book duplicated or reviews missing';end if;
 update public.rw_pinned_tasks set active=false where id=paired;
 if not rw_private.assign_next_handbook(u,lib1) then raise exception 'Missing follow-up after withdrawal';end if;
 if rw_private.assign_next_handbook(u,lib1) then raise exception 'duplicate';end if;
 select count(*) into k from rw_private.cycle_runs r join rw_private.personal_batches b on b.run=r.id
 join public.rw_pinned_tasks p on p.id=b.pin where r.lib=lib2 and r.student=u and r.anchor=first_day and b.handbook_plan and p.active and p.recipient=u;
 if k<>6 then raise exception 'Expected six fresh follow-up stages, found %',k;end if;
 raise notice 'PASS: test account first card, delayed advance, fresh second book after retirement, no duplicates';
end $$;
rollback;
