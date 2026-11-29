begin;
alter table public.rw_weekly_targets drop constraint rw_weekly_targets_kind_check;
alter table public.rw_weekly_targets add constraint rw_weekly_targets_kind_check check(kind in ('vocabulary','review','transform','test'));
alter table public.rw_class_sessions drop constraint rw_class_sampling_scope;
alter table public.rw_class_sessions add constraint rw_class_sampling_scope check(assessment_version=1 or (selected_indices is not null and cardinality(selected_indices)>0 and indices <@ selected_indices));
CREATE OR REPLACE FUNCTION rw_private.screen_item(p_item uuid, p_student uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i public.rw_weekly_items;t public.rw_weekly_targets;l uuid;words jsonb;result jsonb;
begin
select * into i from public.rw_weekly_items where id=p_item;
select * into t from public.rw_weekly_targets where id=i.target;
select g.library into l from public.rw_class_goals g where g.id=t.goal;
if t.kind not in ('vocabulary','review') or not exists(select 1 from public.rw_book_screening where student=p_student and library=l and familiar and decided) then
 return jsonb_build_object('total',i.end_index-i.start_index+1,'done',(select count(*) from public.rw_weekly_checks c where c.item=i.id and c.student=p_student and c.word_index between i.start_index and i.end_index),'skipped',0,'screening_signature',null);
end if;
select g.words into words from public.rw_class_goals g where g.id=t.goal;
select jsonb_build_object('total',count(*) filter(where not coalesce(r.familiar and r.decided,false)),
'done',count(*) filter(where not coalesce(r.familiar and r.decided,false) and c.item is not null),
'skipped',count(*) filter(where r.familiar and r.decided),
'screening_signature',md5(coalesce(string_agg(x.idx::text,',' order by x.idx) filter(where not coalesce(r.familiar and r.decided,false)),''))) into result
from jsonb_array_elements(words) with ordinality x(w,idx)
left join public.rw_book_screening r on r.student=p_student and r.library=l and r.signature=rw_private.screen_signature(x.w)
left join public.rw_weekly_checks c on c.student=p_student and c.item=p_item and c.word_index=x.idx
where x.idx between i.start_index and i.end_index;
return result;
end $function$;

CREATE OR REPLACE FUNCTION public.rw_pronunciation_open(p_item uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m public.rw_members;i public.rw_weekly_items;t public.rw_weekly_targets;g public.rw_class_goals;s public.rw_pronunciation_sessions;idx jsonb;
begin
select * into m from public.rw_members where user_id=auth.uid();
if m.role is distinct from 'student' or not m.password_changed then raise exception '请用已改密学生账号';end if;
select * into i from public.rw_weekly_items where id=p_item;
select * into t from public.rw_weekly_targets where id=i.target;
if i.id is null or t.cohort is distinct from m.cohort then raise exception '无法访问任务';end if;
if t.kind<>'vocabulary' or not t.pronunciation_required then return jsonb_build_object('required',false);end if;
if t.kind<>'vocabulary' and i.due_date>(now() at time zone 'Asia/Shanghai')::date then raise exception '任务尚未开始';end if;
select * into g from public.rw_class_goals where id=t.goal;
select coalesce(jsonb_agg(n order by n),'[]'::jsonb) into idx from generate_series(i.start_index,i.end_index)n where not rw_private.screen_familiar(m.user_id,g.library,g.words->(n-1));
if jsonb_array_length(idx)=0 then return jsonb_build_object('required',false);end if;
insert into public.rw_pronunciation_sessions(student,item,revision,words,state)
values(m.user_id,i.id,g.revision,g.words,jsonb_build_object('version',1,'indices',idx,'passed','[]'::jsonb,'queue',idx,'missed','[]'::jsonb,'cursor',0,'round',1,'phase','test')) on conflict do nothing;
select * into s from public.rw_pronunciation_sessions where student=m.user_id and item=i.id and revision=g.revision;
if s.state->'indices' is distinct from idx then
 update public.rw_pronunciation_sessions set version=version+1,state=jsonb_build_object('version',1,'indices',idx,
 'passed',(select coalesce(jsonb_agg(v),'[]'::jsonb) from jsonb_array_elements(s.state->'passed') v where idx @> jsonb_build_array(v)),
 'queue',(select coalesce(jsonb_agg(v),'[]'::jsonb) from jsonb_array_elements(idx) v where not (s.state->'passed' @> jsonb_build_array(v))),
 'missed','[]'::jsonb,'cursor',0,'round',1,'phase',case when s.state->'passed' @> idx then 'complete' else 'test' end)
 where id=s.id returning * into s;
end if;
return to_jsonb(s)||jsonb_build_object('required',true);
end $function$;

CREATE OR REPLACE FUNCTION rw_private.weekly(p_action text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_variable
declare u uuid:=auth.uid();m public.rw_members;g public.rw_class_goals;t public.rw_weekly_targets;it public.rw_weekly_items;s public.rw_class_sessions;today date:=(now() at time zone 'Asia/Shanghai')::date;scope_indices int[];sample_count int;exam_day date;lib public.rw_libraries;wk date;cohort_name text;a int;b int;d int;lo int;hi int;n int;id uuid;idx int;indices int[];questions jsonb:='[]';w jsonb;opts jsonb;data jsonb;
begin
 select * into m from public.rw_members where user_id=u;
 if u is null or m.user_id is null or m.role not in ('teacher','student') or (m.role='student' and (not m.password_changed and not rw_private.in_student_view())) then raise exception '请先登录并完成首次改密';end if;
 if p_action='publish_test' then
  if m.role<>'teacher' then raise exception '只有教师可发布测试';end if;
  id:=(p->>'id')::uuid;exam_day:=(p->>'date')::date;a:=(p->>'start')::int;b:=(p->>'end')::int;cohort_name:=p->>'cohort';
  if id is null or exam_day is null or exam_day<today or not exists(select 1 from public.rw_members where role='student' and not is_test and cohort=cohort_name) then raise exception '请选择有效班级和今天或以后的日期';end if;
  select * into lib from public.rw_libraries where rw_libraries.id=(p->>'library')::uuid;
  if lib.id is null then raise exception '请选择词书';end if;
  perform pg_advisory_xact_lock(hashtextextended(cohort_name||lib.id::text,42));
  select * into g from public.rw_class_goals where cohort=cohort_name and library=lib.id;
  if g.id is null then insert into public.rw_class_goals(cohort,library,title,words,start_index,end_index,created_by) values(cohort_name,lib.id,lib.title,lib.words,1,jsonb_array_length(lib.words),u) returning * into g;end if;
  if a is null or b is null or a<1 or b<a or b>jsonb_array_length(g.words) then raise exception '测试范围超出词书';end if;
  perform pg_advisory_xact_lock(hashtextextended(id::text,55));
  select * into t from public.rw_weekly_targets where rw_weekly_targets.id=id;
  if found then
   if t.created_by<>u or t.kind<>'test' or t.goal<>g.id or t.start_index<>a or t.end_index<>b or not exists(select 1 from public.rw_weekly_items where target=id and due_date=exam_day) then raise exception '发布编号冲突';end if;
   return jsonb_build_object('id',id);
  end if;
  insert into public.rw_weekly_targets(id,cohort,week_start,goal,kind,mode,start_index,end_index,created_by,pronunciation_required) values(id,cohort_name,date_trunc('week',exam_day)::date,g.id,'test','reading',a,b,u,false);
  insert into public.rw_weekly_items(target,due_date,start_index,end_index) values(id,exam_day,a,b);
  return jsonb_build_object('id',id);
 end if;
 if p_action='publish' then
  if m.role<>'teacher' then raise exception '只有教师可以发布周任务';end if;
  id:=(p->>'id')::uuid;wk:=(p->>'week')::date;a:=(p->>'start')::int;b:=(p->>'end')::int;
  select * into g from public.rw_class_goals where rw_class_goals.id=(p->>'goal')::uuid for share;
  if id is null or g.id is null or wk is null or extract(isodow from wk)<>1 or wk<date_trunc('week',today)::date then raise exception '请选择本周或未来的周一和有效课堂目标';end if;
  if a is null or b is null or a<g.start_index or b>g.end_index or b<a then raise exception '范围须在课堂目标之内';end if;
  if p->>'kind' is null or p->>'kind' not in ('vocabulary','review','transform') or p->>'mode' is null or p->>'mode' not in ('reading','writing') or (p->>'kind'='transform' and p->>'mode'<>'writing') then raise exception '任务类型或题型不正确';end if;
  perform pg_advisory_xact_lock(hashtextextended(id::text,55));
  select * into t from public.rw_weekly_targets where rw_weekly_targets.id=id;
  if found then
   if t.created_by<>u or t.goal<>g.id or t.week_start<>wk or t.kind<>p->>'kind' or t.mode<>p->>'mode' or t.start_index<>a or t.end_index<>b then raise exception '发布编号冲突';end if;
   return jsonb_build_object('id',id);
  end if;
  perform pg_advisory_xact_lock(hashtextextended(g.id::text||wk::text|| (p->>'kind') || (p->>'mode') ||a::text||':'||b::text,57));
  select * into t from public.rw_weekly_targets wt where wt.goal=g.id and wt.week_start=wk and wt.kind=p->>'kind' and wt.mode=p->>'mode' and wt.start_index=a and wt.end_index=b;
  if found then return jsonb_build_object('id',t.id);end if;
  insert into public.rw_weekly_targets(id,cohort,week_start,goal,kind,mode,start_index,end_index,created_by) values(id,g.cohort,wk,g.id,p->>'kind',p->>'mode',a,b,u);
  n:=b-a+1;
  for d in 0..4 loop
   lo:=a+floor(n*d/5.0)::int;hi:=a+floor(n*(d+1)/5.0)::int-1;
   if hi>=lo then insert into public.rw_weekly_items(target,due_date,start_index,end_index) values(id,wk+d,lo,hi);end if;
  end loop;
  return jsonb_build_object('id',id);
 end if;
 if p_action='list' then
  cohort_name:=case when m.role='teacher' then p->>'cohort' else m.cohort end;
  wk:=coalesce((p->>'week')::date,date_trunc('week',today)::date);
  if extract(isodow from wk)<>1 then raise exception '日期须为周一';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'target',wt.id,'date',i.due_date,'start',i.start_index,'end',i.end_index,'kind',wt.kind,'mode',wt.mode,'title',cg.title,'goal',cg.id)||rw_private.screen_item(i.id,u) order by i.due_date,wt.created_at),'[]') into data
  from public.rw_weekly_items i join public.rw_weekly_targets wt on wt.id=i.target join public.rw_class_goals cg on cg.id=wt.goal
  where wt.cohort=cohort_name and (wt.week_start=wk or (m.role='student' and wt.kind='vocabulary' and i.due_date>today) or (m.role='student' and i.due_date<today and wt.week_start<wk and (select count(*) from public.rw_weekly_checks c where c.item=i.id and c.student=u)<i.end_index-i.start_index+1));
  return jsonb_build_object('today',today,'week',wk,'cohort',cohort_name,'items',data,'oral_dates',(select coalesce(jsonb_agg(d order by d),'[]'::jsonb) from (select distinct (x->>'date')::date d from jsonb_array_elements(data) x where x->>'kind'<>'test' and (x->>'date')::date<=today and not exists(select 1 from rw_private.withdrawn_oral_weeks w where (x->>'date')::date between w.week_start and w.week_start+6)) dates),'targets',(select coalesce(jsonb_agg(jsonb_build_object('id',wt.id,'title',cg.title,'start',wt.start_index,'end',wt.end_index,'kind',wt.kind,'mode',wt.mode) order by wt.created_at),'[]') from public.rw_weekly_targets wt join public.rw_class_goals cg on cg.id=wt.goal where wt.cohort=cohort_name and wt.week_start=wk));
 end if;
 if p_action='begin' then
  if m.role<>'student' then raise exception '请用学生账号完成周任务';end if;
  id:=(p->>'id')::uuid;
  if id is null then raise exception '缺少测试编号';end if;
  perform pg_advisory_xact_lock(hashtextextended(id::text,56));
  select * into it from public.rw_weekly_items where rw_weekly_items.id=(p->>'item')::uuid;
  select * into t from public.rw_weekly_targets where rw_weekly_targets.id=it.target;
  select * into g from public.rw_class_goals where rw_class_goals.id=t.goal for share;
  if it.id is null or t.cohort is distinct from m.cohort then raise exception '无法访问这个班级任务';end if;
  if it.due_date>today and t.kind<>'vocabulary' then raise exception '任务尚未到安排日期';end if;
  if t.kind='vocabulary' and t.pronunciation_required and not exists(select 1 from public.rw_pronunciation_sessions ps where ps.student=u and ps.item=it.id and ps.revision=g.revision and ps.state->>'phase'='complete') then raise exception '请先完成本次发音过关';end if;
  if t.kind<>'test' and (it.start_index<g.start_index or it.end_index>g.end_index) then raise exception '课堂范围已调整，请老师恢复该任务范围后继续';end if;
  select * into s from public.rw_class_sessions where rw_class_sessions.id=id;
  if found then
   if s.actor<>u or s.weekly_item is distinct from it.id then raise exception '测试编号冲突';end if;
   if s.revision<>g.revision then raise exception '课堂目标已更新，请重新进入任务';end if;
   return to_jsonb(s);
  end if;
  select array_agg(i order by random()) into indices from generate_series(it.start_index,it.end_index)i where not (t.kind in ('vocabulary','review') and rw_private.screen_familiar(u,g.library,g.words->(i-1))) and not exists(select 1 from public.rw_weekly_checks c where c.item=it.id and c.student=u and c.word_index=i);
  if coalesce(cardinality(indices),0)=0 then raise exception '该任务已完成';end if;
  scope_indices:=indices;
  if t.kind='test' then
   sample_count:=case when cardinality(indices)<10 then cardinality(indices) else ceil(cardinality(indices)*0.5)::int end;indices:=indices[1:sample_count];
  end if;
  foreach idx in array indices loop
   w:=g.words->(idx-1);opts:='[]';
   if t.mode='reading' and t.kind<>'test' then
    select coalesce(jsonb_agg(jsonb_build_object('en',en,'zh',zh)),'[]') into opts from (select distinct on(x->>'zh') x->>'en' en,x->>'zh' zh from jsonb_array_elements(g.words)x where x->>'zh'<>w->>'zh' and rw_private.mastery_norm(x->>'en')<>rw_private.mastery_norm(w->>'en') and coalesce(x->>'zh','')<>'')d;
    select coalesce(jsonb_agg(x),'[]') into opts from (select x from jsonb_array_elements(opts)x order by random() limit 3)d;
    if jsonb_array_length(opts)<3 then raise exception '词书至少需要四个不同释义';end if;
    opts:=opts||jsonb_build_array(jsonb_build_object('en',w->>'en','zh',w->>'zh'));
    select jsonb_agg(x order by random()) into opts from jsonb_array_elements(opts)x;
   end if;
   questions:=questions||jsonb_build_array(jsonb_build_object('index',idx,'word',w,'options',opts));
  end loop;
  insert into public.rw_class_sessions(id,actor,student,goal,revision,mode,indices,questions,weekly_item) values(id,u,u,g.id,g.revision,t.mode,indices,questions,it.id) returning * into s;
  if t.kind='test' then update public.rw_class_sessions set assessment_version=2,selected_indices=scope_indices,response_mode='oral' where rw_class_sessions.id=s.id returning * into s;end if;
  return to_jsonb(s);
 end if;
 raise exception '不支持的周任务操作';
