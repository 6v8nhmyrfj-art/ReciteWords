-- Student oral recall uses English cues and Mandarin answers for existing and future batches.
-- Keep frozen lists, IDs, hits, attempts, ownership checks and scheduling unchanged.
begin;
set local lock_timeout='5s';
create or replace function rw_private.recall_zh_clean(v text) returns text
language sql immutable strict set search_path='' as $$
 select regexp_replace(regexp_replace(regexp_replace(regexp_replace(
   normalize(v,NFKC), U&'[\200B-\200D\FEFF]', '', 'g'),
   '^\s*((n|v|vt|vi|adj|adv|prep|conj|pron|num|art|det|aux|int|interj|phr)\.\s*/?\s*)+', '', 'i'),
   '\s+', '', 'g'),'[。.!?,、;]+$','','g')
$$;
revoke all on function rw_private.recall_zh_clean(text) from public,anon,authenticated;

-- Same word/sense-specific aliases as recall-match.mjs. Never trust a client verdict.
create or replace function rw_private.recall_zh(w jsonb,raw text) returns boolean
language plpgsql immutable set search_path='' as $$
declare
 target text:=trim(w->>'zh'); headword text:=lower(trim(w->>'en'));
 answer text:=regexp_replace(normalize(raw,NFKC),'^\s*(这个词的意思是|意思是|意思为)\s*:?\s*','');
 allowed text[]:='{}'; synonyms text[]; pieces text[]; item text; plain text;
begin
 if coalesce(headword,'')='' or coalesce(target,'')='' or coalesce(raw,'')='' or length(raw)>500 then return false;end if;
 if w->>'kind'='sentence' or target ~ '[。!?？！]' then pieces:=array[target];
 else
  pieces:=regexp_split_to_array(target,case when target~'[()（）…]|\.\.\.' then E'[;；\n]' else E'[;；,，、/\n]' end);
 end if;
 foreach item in array pieces loop
  item:=rw_private.recall_zh_clean(item);
  if item='' then continue;end if;
  plain:=regexp_replace(item,'\((复数|过去式|现在分词|过去分词|宾格|主格|人名|姓氏|不定冠词|长度单位|称谓|常用|英式动词|需结合上下文|[a-zA-Z])[^()]*\)$','');
  allowed:=allowed||array[item,plain,regexp_replace(plain,'\.{3,}','','g')];
 end loop;
 allowed:=array_remove(allowed,'');
 select array_agg(normalize(val,NFKC)) into synonyms from jsonb_array_elements_text(
   $aliases${"protect": ["保护", "保卫"], "progress": ["进步", "进展"], "communicate": ["交流", "沟通"], "confident": ["自信的", "有信心的", "自信", "有信心"], "advice": ["建议", "忠告"], "improve": ["提高", "改善", "改进", "变得更好"], "opportunity": ["机会", "机遇"], "patient": ["耐心的", "有耐心的", "有耐心"], "encourage": ["鼓励", "激励"], "discover": ["发现", "发觉"], "discuss": ["讨论", "商讨"], "reduce": ["减少", "降低"], "choose": ["选择", "挑选"], "prepare": ["准备", "预备"], "believe": ["相信", "信任"], "beautiful": ["美丽的", "漂亮的", "好看的", "美丽", "漂亮", "好看"], "difficult": ["困难的", "难的", "困难", "难"], "important": ["重要的", "重要"], "happy": ["高兴的", "快乐的", "开心的", "高兴", "快乐", "开心"], "finish": ["完成", "结束"], "quickly": ["迅速地", "快速地", "很快地", "迅速", "快速"], "finally": ["终于", "最终", "最后"], "arrive": ["到达", "抵达"], "take part in": ["参加", "参与"], "look after": ["照顾", "照料"], "take care of": ["照顾", "照料"], "be interested in": ["对……感兴趣", "对……有兴趣"]}$aliases$::jsonb->headword) g(val);
 if allowed && synonyms then allowed:=allowed||synonyms;end if;
 if rw_private.recall_zh_clean(raw)=any(allowed) or rw_private.recall_zh_clean(answer)=any(allowed)
   or (rw_private.recall_zh_clean(raw)<>'' and rw_private.recall_zh_clean(raw)=rw_private.recall_zh_clean(target))
 then return true;end if;
 pieces:=regexp_split_to_array(answer,E'[;,、/\n]');
 if cardinality(pieces) not between 1 and 8 then return false;end if;
 foreach item in array pieces loop
  if not (rw_private.recall_zh_clean(item)=any(allowed)) then return false;end if;
 end loop;
 return true;
end$$;
revoke all on function rw_private.recall_zh(jsonb,text) from public,anon,authenticated;

-- Preserve deployed access controls, lost-response retries and group progress.
do $patch$
declare src text; a int; b int;
begin
 src:=pg_get_functiondef('public.rw_recall_task(text,jsonb)'::regprocedure);
 if position('rw_private.recall_zh(' in src)=0 then
  a:=strpos(src,'k:=rw_private.recall_key(raw);');
  b:=strpos(src,'insert into rw_private.recall_answers(');
  if a=0 or b<=a or strpos(src,'if p_action=''open'' then')=0 then raise exception 'Unexpected recall function'; end if;
  src:=left(src,a-1)||$v$
  if p->>'direction' is distinct from 'en-zh' then raise exception '口答已改为看英文说中文，请刷新网页后继续';end if;
  correct:=rw_private.recall_zh(card0,raw);
 $v$||substr(src,b);
  src:=replace(src,'if p_action=''open'' then',$v$if p_action='open' then
  if p->>'direction' is distinct from 'en-zh' then raise exception '口答已改为看英文说中文，请刷新网页后继续';end if;$v$);
  src:=replace(src,'jsonb_build_object(''words'',cards','jsonb_build_object(''direction'',''en-zh'',''words'',cards');
  if strpos(src,'''direction'',''en-zh''')=0 then raise exception 'Missing direction contract';end if;
  execute src;
 end if;
 src:=pg_get_functiondef('rw_private.daily_oral(text,jsonb)'::regprocedure);
 if position('rw_private.recall_zh(' in src)=0 then
  a:=strpos(src,'correct:=rw_private.mastery_norm(');
  b:=strpos(src,'results:=s.answers||');
  if a=0 or b<=a then raise exception 'Unexpected daily oral function';end if;
  execute left(src,a-1)||$v$
  if p->>'direction' is distinct from 'en-zh' then raise exception '口答已更新，请刷新后继续';end if;
  correct:=rw_private.recall_zh(q->'word',ans);
 $v$||substr(src,b);
 end if;
end
$patch$;
notify pgrst,'reload schema';
commit;
