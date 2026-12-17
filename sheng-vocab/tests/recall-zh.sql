-- Always roll back, including the synthetic legacy oral question.
begin;
do $$
declare x uuid; sid uuid; s jsonb; wk0 date:=date_trunc('week',now() at time zone 'Asia/Shanghai')::date;
 day0 date:=wk0-80; n int; bad int;
begin
 if not rw_private.recall_zh('{"en":"patient","zh":"adj. 有耐心的"}','耐心的')
 or rw_private.recall_zh('{"en":"patient","zh":"n. 病人"}','耐心的')
 or rw_private.recall_zh('{"en":"protect","zh":"保护"}','保护，破坏')
 or rw_private.recall_zh('{"en":"protect","zh":"保护"}','')
 or rw_private.recall_zh('{"en":"protect","zh":"保护"}','保护（不保护）')
 or not rw_private.recall_zh('{"en":"be good at","zh":"擅长……"}','擅长')
 or not rw_private.recall_zh('{"en":"mean","zh":"意思是；意味着"}','意思是')
 or not rw_private.recall_zh('{"en":"take part in","zh":"参加"}','意思是：参与。')
 or rw_private.recall_zh('{"en":"if","zh":"如果……，就……"}','如果')
 then raise exception 'Chinese oral grading mismatch';end if;
 select count(*),count(*) filter(where rw_private.recall_zh(card,card->>'zh') is not true
  or rw_private.recall_zh(card,card->>'en') is not false) into n,bad
 from rw_private.recall_tasks t cross join lateral unnest(t.words) s(sig)
 join rw_private.pool_words w on w.student=t.student and w.wk=t.wk and w.sig=s.sig where t.wk=wk0;
 if bad<>0 then raise exception 'Word grading mismatches %',bad;end if;
 select user_id into strict x from public.rw_members where is_test and test_active and password_changed limit 1;
 perform set_config('request.jwt.claim.sub',x::text,true);
 while exists(select from public.rw_daily_oral where student=x and day=day0)
    or exists(select from rw_private.withdrawn_oral_weeks where day0 between week_start and week_start+6)
 loop day0:=day0-7;end loop;
 insert into public.rw_daily_oral(student,day,questions) values(x,day0,'[[{"word":{"en":"protect","zh":"保护"}}]]') returning id into sid;
 s:=public.rw_daily_oral_run('answer',jsonb_build_object('day',day0,'session',sid,'direction','en-zh','round',0,'offset',0,'attempt',1,'text','保卫'));
 if (s->>'round')::int is distinct from 1 then raise exception 'legacy oral mismatch';end if;
 raise notice 'Mandarin answers verified for % prompts and legacy daily oral',n;
end$$;
rollback;