end $function$;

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
 if not is_teacher and (not who.password_changed and not rw_private.in_student_view()) then raise exception '请先修改初始密码'; end if;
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
  if sess.weekly_item is not null then
   if exists(select 1 from public.rw_weekly_items i join public.rw_weekly_targets t on t.id=i.target where i.id=sess.weekly_item and t.kind<>'vocabulary' and i.due_date>(now() at time zone 'Asia/Shanghai')::date) then raise exception '该任务尚未到安排日期';end if;
   if exists(select 1 from public.rw_weekly_items i join public.rw_weekly_targets t on t.id=i.target join public.rw_class_goals g on g.id=t.goal cross join unnest(sess.indices[sess.next_offset+1:cardinality(sess.indices)]) idx where i.id=sess.weekly_item and t.kind in ('vocabulary','review') and rw_private.screen_familiar(sess.student,g.library,g.words->(idx-1))) then raise exception '熟悉词已更新，请重新进入任务以跳过';end if;
  end if;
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

create or replace function rw_private.weekly_credit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.weekly_item is not null and new.next_offset>old.next_offset then
  if new.assessment_version=2 then
   if new.final_result->>'passed'='true' then insert into public.rw_weekly_checks(item,student,word_index) select new.weekly_item,new.student,i from unnest(new.selected_indices)i on conflict do nothing;end if;
  else insert into public.rw_weekly_checks(item,student,word_index) select new.weekly_item,new.student,i from unnest(new.indices[old.next_offset+1:new.next_offset])i on conflict do nothing;
  end if;
 end if;return new;
