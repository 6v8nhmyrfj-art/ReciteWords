-- Isolated test transaction. Never persist the rehearsed week.
begin;
do $$
declare x uuid; t uuid; n int; k uuid; q jsonb; res jsonb; tries int; a text; s uuid; denied boolean:=false; nextwk date:=date_trunc('week',(now() at time zone 'Asia/Shanghai'))::date+7;
begin
 select user_id into strict x from public.rw_members where is_test and test_active and cohort='七年级青云班';
 select user_id into strict t from public.rw_members where is_test and test_active and cohort='八年级青云班';
 perform set_config('request.jwt.claim.sub',x::text,true);
 k:=(public.rw_form_cards('pool_add','{"amount":1}')->>'id')::uuid;
 perform set_config('request.jwt.claim.sub',t::text,true);
 begin perform public.rw_form_cards('open',jsonb_build_object('task',k)); exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'access';end if;
 perform set_config('request.jwt.claim.sub',x::text,true);
 select id into s from public.rw_libraries where title like '%七年级%写作%' limit 1;
 update rw_private.pool_words v set card=l.words->0||'{"writing":true}'::jsonb,lib=l.id from public.rw_libraries l,rw_private.pool_runs z where l.id=s and z.id=k and z.student=v.student and z.wk=v.wk and v.sig=z.words[1];
 q:=public.rw_form_cards('open',jsonb_build_object('task',k));
 if q->'question'->>'mode' is distinct from 'dictation' or q->'question' ? 'base' then raise exception 'dictation';end if;
 res:=public.rw_form_cards('answer',jsonb_build_object('task',k,'idx',0,'id',gen_random_uuid(),'answer','__wrong__'));
 a:=res->>'word';
 res:=public.rw_form_cards('answer',jsonb_build_object('task',k,'idx',1,'id',gen_random_uuid(),'answer',a));
 if res->>'ok'<>'true' or not exists(select from rw_private.pool_runs where id=k and hits=size and cursor=2) then raise exception 'correction';end if;
 perform rw_private.publish_pool(nextwk);
 if rw_private.publish_pool(nextwk)<>0 then raise exception 'not idempotent';end if;
 if exists(select student from rw_private.pool_runs where wk=nextwk group by student having sum(size)filter(where part<3) is distinct from max(size)filter(where part=3) or max(size)>200) then raise exception 'scope';end if;
 if exists(select from rw_private.pool_runs where student=x and wk=nextwk and size<>case part when 3 then 200 when 2 then 80 else 60 end) then raise exception 'split';end if;
 raise notice 'Account isolation, writing, mistake retry, next Monday full cycle & replay passed';
end$$;
rollback;
