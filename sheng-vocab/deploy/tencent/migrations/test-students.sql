begin;
alter table public.rw_members add column is_test boolean not null default false;
alter table public.rw_members add column test_slot int;
alter table public.rw_members add column test_active boolean not null default true;
create unique index rw_test_slot on public.rw_members(cohort,test_slot) where is_test and test_slot is not null;
-- Retire original test accounts from statistics before provisioning replacements.
update public.rw_members set is_test=true,test_active=false where cohort='测试班' and role='student';
CREATE OR REPLACE FUNCTION rw_private.class_progress(p_student uuid, p_page integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid();who public.rw_members; target uuid;result jsonb;
begin
 select * into who from public.rw_members where user_id=u;
 if u is null or who.user_id is null or who.role not in ('teacher','student') then raise exception '请先登录';end if;
 if who.role='teacher' and p_student is null then
  select jsonb_build_object('students',coalesce(jsonb_agg(to_jsonb(x)),'[]')) into result from (
   select m.user_id,m.display_name,m.cohort,count(distinct rw_private.mastery_norm(g.words->(r.word_index-1)->>'en')) as total,
   count(distinct rw_private.mastery_norm(g.words->(r.word_index-1)->>'en')) filter(where r.mode='reading') as reading,
   count(distinct rw_private.mastery_norm(g.words->(r.word_index-1)->>'en')) filter(where r.mode='writing') as writing,
 count(distinct rw_private.mastery_norm(g.words->(r.word_index-1)->>'en')) filter(where r.mode='learning') as learning,
 count(distinct rw_private.mastery_norm(g.words->(r.word_index-1)->>'en')) filter(where r.mode='transform') as transform
   from public.rw_members m left join public.rw_class_passes r on r.student=m.user_id left join public.rw_class_goals g on g.id=r.goal
   where m.role='student' and not m.is_test group by m.user_id,m.display_name,m.cohort order by m.cohort,m.display_name
  ) x;return result;
 end if;
 target:=coalesce(p_student,u);
 if who.role<>'teacher' and target<>u then raise exception '只能查看自己的过关记录';end if;
 if not exists(select 1 from public.rw_members where user_id=target and role='student') then raise exception '学生不存在';end if;
 if p_page is null or p_page<0 or p_page>100000 then raise exception '页码无效';end if;
 with records as (
  select r.*,g.library,g.title,g.words->(r.word_index-1)->>'en' as word,g.words->(r.word_index-1)->>'zh' as meaning,
  rw_private.mastery_norm(g.words->(r.word_index-1)->>'en') as word_key
  from public.rw_class_passes r join public.rw_class_goals g on g.id=r.goal where r.student=target
 ), books as (
  select library,title,mode,count(distinct word_key) as passed,max(passed_at) as latest from records group by library,title,mode
 ), recent as (select word,meaning,title,mode,source,passed_at from records order by passed_at desc,goal,mode,word_index limit 10 offset p_page*10)
 select jsonb_build_object('total',count(distinct word_key),'reading',count(distinct word_key) filter(where mode='reading'),
 'writing',count(distinct word_key) filter(where mode='writing'),'learning',count(distinct word_key) filter(where mode='learning'),'transform',count(distinct word_key) filter(where mode='transform'),'teacher',count(distinct word_key) filter(where source='teacher'),
 'record_count',count(*),'page',p_page,'books',(select coalesce(jsonb_agg(to_jsonb(b) order by latest desc),'[]') from books b),
 'records',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from recent x)) into result from records;
 return result;