end $$;

create or replace function rw_private.pin_progress(p_id uuid,p_student uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare p public.rw_pinned_tasks;n int;done int;
begin
 select * into p from public.rw_pinned_tasks where id=p_id;
 if p.kind='screening' then
  select count(*),count(*) filter(where s.decided) into n,done from public.rw_libraries l cross join lateral jsonb_array_elements(l.words)x
  left join public.rw_book_screening s on s.student=p_student and s.library=l.id and s.signature=rw_private.screen_signature(x)
  where l.id=p.library;
 elsif p.kind='weekly' then
  select count(*),count(*) filter(where (v->>'done')::int>=(v->>'total')::int and ((v->>'total')::int>0 or (v->>'skipped')::int>0)) into n,done
  from public.rw_weekly_items i cross join lateral (select rw_private.screen_item(i.id,p_student) v) stat where i.target=p.target;
 end if;
 return jsonb_build_object('total',n,'done',done,'complete',coalesce(n>0 and done>=n,false));
end $$;
revoke all on function rw_private.pin_progress(uuid,uuid) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.rw_pinned(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid();m public.rw_members;r public.rw_pinned_tasks;p jsonb:=p_payload;d date:=(now() at time zone 'Asia/Shanghai')::date;task_id uuid;tg public.rw_weekly_targets;
begin
 select * into m from public.rw_members where user_id=u;
 if m.user_id is null or m.role not in ('teacher','student') or (m.role='student' and (not m.password_changed and not rw_private.in_student_view())) then raise exception '请先登录并完成改密';end if;
 if p_action='list' then
 return jsonb_build_object('today',d,'tasks',(select coalesce(jsonb_agg(to_jsonb(t)||case when m.role='student' then rw_private.pin_progress(t.id,u) else '{}'::jsonb end||jsonb_build_object('library_title',l.title,'word_count',jsonb_array_length(l.words)) order by t.created_at desc,t.id),'[]') from public.rw_pinned_tasks t left join public.rw_libraries l on l.id=t.library where m.role='teacher' or (t.active and t.starts_on<=d and (t.ends_on is null or t.ends_on>=d) and (t.cohort is null or t.cohort=m.cohort))));
 end if;
 if p_action='items' then
 select * into r from public.rw_pinned_tasks where rw_pinned_tasks.id=(p->>'id')::uuid;
 if r.id is null or r.kind<>'weekly' or (m.role<>'teacher' and (not r.active or r.starts_on>d or r.ends_on<d or (r.cohort is not null and r.cohort is distinct from m.cohort))) then raise exception '置顶任务已取消或不可访问，请刷新';end if;
 return jsonb_build_object('today',d,'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'date',i.due_date,'start',i.start_index,'end',i.end_index,'kind',t.kind,'title',g.title)||rw_private.screen_item(i.id,u) order by i.due_date),'[]') from public.rw_weekly_items i join public.rw_weekly_targets t on t.id=i.target join public.rw_class_goals g on g.id=t.goal where t.id=r.target));
 end if;
 if m.role<>'teacher' then raise exception '只有教师可以管理置顶任务';end if;
 if p_action='catalog' then
 return jsonb_build_object('cohorts',(select coalesce(jsonb_agg(c order by c),'[]') from (select distinct cohort c from public.rw_members where role='student' and cohort is not null) x),'libraries',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'word_count',jsonb_array_length(words)) order by title),'[]') from public.rw_libraries),'targets',(select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'cohort',t.cohort,'title',g.title,'kind',t.kind,'week',t.week_start,'start',t.start_index,'end',t.end_index) order by t.week_start desc,t.created_at desc),'[]') from public.rw_weekly_targets t join public.rw_class_goals g on g.id=t.goal));
 end if;
 task_id:=(p->>'id')::uuid;if task_id is null then raise exception '缺少任务编号';end if;
 perform pg_advisory_xact_lock(hashtextextended(task_id::text,72));
 select * into r from public.rw_pinned_tasks where rw_pinned_tasks.id=task_id for update;
 if r.id is not null and r.revision is distinct from (p->>'revision')::int then raise exception '任务已更新，请关闭后重新打开';end if;
 if p_action='toggle' then
 if r.id is null then raise exception '任务不存在';end if;
 update public.rw_pinned_tasks set active=(p->>'active')::boolean,revision=revision+1,updated_at=now() where rw_pinned_tasks.id=task_id;
 elsif p_action='save' then
 if nullif(trim(p->>'title'),'') is null or p->>'kind' is null or p->>'starts_on' is null then raise exception '请填写任务标题、类型和开始日期';end if;
 if nullif(p->>'cohort','') is not null and not exists(select 1 from public.rw_members where cohort=p->>'cohort' and role='student') then raise exception '班级不存在';end if;
 if p->>'kind'='weekly' then
 select * into tg from public.rw_weekly_targets where rw_weekly_targets.id=(p->>'target')::uuid;
 if tg.id is null or tg.cohort is distinct from nullif(p->>'cohort','') then raise exception '周任务必须发布给原班级';end if;
 end if;
 insert into public.rw_pinned_tasks as dest(id,title,instructions,cohort,kind,library,target,starts_on,ends_on,created_by)
 values(task_id,trim(p->>'title'),coalesce(p->>'instructions',''),nullif(p->>'cohort',''),p->>'kind',nullif(p->>'library','')::uuid,nullif(p->>'target','')::uuid,(p->>'starts_on')::date,nullif(p->>'ends_on','')::date,u)
 on conflict on constraint rw_pinned_tasks_pkey do update set title=excluded.title,instructions=excluded.instructions,cohort=excluded.cohort,kind=excluded.kind,library=excluded.library,target=excluded.target,starts_on=excluded.starts_on,ends_on=excluded.ends_on,revision=dest.revision+1,updated_at=now();
 else raise exception '不支持的操作';end if;
 return jsonb_build_object('ok',true);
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
  from items i join goal_entries x on x.id=i.goal and x.idx between i.start_index and i.end_index where i.kind<>'test'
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
notify pgrst,'reload schema';
commit;