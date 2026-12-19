-- Keep all student inputs in PostgreSQL. Only aggregate totals leave the server.
begin;
set local statement_timeout='120s';
create temp table recall_books on commit drop as
 select l.id lib,rw_private.screen_signature(v) sig,
 jsonb_build_object('en',v->>'en','zh',v->>'zh','kind',v->>'kind','pos',v->>'pos') card
 from public.rw_libraries l cross join lateral jsonb_array_elements(l.words)e(v);
create temp table recall_pool on commit drop as
 select student,wk,sig,jsonb_build_object('en',card->>'en','zh',card->>'zh','kind',card->>'kind','pos',card->>'pos') card
 from rw_private.pool_words;
create temp table recall_checks on commit drop as
 with glossary as (select card from recall_books union select card from recall_pool)
 select card, rw_private.recall_zh(card,card->>'zh') exact_ok,
 rw_private.recall_zh(card,' 『！ '||left(card->>'zh',1)||'、、、 ？！·' || substr(card->>'zh',2)||'。。。!!  ') noisy_ok,
 rw_private.recall_zh(card,rw_private.recall_compact(card->>'zh')) plain_ok,
 rw_private.recall_zh(card,card->>'en') echo,
 rw_private.recall_zh(card,' … ！！，。、……') empty_ok
 from glossary;
create temp table recall_bad on commit drop as select card from recall_checks
 where (exact_ok and noisy_ok and plain_ok and not echo and not empty_ok) is not true;
do $$
declare missed int; n int; k int; u int; q int; gaps int;
begin
 select count(*),count(distinct lib) into n,k from recall_books;
 raise notice '% books, % entries, % pool records, % distinct grading cards, % failed',k,n,(select count(*) from recall_pool),(select count(*) from recall_checks),(select count(*) from recall_bad);
 select count(*),count(distinct s.signature),count(distinct s.student),count(*) filter(where b.card is null or bad.card is not null)
 into n,k,u,missed from public.rw_book_screening s left join recall_books b on s.library=b.lib and s.signature=b.sig and b.card is not null
 left join recall_bad bad on b.card=bad.card where s.decided and not s.familiar;
 raise notice 'All unfamiliar records %, signatures %, learners incl tests %, missing or invalid %',n,k,u,missed;
 select count(*),count(*) filter(where w.card is null or bad.card is not null) into q,gaps
 from rw_private.recall_tasks t cross join lateral unnest(t.words) z(sig)
 left join recall_pool w on w.student=t.student and w.wk=t.wk and w.sig=z.sig left join recall_bad bad on w.card=bad.card;
 raise notice 'Assigned questions %, missing or invalid %',q,gaps;
 if missed<>0 or gaps<>0 or n=0 or q=0 or exists(select from recall_bad) then raise exception 'Whole vocabulary regression';end if;
 if exists (select from (values
 ('glad','高兴的','！！开，， 心！',true),('glad','高兴的','嗯，意思是…非常开心呀',true),
 ('happy','开心的','愉快、高兴，，，，快乐',true),('spend','花费（时间或金钱）','花钱',true),
 ('neighbor','邻居（英式 neighbour）','邻居',true),
 ('have a deeper understanding of','加深对……的理解','有更深的了解',true),
 ('look after children','照看小孩','照顾孩子们',true),
 ('agree','同意','不， 同意',false),('agree','同意','同意，还有不同意',false),
 ('happy','高兴','高兴、伤心',false),('happy','开心','不开心',false),
 ('different','不同','一样',false),('before','在……之前','之后',false),
 ('patient','病人','耐心',false),('break into','突然开始（哭、笑等）','哭',false)
 ) x(en,zh,reply,ok) where rw_private.recall_zh(jsonb_build_object('en',en,'zh',zh),reply) is distinct from ok)
 then raise exception 'Meaning regression';end if;
end $$;
-- Regression over every synonym row compiled into the live package.
do $check$
declare src text:=pg_get_functiondef('rw_private.recall_zh(jsonb,text)'::regprocedure); n int; fail int;
begin
 with groups0 as (
  select 'test-word' en,key zh,value list from jsonb_each_text(split_part(src,'$vocab$',2)::jsonb)
  union all
  select key,split_part(s,'|',1),s from jsonb_each(split_part(src,'$heads$',2)::jsonb) d
   cross join lateral jsonb_array_elements_text(d.value) e(s)
 ), pairs as (
   select jsonb_build_object('en',en,'zh',zh) card, variant
   from groups0 cross join lateral unnest(string_to_array(list,'|')) e(variant)
 )
 select count(*),count(*) filter(where rw_private.recall_zh(card,' ！！'||left(variant,1)||'…… ，，。'||substr(variant,2)||'！') is not true)
 into n,fail from pairs;
 raise notice 'Dictionary variants tested with noise %, failed %',n,fail;
 if fail<>0 or n<4000 then raise exception 'Compiled dictionary regression';end if;
 if not exists (select from pg_proc where oid='public.rw_recall_task(text,jsonb)'::regprocedure and strpos(prosrc,'rw_private.recall_zh(')>0)
 or has_function_privilege('anon','rw_private.recall_zh(jsonb,text)','execute')
 or has_function_privilege('authenticated','rw_private.recall_zh(jsonb,text)','execute') then raise exception 'Unexpected grading route or permissions';end if;
end $check$;

with replay as materialized (
 select a.ok, rw_private.recall_zh(w.card,a.response) current_ok
 from rw_private.recall_answers a join rw_private.recall_tasks t on a.task=t.id
 join recall_pool w on w.student=t.student and w.wk=t.wk and w.sig=t.words[a.idx+1]
 where a.response ~ '[一-龥]'
)
select 'Historical Chinese answers / newly accepted / newly rejected',count(*),
 count(*) filter(where not ok and current_ok),count(*) filter(where ok and not current_ok) from replay;
rollback;