end $function$;
CREATE OR REPLACE FUNCTION public.rw_dashboard()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin
if not exists(select from public.rw_members where user_id=auth.uid() and role='teacher') then raise exception 'teacher required';end if;
return jsonb_build_object('members',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from(select user_id,display_name,cohort from public.rw_members where role='student' and not is_test)s),'learned',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from(select p.user_id,lower(trim(t.words->p.word_index->>'en')) word,max(p.learned_on) last_day from public.rw_progress p join public.rw_members rm on rm.user_id=p.user_id and not rm.is_test join public.rw_tasks t on t.id=p.task_id group by 1,2)s),'checked',(select coalesce(jsonb_agg(distinct s.user_id),'[]') from(select p.user_id from public.rw_progress p join public.rw_members rm on rm.user_id=p.user_id and not rm.is_test join public.rw_tasks t on t.id=p.task_id where p.learned_on=(now() at time zone 'Asia/Shanghai')::date group by p.user_id,t.id,t.words having count(*)>=jsonb_array_length(t.words))s),'answers',(select coalesce(jsonb_agg(to_jsonb(s)),'[]') from(select student,word,count(*) n,count(*) filter(where correct) hits from public.rw_answers where student in (select user_id from public.rw_members where not is_test) and at>=date_trunc('week',now() at time zone 'Asia/Shanghai') at time zone 'Asia/Shanghai' group by 1,2)s));end$function$;
CREATE OR REPLACE FUNCTION rw_private.classroom(p_action text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare
 u uuid:=auth.uid(); who public.rw_members; pupil public.rw_members; g public.rw_class_goals; lib public.rw_libraries;
 sess public.rw_class_sessions; old public.rw_class_events; sid uuid; gid uuid; event_id uuid; mode text;
 a int; b int; n int; off int; idx int; hits int:=0; changed int:=0; is_teacher boolean;
 selected int[]; scope_indices int[]; sample_count int; sampled boolean; batch int[]; w jsonb; q jsonb; opts jsonb; qs jsonb:='[]'; results jsonb:='[]'; answer text; ok boolean; result jsonb; cohort_name text; oral_result public.rw_oral_answers;
begin
 select * into who from public.rw_members where user_id=u;
 if u is null or who.user_id is null or who.role not in ('teacher','student') then raise exception '请先登录班级账号'; end if;
 is_teacher:=who.role='teacher';
 if not is_teacher and not who.password_changed then raise exception '请先修改初始密码'; end if;
 if p_action='catalog' then
  return jsonb_build_object('role',who.role,'member',jsonb_build_object('user_id',u,'display_name',who.display_name,'cohort',who.cohort),
   'members',case when is_teacher then (select coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'display_name',m.display_name,'cohort',m.cohort) order by m.cohort,m.display_name),'[]') from public.rw_members m where m.role='student' and not m.is_test) else '[]'::jsonb end,
   'libraries',case when is_teacher then (select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,'count',jsonb_array_length(l.words)) order by l.created_at),'[]') from public.rw_libraries l) else '[]'::jsonb end,
   'goals',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'cohort',x.cohort,'library',x.library,'title',x.title,'start',x.start_index,'end',x.end_index,'revision',x.revision) order by x.updated_at desc),'[]') from public.rw_class_goals x where is_teacher or x.cohort=who.cohort));
 end if;
 if p_action='set_goal' then
  if not is_teacher then raise exception '仅教师可以设置课堂目标'; end if;
  cohort_name:=btrim(p->>'cohort');
  if cohort_name is null or not exists(select 1 from public.rw_members m where m.role='student' and not m.is_test and m.cohort=cohort_name) then raise exception '请选择有效班级'; end if;
  select * into lib from public.rw_libraries where id=(p->>'library')::uuid;
  if not found then raise exception '词书不存在'; end if;
  -- Serialize goal creation and edits; repeated identical save is a no-op.
  perform pg_advisory_xact_lock(hashtextextended(cohort_name||lib.id::text,42));
  select * into g from public.rw_class_goals where cohort=cohort_name and library=lib.id for update;
  a:=(p->>'start')::int; b:=(p->>'end')::int;
  if a is null or b is null or a<1 or b-a+1<1 or b>jsonb_array_length(coalesce(g.words,lib.words)) then raise exception '范围至少 1 个，且不能超出词书'; end if;
  if g.id is null then
   insert into public.rw_class_goals(cohort,library,title,words,start_index,end_index,created_by) values(cohort_name,lib.id,lib.title,lib.words,a,b,u) returning * into g;
  elsif g.start_index<>a or g.end_index<>b then
   if (p->>'revision')::int is distinct from g.revision then raise exception '目标已被更新，请刷新后重试'; end if;
   update public.rw_class_goals set start_index=a,end_index=b,revision=revision+1,updated_at=now() where id=g.id returning * into g;
  end if;
  result:=jsonb_build_object('id',g.id,'revision',g.revision);
  insert into public.rw_class_events(id,actor,goal,kind,payload,result) values(gen_random_uuid(),u,g.id,'range',p,result);
  return result;
 end if;
 if p_action in ('submit','resume') then
  select * into sess from public.rw_class_sessions where id=(p->>'session')::uuid for update;
  if not found or sess.actor<>u then raise exception '测试不存在或不属于当前账号'; end if;
  gid:=sess.goal;sid:=sess.student;mode:=sess.mode;
 else gid:=(p->>'goal')::uuid;sid:=case when is_teacher then (p->>'student')::uuid else u end;mode:=p->>'mode';
  if not is_teacher and p ? 'student' and (p->>'student')::uuid is distinct from u then raise exception '只能访问自己的课堂记录'; end if;
 end if;
 if mode is null or mode not in ('reading','writing','learning','transform') then raise exception '请选择测试方式'; end if;
 select * into g from public.rw_class_goals where id=gid for share;
 select * into pupil from public.rw_members where user_id=sid and role='student';
 if g.id is null or pupil.user_id is null or pupil.cohort is distinct from g.cohort then raise exception '目标或学生不属于这个班级'; end if;
 if not is_teacher and pupil.user_id<>u then raise exception '只能访问自己的课堂记录'; end if;
 if p_action='detail' then
  return jsonb_build_object('goal',jsonb_build_object('id',g.id,'title',g.title,'cohort',g.cohort,'start',g.start_index,'end',g.end_index,'revision',g.revision,'words',g.words),
   'passes',(select coalesce(jsonb_agg(jsonb_build_object('index',r.word_index,'source',r.source,'at',r.passed_at) order by r.word_index),'[]') from public.rw_class_passes r where r.goal=gid and r.student=sid and r.mode=mode and r.word_index between g.start_index and g.end_index),
   'roster',case when is_teacher then (select coalesce(jsonb_agg(to_jsonb(s)),'[]') from (select m.user_id,m.display_name,count(r.word_index) passed from public.rw_members m left join public.rw_class_passes r on r.student=m.user_id and r.goal=gid and r.mode=mode and r.word_index between g.start_index and g.end_index where m.cohort=g.cohort and m.role='student' and not m.is_test group by m.user_id,m.display_name order by m.display_name)s) else '[]'::jsonb end);
 end if;
 if p_action in ('mark','unmark') then
  if not is_teacher then raise exception '仅教师可以认定或撤销过关'; end if;
  event_id:=(p->>'id')::uuid;if event_id is null then raise exception '缺少操作编号'; end if;
  perform pg_advisory_xact_lock(hashtextextended(event_id::text,43));
  select * into old from public.rw_class_events where id=event_id;
  if found then
   if old.actor<>u or old.kind<>p_action or old.payload<>p then raise exception '操作编号冲突'; end if; return old.result;
  end if;
  if (p->>'revision')::int is distinct from g.revision then raise exception '目标已更新，请刷新'; end if;
  if jsonb_typeof(p->'indices') is distinct from 'array' or jsonb_array_length(p->'indices') not between 1 and 5000 then raise exception '请选择词条'; end if;
  select array_agg(distinct value::int) into selected from jsonb_array_elements_text(p->'indices');
  if exists(select 1 from unnest(selected)i where i is null or i<g.start_index or i>g.end_index) then raise exception '词条超出目标范围'; end if;
  if p_action='mark' then
   insert into public.rw_class_passes(goal,student,mode,word_index,source,actor) select gid,sid,mode,i,'teacher',u from unnest(selected)i on conflict do nothing;
  else
   delete from public.rw_class_passes r where r.goal=gid and r.student=sid and r.mode=mode and r.word_index=any(selected) and r.source='teacher';
  end if;
  get diagnostics changed=row_count;result:=jsonb_build_object('changed',changed);
  insert into public.rw_class_events(id,actor,student,goal,mode,kind,payload,result) values(event_id,u,sid,gid,mode,p_action,p,result);return result;
 end if;
 if p_action='begin' then
  event_id:=(p->>'id')::uuid;if event_id is null then raise exception '缺少测试编号'; end if;
  perform pg_advisory_xact_lock(hashtextextended(event_id::text,44));
  select * into sess from public.rw_class_sessions where id=event_id;
  if found then
   if sess.actor<>u or sess.student<>sid or sess.goal<>gid or sess.mode<>mode then raise exception '测试编号冲突'; end if;
   if sess.revision<>g.revision then raise exception '课堂目标已更新，请重新开始'; end if;
   return to_jsonb(sess);
  end if;
  if (p->>'revision')::int is distinct from g.revision then raise exception '目标已更新，请刷新'; end if;
  if p->>'size'='custom' then
   a:=(p->>'start')::int;b:=(p->>'end')::int;
   if a is null or b is null or a<g.start_index or b>g.end_index or b-a+1<1 then raise exception '自选范围至少 1 个且须在老师目标内'; end if;
   n:=b-a+1;
  else
   n:=(p->>'size')::int;if n is null or n not in (10,20,50) then raise exception '请选择 10、20、50 或自选范围'; end if;
   a:=g.start_index;b:=g.end_index;
  end if;
  select array_agg(i order by i) into selected from (select i from generate_series(a,b)i where not exists(select 1 from public.rw_class_passes r where r.goal=gid and r.student=sid and r.mode=mode and r.word_index=i) order by i limit n)s;
  if coalesce(cardinality(selected),0)=0 then raise exception '所选范围已全部过关'; end if;
  if mode='transform' and exists(select 1 from unnest(selected) i where coalesce(g.words->(i-1)->>'transform_prompt',g.words->(i-1)->>'zh','') !~ '(过去|复数|单数|三单|第三人称|分词|比较级|最高级|名词|动词|形容词|副词|反义|变形|词形|形式|→|->)') then raise exception '请使用词形转换词书，提示中需包含原词和变化要求';end if;
  scope_indices:=selected;sampled:=coalesce(p->>'policy'='sampling90',false);
  sample_count:=case when sampled and cardinality(selected)>=10 then ceil(cardinality(selected)/2.0)::int else cardinality(selected) end;
  select array_agg(i order by random()) into selected from (select i from unnest(selected)i order by random() limit sample_count) chosen;
  foreach idx in array selected loop
   w:=g.words->(idx-1);
   if coalesce(btrim(w->>'en'),'')='' or coalesce(btrim(w->>'zh'),'')='' then raise exception '词书有空词条，请老师检查'; end if;
   opts:='[]';
   if mode in ('reading','learning') and not (sampled and coalesce(p->>'response_mode'='oral',false) and mode='reading') then
    select coalesce(jsonb_agg(jsonb_build_object('en',en,'zh',zh)),'[]') into opts from (select distinct on (x->>'zh') x->>'en' en,x->>'zh' zh from jsonb_array_elements(g.words)x where x->>'zh'<>w->>'zh' and rw_private.mastery_norm(x->>'en')<>rw_private.mastery_norm(w->>'en') and coalesce(x->>'zh','')<>'')d;
    select coalesce(jsonb_agg(x),'[]') into opts from (select x from jsonb_array_elements(opts)x order by random() limit 3)d;
    if jsonb_array_length(opts)<3 then raise exception '这本词书至少需要 4 个不同释义才能进行四选一测试'; end if;
    opts:=opts||jsonb_build_array(jsonb_build_object('en',w->>'en','zh',w->>'zh'));
    select jsonb_agg(x order by random()) into opts from jsonb_array_elements(opts)x;
   end if;
   qs:=qs||jsonb_build_array(jsonb_build_object('index',idx,'word',w,'options',opts));
  end loop;
  insert into public.rw_class_sessions(id,actor,student,goal,revision,mode,indices,questions,selected_indices,assessment_version) values(event_id,u,sid,gid,g.revision,mode,selected,qs,scope_indices,case when sampled then 2 else 1 end) returning * into sess;
  if mode='reading' and sampled and p->>'response_mode'='oral' then update public.rw_class_sessions set response_mode='oral' where id=sess.id returning * into sess; end if;
  return to_jsonb(sess);
 end if;
 if p_action='resume' then
  if sess.revision<>g.revision then raise exception '课堂目标已更新，请重新开始'; end if;
  return to_jsonb(sess);
 end if;
 if p_action='submit' then
  if mode='learning' and not exists(select 1 from public.rw_pronunciation_sessions ps where ps.class_session=sess.id and ps.student=sid and ps.revision=g.revision and ps.state->>'phase'='complete') then raise exception '请先完成所有词条的发音过关';end if;
  event_id:=(p->>'id')::uuid;if event_id is null then raise exception '缺少提交编号'; end if;
  select * into old from public.rw_class_events where id=event_id;
  if found then
   if old.actor<>u or old.kind<>'test' or old.payload<>p then raise exception '提交编号冲突'; end if;return old.result;
  end if;
  if sess.revision<>g.revision then raise exception '课堂目标已更新，本次作答未记过关，请重新开始'; end if;
  off:=(p->>'offset')::int;
  if off is distinct from sess.next_offset or off>=cardinality(sess.indices) then raise exception '本组已提交或进度已改变，请恢复测试'; end if;
  if sess.assessment_version=2 and sess.final_result is not null then raise exception '本轮已结算，请查看结果或重新开始';end if;
  n:=case when sess.assessment_version=2 then cardinality(sess.indices) else least(5,cardinality(sess.indices)-off) end;
  if jsonb_typeof(p->'answers') is distinct from 'array' or jsonb_array_length(p->'answers')<>n then raise exception '请完成本组全部题目'; end if;
  for a in 0..n-1 loop
   q:=sess.questions->(off+a);w:=q->'word';idx:=(q->>'index')::int;answer:=p->'answers'->>a;
   if answer is null or length(answer)>1000 then raise exception '答案格式不正确'; end if;
   ok:=rw_private.mastery_norm(answer)<>'' and rw_private.mastery_norm(answer)=rw_private.mastery_norm(w->>'en');
   if mode in ('writing','transform') and jsonb_typeof(w->'alternatives')='array' then
    ok:=ok or exists(select 1 from jsonb_array_elements_text(w->'alternatives')x where rw_private.mastery_norm(x)=rw_private.mastery_norm(answer) and rw_private.mastery_norm(answer)<>'');
   end if;
   if sess.response_mode='oral' and answer<>'' then
    select * into oral_result from public.rw_oral_answers where id=substring(answer from 6)::uuid and session=sess.id and question_index=idx and actor=u;
    if left(answer,5)<>'oral:' or not found or oral_result.verdict is null or oral_result.verdict not in ('correct','incorrect') then raise exception '口述答案尚未完成判定'; end if;
    ok:=oral_result.verdict='correct';answer:=oral_result.transcript;
   end if;
   if sess.response_mode<>'oral' and mode in ('reading','learning') and answer<>'' and not exists(select 1 from jsonb_array_elements(q->'options')o where o->>'en'=answer) then raise exception '请选择本题提供的选项'; end if;
   if ok then hits:=hits+1; end if;
   results:=results||jsonb_build_array(jsonb_build_object('index',idx,'correct',ok,'word',w,'response',answer));
  end loop;
  if sess.assessment_version=2 then
   ok:=hits*100>=n*90;
   if ok then
    insert into public.rw_class_passes(goal,student,mode,word_index,source,actor)
     select gid,sid,mode,i,'test',u from unnest(sess.selected_indices)i
     on conflict on constraint rw_class_passes_pkey do update set source='test',actor=excluded.actor,passed_at=excluded.passed_at;
   end if;
   result:=jsonb_build_object('passed',ok,'correct',hits,'total',n,'results',results,'next_offset',n,'complete',true,'policy','sampling90','scope_total',cardinality(sess.selected_indices),'required_correct',ceil(n*0.9)::int,'accuracy',round(hits*100.0/n,1));
   update public.rw_class_sessions set next_offset=n,final_result=result where id=sess.id;
  else
  if hits=n then
   batch:=sess.indices[off+1:off+n];
   insert into public.rw_class_passes(goal,student,mode,word_index,source,actor) select gid,sid,mode,i,'test',u from unnest(batch)i on conflict on constraint rw_class_passes_pkey do update set source='test',actor=excluded.actor,passed_at=excluded.passed_at;
   update public.rw_class_sessions set next_offset=off+n where id=sess.id;
  end if;
  result:=jsonb_build_object('passed',hits=n,'correct',hits,'total',n,'results',results,'next_offset',case when hits=n then off+n else off end,'complete',hits=n and off+n=cardinality(sess.indices));
  end if;
  insert into public.rw_class_events(id,actor,student,goal,mode,kind,session,payload,result) values(event_id,u,sid,gid,mode,'test',sess.id,p,result);
  return result;
 end if;
 raise exception '不支持的课堂操作';
