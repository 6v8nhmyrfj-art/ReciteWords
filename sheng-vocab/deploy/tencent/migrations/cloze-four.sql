begin;
create or replace function rw_private.cloze_card(lib_id uuid,q jsonb,seed text) returns jsonb language plpgsql stable set search_path='' as $$
declare words jsonb; w jsonb; item record; options text[]:=array[q->>'zh']; used text[]; parts text[]; ex text;
begin
 select l.words into words from public.rw_libraries l where l.id=lib_id;
 select v into w from jsonb_array_elements(words)v where v->>'en'=q->>'en' and v->>'zh'=q->>'zh' limit 1;
 used:=regexp_split_to_array(regexp_replace(q->>'zh','\s','','g'),'[;；、，,／/]');
 for item in select v->>'zh' meaning from jsonb_array_elements(words)v
 where lower(v->>'en')<>lower(q->>'en') and trim(v->>'zh')<>''
 order by (v->>'kind' is distinct from w->>'kind'),(v->>'pos' is distinct from w->>'pos'),md5(seed||(v->>'en')) loop
 parts:=regexp_split_to_array(regexp_replace(item.meaning,'\s','','g'),'[;；、，,／/]');
 if not parts && used then options:=array_append(options,item.meaning);used:=used||parts;end if;
 exit when cardinality(options)=4;
 end loop;
 if cardinality(options)<>4 then raise exception '该词书缺少可区分的中文选项';end if;
 ex:=w->>'example';
 if nullif(ex,'') is null then select v->>'example' into ex from public.rw_libraries l cross join lateral jsonb_array_elements(l.words)v where lower(v->>'en')=lower(q->>'en') and v->>'zh'=q->>'zh' and nullif(v->>'example','') is not null limit 1;end if;
 return jsonb_build_object('options',(select jsonb_agg(x order by md5(seed||x)) from unnest(options)x),'meaning',null,'pos',w->>'pos','example',case when ex !~ '[一-龥]' then ex end);
end $$;
revoke all on function rw_private.cloze_card(uuid,jsonb,text) from public,anon,authenticated;
do $$ declare src text:=pg_get_functiondef('public.rw_form_cards(text,jsonb)'::regprocedure);i int;begin
i:=strpos(src,'if r.mode=''cloze'' and q is not null then');
if i=0 then raise exception 'Unexpected card function';end if;
src:=substr(src,1,i-1)||'if r.mode=''cloze'' and q is not null and not r.finished then
 return jsonb_build_object(''idx'',r.cursor,''total'',len,''first'',r.hits,''exam'',r.stage=3,''question'',jsonb_build_object(''mode'',''cloze'',''base'',q->>''en'',''study'',r.stage<3)||rw_private.cloze_card(r.lib,q,r.id::text||'':''||r.cursor));
end if;
'||substr(src,strpos(substr(src,i),'return jsonb_build_object(''idx''')+i-1);
execute src;end $$;
commit;
