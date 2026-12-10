begin;
create table if not exists rw_private.self_vocab_tests(
 id uuid primary key default gen_random_uuid(),
 student uuid not null references public.rw_members(user_id),
 library uuid not null references public.rw_libraries(id),
 title text not null,
 words jsonb not null,
 answers jsonb not null default '{}',
 revealed jsonb not null default '{}',
 created_at timestamptz not null default now(),
 finished_at timestamptz
);
alter table rw_private.self_vocab_tests enable row level security;
revoke all on rw_private.self_vocab_tests from public,anon,authenticated;
create unique index if not exists self_vocab_open on rw_private.self_vocab_tests(student,library) where finished_at is null;
create index if not exists self_vocab_history on rw_private.self_vocab_tests(student,library,finished_at desc);
create or replace function rw_private.self_vocab_books(pupil uuid) returns jsonb language sql stable set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,'book',l.book,'category',l.category,'word_count',jsonb_array_length(l.words),'updated_at',l.updated_at,
 'known',c.known,'unknown',c.unknown,'pending',jsonb_array_length(l.words)-c.known-c.unknown,
 'in_progress',exists(select from rw_private.self_vocab_tests t where t.student=pupil and t.library=l.id and t.finished_at is null),
 'history',coalesce((select jsonb_agg(x order by x->>'at' desc) from
 (select jsonb_build_object('id',t.id,'at',t.finished_at,'total',jsonb_array_length(t.words),
  'correct',(select count(*) from jsonb_each(t.answers) a where a.value='true'),
  'unknown_total',(select count(*) from jsonb_array_elements(t.words) w where not (w->>'was_familiar')::bool),
  'unknown_correct',(select count(*) from jsonb_array_elements(t.words) with ordinality e(w,n) where not (w->>'was_familiar')::bool and t.answers->(n-1)::text='true'),
  'known_total',(select count(*) from jsonb_array_elements(t.words) w where (w->>'was_familiar')::bool),
  'known_correct',(select count(*) from jsonb_array_elements(t.words) with ordinality e(w,n) where (w->>'was_familiar')::bool and t.answers->(n-1)::text='true')) x
  from rw_private.self_vocab_tests t where t.student=pupil and t.library=l.id and t.finished_at is not null order by t.finished_at desc limit 30) recent),'[]')) order by l.title),'[]')
from public.rw_libraries l
cross join lateral (
 select count(*) filter(where s.decided and s.familiar) known,count(*) filter(where s.decided and not s.familiar) unknown
 from jsonb_array_elements(l.words) w left join public.rw_book_screening s on s.student=pupil and s.library=l.id and s.signature=rw_private.screen_signature(w)
) c
where exists(select from public.rw_bookshelf b where b.student=pupil and b.library=l.id)
 or exists(select from public.rw_book_screening s where s.student=pupil and s.library=l.id and s.decided)
 or exists(select from rw_private.self_vocab_tests s where s.student=pupil and s.library=l.id)
 or exists(select from public.rw_pinned_tasks p join public.rw_members m on m.user_id=pupil where p.library=l.id and p.active and (p.recipient is null or p.recipient=pupil) and (p.cohort is null or p.cohort=m.cohort) and p.kind='screening' and p.starts_on<=(now() at time zone 'Asia/Shanghai')::date and (p.ends_on is null or p.ends_on>=(now() at time zone 'Asia/Shanghai')::date))
