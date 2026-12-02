begin;
create or replace function rw_private.apply_speech_coaching() returns trigger
language plpgsql security definer set search_path='' as $$
declare idx int; word text; blocked jsonb; coached jsonb; q jsonb; misses jsonb; pos int; total int; hits int; phase text; previous_index int;
begin
 if tg_op='UPDATE' and old.state->>'phase'='retest' and new.state->'indices'=old.state->'indices' then
  previous_index:=(old.state->'queue'->>((old.state->>'cursor')::int))::int;
  if previous_index is not null and not new.state->'passed' @> jsonb_build_array(previous_index) and new.state is distinct from old.state then
   word:=lower(trim(new.words->(previous_index-1)->>'en'));
   insert into rw_private.pronunciation_coaching(student,word,meaning) values(new.student,word,new.words->(previous_index-1)->>'zh') on conflict do nothing;
  end if;
 end if;
 select coalesce(jsonb_agg(i) filter(where c.coached_at is null),'[]'),coalesce(jsonb_agg(i) filter(where c.coached_at is not null),'[]')
 into blocked,coached from jsonb_array_elements_text(new.state->'indices') a(v) cross join lateral (select v::int i) n
 join rw_private.pronunciation_coaching c on c.student=new.student and c.word=lower(trim(new.words->(i-1)->>'en'))
 where not new.state->'passed' @> jsonb_build_array(i);
 new.state:=jsonb_set(new.state,'{passed}',(new.state->'passed')||coached);
 phase:=new.state->>'phase';
 select coalesce(jsonb_agg(v order by n),'[]'),count(*) filter(where n<=(new.state->>'cursor')::int)
 into q,pos from jsonb_array_elements(new.state->'queue') with ordinality a(v,n)
 where not (blocked||coached) @> jsonb_build_array(v);
 select coalesce(jsonb_agg(v),'[]') into misses from jsonb_array_elements(new.state->'missed') v where not (blocked||coached) @> jsonb_build_array(v);
 if pos>=jsonb_array_length(q) then
  q:=misses;misses:='[]';pos:=0;phase:='practice';
 end if;
 total:=jsonb_array_length(new.state->'indices');hits:=jsonb_array_length(new.state->'passed');
 if jsonb_array_length(q)=0 then phase:='complete';end if;
 new.state:=new.state||jsonb_build_object('queue',q,'cursor',pos,'missed',misses,'phase',phase,'coaching',blocked);
 return new;
end $$;
update public.rw_pronunciation_sessions set state=state,version=version+1,updated_at=now() where state->>'phase'='coaching';
create or replace function public.rw_speech_coaching(p_student uuid,p_word text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.rw_members where user_id=auth.uid() and role='teacher') then raise exception '仅教师可查看';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('word',word,'meaning',meaning) order by added_at),'[]') from rw_private.pronunciation_coaching where student=p_student and coached_at is null);
end $$;
commit;