end $function$;
CREATE OR REPLACE FUNCTION rw_private.teacher_weekly()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare today date:=(now() at time zone 'Asia/Shanghai')::date;
wk date; result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.rw_members where user_id=auth.uid() and role='teacher') then
  raise exception '仅教师可查看学生周任务进度' using errcode='42501';
 end if;
 wk:=today-(extract(isodow from today)::int-1);
 with items as materialized (
  select i.id,i.due_date,i.start_index,i.end_index,t.cohort,t.kind,g.title,t.goal,
   i.end_index-i.start_index+1 total
  from public.rw_weekly_items i join public.rw_weekly_targets t on t.id=i.target
  join public.rw_class_goals g on g.id=t.goal where t.week_start=wk
 ), checks as (
  select c.student,c.item,count(*) done from public.rw_weekly_checks c join items i on i.id=c.item
  where c.word_index between i.start_index and i.end_index group by c.student,c.item
 ), goal_entries as materialized (
  select g.id,x.idx,(x.word->>'en') ~ '\s' phrase
  from public.rw_class_goals g cross join lateral jsonb_array_elements(g.words) with ordinality x(word,idx)
  where g.id in (select goal from items)
 ), day_entries as (
  select distinct i.cohort,i.due_date,i.goal,x.idx,x.phrase
  from items i join goal_entries x on x.id=i.goal and x.idx between i.start_index and i.end_index
 ), days as (
  select cohort,due_date,case when greatest(count(*) filter(where phrase),count(*) filter(where not phrase))>=4 then 3 else 1 end rounds
  from day_entries where not exists(select 1 from rw_private.withdrawn_oral_weeks w where due_date between w.week_start and w.week_start+6) group by cohort,due_date
 ), task_rows as (
  select m.user_id,jsonb_agg(jsonb_build_object('id',i.id,'date',i.due_date,
   'start',i.start_index,'end',i.end_index,'title',i.title,'kind',i.kind,
   'original_total',i.total)||rw_private.screen_item(i.id,m.user_id) order by i.due_date,i.kind,i.id) rows
  from public.rw_members m join items i on i.cohort=m.cohort
  left join checks c on c.item=i.id and c.student=m.user_id
  where m.role='student' and not m.is_test group by m.user_id
 ), oral_rows as (
  select m.user_id,jsonb_agg(jsonb_build_object('date',d.due_date,
   'total',coalesce(nullif(jsonb_array_length(o.questions),0),d.rounds),
   'done',least(greatest(coalesce(o.round,0),0),coalesce(nullif(jsonb_array_length(o.questions),0),d.rounds))) order by d.due_date) rows
  from public.rw_members m join days d on d.cohort=m.cohort
  left join public.rw_daily_oral o on o.student=m.user_id and o.day=d.due_date
  where m.role='student' and not m.is_test group by m.user_id
 ) select jsonb_build_object('today',today,'week',wk,'end',wk+6,'students',coalesce(jsonb_agg(
   jsonb_build_object('id',m.user_id,'name',m.display_name,'cohort',coalesce(m.cohort,'待分班'),
    'items',coalesce(t.rows,'[]'::jsonb),'oral',coalesce(o.rows,'[]'::jsonb)) order by m.cohort,m.display_name),'[]'::jsonb))
 into result from public.rw_members m left join task_rows t on t.user_id=m.user_id
 left join oral_rows o on o.user_id=m.user_id where m.role='student' and not m.is_test;
 return result;