$$;
revoke all on function rw_private.self_vocab_books(uuid) from public,anon,authenticated;
create or replace function public.rw_self_vocab(p_action text,p_library uuid default null,p_student uuid default null,p_test uuid default null,p_index int default null,p_token uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); pupil uuid:=coalesce(p_student,u); role_name text; member public.rw_members; l public.rw_libraries; t rw_private.self_vocab_tests; current_word jsonb; token uuid; known_count int; unknown_count int; selected jsonb;
begin
 select role into role_name from public.rw_members where user_id=u;
 select * into member from public.rw_members where user_id=pupil and role='student';
 if u is null or member.user_id is null or role_name is null or (role_name<>'teacher' and u<>pupil) then raise exception '无权访问该学生的测试' using errcode='42501';end if;
 if p_action='list' then return rw_private.self_vocab_books(pupil);end if;
 if role_name<>'student' or u<>pupil or not member.password_changed or rw_private.in_student_view() then raise exception '请使用学生自己的账号测试' using errcode='42501';end if;
 if p_action='begin' then
  select * into l from public.rw_libraries where id=p_library;
  if l.id is null then raise exception '词书不存在';end if;
  perform pg_advisory_xact_lock(hashtextextended('self-vocab:'||u||':'||p_library,0));
  select * into t from rw_private.self_vocab_tests where student=u and library=p_library and finished_at is null;
  if not found then
   with entries as materialized (
    select w||jsonb_build_object('original_index',n-1,'was_familiar',s.familiar) entry,s.familiar,s.decided
    from jsonb_array_elements(l.words) with ordinality e(w,n)
    left join public.rw_book_screening s on s.student=u and s.library=l.id and s.signature=rw_private.screen_signature(w)
   ), sampled as (
    select entry from entries where decided and not familiar
    union all
    select entry from (select entry from entries where decided and familiar order by random() limit (select ceil(count(*)*.20)::int from entries where decided and familiar)) known
   ) select (select count(*) from entries where decided and familiar),(select count(*) from entries where decided and not familiar),(select jsonb_agg(entry order by random()) from sampled)
     into known_count,unknown_count,selected;
   if known_count+unknown_count<>jsonb_array_length(l.words) then raise exception '请先完成这本词书的筛选';end if;
   if selected is null then raise exception '暂无可测试词汇';end if;
   insert into rw_private.self_vocab_tests(student,library,title,words) values(u,l.id,l.title,selected) returning * into t;
  end if;
  return jsonb_build_object('id',t.id,'library',t.library,'title',t.title,'words',t.words,'answers',t.answers);
 end if;
 select * into t from rw_private.self_vocab_tests where id=p_test and student=u for update;
 if not found then raise exception '测试不存在或无权访问' using errcode='42501';end if;
 if p_action='finish' then
  if (select count(*) from jsonb_each(t.answers))<>jsonb_array_length(t.words) then raise exception '请完成全部词汇测试';end if;
  if t.finished_at is null then update rw_private.self_vocab_tests set finished_at=now() where id=t.id;end if;
  return jsonb_build_object('total',jsonb_array_length(t.words),'correct',(select count(*) from jsonb_each(t.answers) a where a.value='true'),
    'unknown_total',(select count(*) from jsonb_array_elements(t.words) w where not (w->>'was_familiar')::bool),
    'unknown_correct',(select count(*) from jsonb_array_elements(t.words) with ordinality e(w,n) where not (w->>'was_familiar')::bool and t.answers->(n-1)::text='true'),
    'known_total',(select count(*) from jsonb_array_elements(t.words) w where (w->>'was_familiar')::bool),
    'known_correct',(select count(*) from jsonb_array_elements(t.words) with ordinality e(w,n) where (w->>'was_familiar')::bool and t.answers->(n-1)::text='true'));
 end if;
 if t.finished_at is not null then raise exception '本次测试已完成';end if;
 if p_index is null or p_index<0 or p_index>=jsonb_array_length(t.words) then raise exception '无效词条';end if;
 current_word:=t.words->p_index;
 if p_action='reveal' then
  token:=gen_random_uuid();
  update rw_private.self_vocab_tests set revealed=revealed||jsonb_build_object(p_index::text,token) where id=t.id;
  return jsonb_build_object('word',current_word->>'en','meaning',current_word->>'zh','token',token);
 elsif p_action='confirm' then
  if p_token is null or t.revealed->>p_index::text is distinct from p_token::text then raise exception '请核对词义后确认';end if;
 elsif p_action<>'unknown' or p_action is null then raise exception '无效操作';end if;
 update rw_private.self_vocab_tests set answers=answers||jsonb_build_object(p_index::text,p_action='confirm') where id=t.id;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.rw_self_vocab(text,uuid,uuid,uuid,int,uuid) from public,anon;
grant execute on function public.rw_self_vocab(text,uuid,uuid,uuid,int,uuid) to authenticated;
do $$declare s text:=pg_get_functiondef('public.rw_student_view(uuid,text,text,jsonb,jsonb)'::regprocedure);begin
if strpos(s,'/rest/v1/rpc/rw_self_vocab')=0 then
 execute replace(s,$old$when '/rest/v1/rpc/rw_screen_book'$old$,$new$when '/rest/v1/rpc/rw_self_vocab' then if action<>'list' or action is null then raise exception '只读查看';end if; result:=public.rw_self_vocab('list'); when '/rest/v1/rpc/rw_screen_book'$new$);
end if;
end $$;
notify pgrst,'reload schema';
commit;
