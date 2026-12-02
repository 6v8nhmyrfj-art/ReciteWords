begin;
do $$
declare src public.rw_libraries; subset jsonb; book_id uuid; grade text; member_group record; parent uuid;
begin
 for src in select * from public.rw_libraries where title like '2026年秋季｜%年级｜写作｜%' loop
 grade:=split_part(src.title,'｜',2);
 select jsonb_agg(w||jsonb_build_object('screen_direction','zh-en','source_library',src.id) order by case w->>'kind' when 'word' then 0 else 1 end,(s->>'number')::int) into subset
 from jsonb_array_elements(src.words) w cross join lateral jsonb_array_elements(w->'sources') s
 where s->>'topic' like '话题1 %' and w->>'kind' in ('word','phrase');
 if jsonb_array_length(subset) is distinct from 120 then raise exception '话题范围异常 %',grade;end if;
 book_id:=md5(src.id::text||':writing-topic1')::uuid;
 insert into public.rw_libraries(id,title,category,words) values(book_id,grade||' · 2026秋作文话题1 · 100词＋20短语','writing',subset) on conflict(id) do nothing;
 for member_group in select distinct cohort from public.rw_members where role='student' and not is_test and (cohort like grade||'%' or (grade='九年级' and cohort='1对1班级')) loop
 select created_by into strict parent from public.rw_pinned_tasks where cohort=member_group.cohort and active and title like '%完型%' limit 1;
 insert into public.rw_pinned_tasks(id,title,instructions,cohort,kind,library,created_by)
 values(md5(book_id::text||member_group.cohort)::uuid,'作文话题 1 · 中翻英筛词','看中文想英文，再翻卡核对。筛完100个单词和20个短语即完成。',member_group.cohort,'screening',book_id,parent) on conflict(id) do nothing;
 end loop;
 end loop;
end $$;
-- Carry writing decisions to the original writing book for subsequent homework.
create or replace function rw_private.sync_topic_screen() returns trigger language plpgsql security definer set search_path='' as $$
declare parent uuid; idx integer;
begin
 if not new.decided then return new;end if;
 select (l.words->0->>'source_library')::uuid into parent from public.rw_libraries l where id=new.library and l.words->0->>'screen_direction'='zh-en';
 if parent is null then return new;end if;
 select n-1 into idx from public.rw_libraries l cross join lateral jsonb_array_elements(l.words) with ordinality arr(w,n) where l.id=parent and rw_private.screen_signature(w)=new.signature limit 1;
 if idx is not null then
 insert into public.rw_book_screening(student,library,signature,word_index,familiar,decided) values(new.student,parent,new.signature,idx,new.familiar,true)
 on conflict(student,library,signature) do update set familiar=excluded.familiar,decided=true,updated_at=now();end if;
 return new;
end $$;
drop trigger if exists rw_sync_topic_screen on public.rw_book_screening;
create trigger rw_sync_topic_screen after insert or update of familiar,decided on public.rw_book_screening for each row execute function rw_private.sync_topic_screen();
create or replace function public.rw_teacher_speech_trial(p_student uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.rw_class_goals; indices integer[]; sid uuid:=gen_random_uuid(); grp text;
begin
 if not exists(select 1 from public.rw_members where user_id=auth.uid() and role='teacher') then raise exception '仅教师可用';end if;
 if p_student is null then return (select jsonb_agg(jsonb_build_object('id',user_id,'name',display_name,'class',cohort,'test',is_test) order by is_test desc,cohort,display_name) from public.rw_members where role='student' and (not is_test or test_active));end if;
 select cohort into strict grp from public.rw_members where role='student' and user_id=p_student and (not is_test or test_active);
 select * into strict g from public.rw_class_goals where cohort=grp and title ~ '完[型形]' order by updated_at desc limit 1;
 select array_agg(n order by n) into indices from (select n::int from jsonb_array_elements(g.words) with ordinality a(w,n) where n between g.start_index and g.end_index and w->>'en' ~ '^[A-Za-z]+$' order by n limit 10) choice;
 if cardinality(indices) is distinct from 10 then raise exception '本班完形词书可测试单词不足10个';end if;
 insert into public.rw_class_sessions(id,actor,student,goal,revision,mode,indices,questions) values(sid,auth.uid(),p_student,g.id,g.revision,'learning',indices,'[]');
 return public.rw_class_pronunciation_open(sid);
end $$;
revoke all on function public.rw_teacher_speech_trial(uuid) from public,anon;
grant execute on function public.rw_teacher_speech_trial(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