end $function$;
create function public.rw_test_roster() returns jsonb language plpgsql security definer set search_path='' as $$begin
 if not exists(select 1 from public.rw_members where user_id=auth.uid() and role='teacher') then raise exception '仅教师可查看测试学生';end if;
 return jsonb_build_object('groups',(select coalesce(jsonb_agg(jsonb_build_object('cohort',r.cohort,'real_count',r.n,'students',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'slot',m.test_slot) order by m.test_slot),'[]') from public.rw_members m where m.is_test and m.test_active and m.cohort=r.cohort)) order by r.cohort),'[]') from (select cohort,count(*) n from public.rw_members where role='student' and not is_test and cohort is not null group by cohort) r));
end $$;
revoke all on function public.rw_test_roster() from public,anon;
grant execute on function public.rw_test_roster() to authenticated;
create function public.rw_test_configure(p_action text,p_id uuid default null,p_cohort text default null,p_slot int default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare n int;begin
 if p_action='lookup' then return jsonb_build_object('id',(select id from auth.users where raw_app_meta_data->>'rw_preview'='true' and raw_app_meta_data->>'rw_preview_cohort'=p_cohort and raw_app_meta_data->>'rw_preview_slot'=p_slot::text limit 1));end if;
 if p_action='plan' then return jsonb_build_object('groups',(select coalesce(jsonb_agg(jsonb_build_object('cohort',r.cohort,'count',r.n,'students',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'slot',m.test_slot)),'[]') from public.rw_members m where m.is_test and m.test_slot is not null and m.cohort=r.cohort))),'[]') from(select cohort,count(*) n from public.rw_members where role='student' and not is_test and cohort is not null group by cohort)r));end if;
 if p_action='set' then
 select count(*) into n from public.rw_members where role='student' and not is_test and cohort=p_cohort;
 if p_slot is null or p_slot<>1 or n<1 or not exists(select 1 from auth.users where id=p_id and raw_app_meta_data->>'rw_preview'='true' and email like 'rw_preview_%@students.recitewords.invalid') then raise exception 'Invalid test identity';end if;
 update public.rw_members set cohort=p_cohort,is_test=true,test_active=true,test_slot=p_slot,password_changed=true,display_name='测试学生'||lpad(p_slot::text,2,'0') where user_id=p_id and role='student';
 if not found then raise exception 'Test member missing';end if;
 elsif p_action='finish' then
 update public.rw_members m set test_active=(m.test_slot=1 and 1<=(select count(*) from public.rw_members r where r.role='student' and not r.is_test and r.cohort=m.cohort)) where m.is_test;
 else raise exception 'Unsupported action';end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.rw_test_configure(text,uuid,text,int) from public,anon,authenticated;
grant execute on function public.rw_test_configure(text,uuid,text,int) to service_role;
notify pgrst,'reload schema';
commit;
