-- Additive. To disable, revoke execute on public.rw_teacher_crm(text,jsonb)
-- from authenticated. Preserve all private records for re-enabling.
begin;
set local lock_timeout='5s';
create table rw_private.crm_profiles(
 owner_id uuid not null, pupil uuid not null, body jsonb not null,
 rev int not null default 1, updated_at timestamptz not null default now(),
 primary key(owner_id,pupil)
);
create table rw_private.crm_templates(
 owner_id uuid not null, grade text not null, body jsonb not null,
 created_at timestamptz not null default clock_timestamp()
);
create unique index crm_template_name on rw_private.crm_templates(owner_id,grade,(body->>'name'));
create table rw_private.crm_exams(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null,
 cohort text not null, exam_day date not null, title text not null,
 snapshot jsonb not null, marks jsonb not null, rev int not null default 1,
 created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default now(),
 unique(owner_id,cohort,exam_day,title)
);
alter table rw_private.crm_profiles enable row level security;
alter table rw_private.crm_templates enable row level security;
alter table rw_private.crm_exams enable row level security;
revoke all on rw_private.crm_profiles,rw_private.crm_templates,rw_private.crm_exams from public,anon,authenticated;

-- Null means unknown. Partial item sets constrain the range of a reported subtotal.
create function rw_private.crm_check(t jsonb, entries jsonb)
returns void language plpgsql set search_path='' as $$
declare f jsonb; r jsonb; v jsonb; scores jsonb; i int; j int; n int; pts numeric; cnt int:=0;
 lo numeric; hi numeric; minsum numeric; maxsum numeric;
begin
 if jsonb_typeof(t->'parts') is distinct from 'array' or coalesce(length(trim(t->>'name')),0) not between 1 and 32
 or jsonb_array_length(t->'parts') not between 1 and 60
 or (select count(distinct x->>'key') from jsonb_array_elements(t->'parts') x)<>jsonb_array_length(t->'parts')
 then raise exception '请检查分值模板'; end if;
 for f in select value from jsonb_array_elements(t->'parts') loop
  if not coalesce(jsonb_typeof(f->'n')='number' and (f->>'n')::integer between 1 and 60
   and jsonb_typeof(f->'key')='number' and (f->>'key')::bigint between 0 and 9007199254740991
   and f->>'group' in ('听说','阅读与完形','语法','作文') and length(trim(f->>'name')) between 1 and 32
   and jsonb_typeof(f->'pts')='number' and (f->>'pts')::numeric between .01 and 150,false)
  then raise exception '题量或分值异常';end if;
  cnt:=cnt+(f->>'n')::integer;
 end loop;
 if cnt>200 then raise exception '最多支持 200 小题';end if;
 for r in select value from jsonb_each(entries) loop
  if jsonb_typeof(r) is distinct from 'object' or coalesce(r->>'level','') not in ('','A+','A','B+','B','C+','C')
   or coalesce(length(r->>'note'),0)>500 or jsonb_typeof(r->'absent') is distinct from 'boolean'
   then raise exception '请检查等级、出勤和登记记录';end if;
  foreach v in array array[r->'classRank',r->'gradeRank'] loop
   if v is not null and v<>'null' and (jsonb_typeof(v)<>'number' or v::text !~ '^[1-9][0-9]{0,6}$') then raise exception '排名应为正整数';end if;
  end loop;
  if (r->>'absent')::boolean then
   if r - 'absent' - 'note' <> '{}' then raise exception '缺考不能登记成绩';end if;
   continue;
  end if;
  if jsonb_array_length(r->'points') is distinct from jsonb_array_length(t->'parts')
   or jsonb_array_length(r->'sections') is distinct from jsonb_array_length(t->'parts')
   then raise exception '成绩与题型数量不符';end if;
  minsum:=0;maxsum:=0;i:=0;
  for f in select value from jsonb_array_elements(t->'parts') loop
   n:=(f->>'n')::integer;pts:=(f->>'pts')::numeric; scores:=r->'points'->i;
   if jsonb_array_length(scores) is distinct from n then raise exception '小题数量不符';end if;
   lo:=0;hi:=0;
   for j in 0..n-1 loop
    v:=scores->j;
    if v='null' then hi:=hi+pts;
    elsif jsonb_typeof(v)<>'number' or v::numeric not between 0 and pts then raise exception '请检查 % 第 % 题分值',f->>'name',j+1;
    else lo:=lo+v::numeric;hi:=hi+v::numeric;end if;
   end loop;
   v:=r->'sections'->i;
   if v<>'null' then
    if jsonb_typeof(v)<>'number' or v::numeric not between lo and hi then raise exception '% 小计与小题不符',f->>'name';end if;
    lo:=v::numeric;hi:=lo;
   end if;
   minsum:=minsum+lo;maxsum:=maxsum+hi;i:=i+1;
  end loop;
  v:=r->'total';
  if v<>'null' and (jsonb_typeof(v)<>'number' or v::numeric not between minsum and maxsum) then raise exception '总分与题型得分不符';end if;
 end loop;
end $$;
revoke all on function rw_private.crm_check(jsonb,jsonb) from public,anon,authenticated;

create function public.rw_teacher_crm(p_action text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c text:=p->>'cohort'; g text; roster jsonb; ids text[]; student uuid;
 b jsonb:=p->'body'; t jsonb:=p->'template'; m jsonb:=p->'rows'; ver int; eid uuid;
 title0 text; dt date;
begin
 if not exists(select from public.rw_members where user_id=u and role='teacher') or rw_private.in_student_view()
 then raise exception '仅教师可使用学生档案' using errcode='42501';end if;
 select jsonb_agg(jsonb_build_object('uid',user_id,'name',display_name) order by display_name,user_id),array_agg(user_id::text)
 into roster, ids from public.rw_members where role='student' and not is_test and coalesce(cohort,'待分班')=c and rw_private.in_class(user_id);
 if ids is null then raise exception '该班暂无在读学生，请返回刷新';end if;
 g:=coalesce(substring(c from '[七八九]年级'),c);
 if p_action='load' then
  return jsonb_build_object('members',roster,'grade',g,
   'profiles',coalesce((select jsonb_object_agg(pupil,jsonb_build_object('rev',rev,'body',body)) from rw_private.crm_profiles where owner_id=u and pupil::text=any(ids)),'{}'),
   'templates',coalesce((select jsonb_agg(body order by created_at) from rw_private.crm_templates where owner_id=u and grade=g),'[]'),
   'exams',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'date',exam_day,'template',snapshot,'rev',rev,'updated',updated_at,
     'rows',(select jsonb_object_agg(key,value) from jsonb_each(marks) where key=any(ids))) order by exam_day,created_at)
     from rw_private.crm_exams where owner_id=u and cohort=c),'[]'));
 elsif p_action='profile' then
  student:=(p->>'uid')::uuid;
  if student is null or not student::text=any(ids) or jsonb_typeof(b) is distinct from 'object' or length(b::text)>250000
    or jsonb_typeof(b->'care') is distinct from 'string' or jsonb_typeof(b->'logs') is distinct from 'array'
    or jsonb_array_length(b->'weak') is distinct from 3 or jsonb_array_length(b->'fee') is distinct from 4
    or exists(select from jsonb_array_elements((b->'fee')||(b->'weak')) x where jsonb_typeof(x)<>'string')
    or exists(select from jsonb_array_elements(b->'logs') x where jsonb_array_length(x)<>3 or jsonb_typeof(x->0)<>'string')
  then raise exception '请检查学生与档案内容';end if;
  if (p->>'rev')::int=0 then
   insert into rw_private.crm_profiles(owner_id,pupil,body) values(u,student,b) returning rev into ver;
  else
   update rw_private.crm_profiles set body=b,rev=rev+1,updated_at=now() where owner_id=u and pupil=student and rev=(p->>'rev')::int returning rev into ver;
  end if;
 elsif p_action='template' then
  perform rw_private.crm_check(b,'{}');
  insert into rw_private.crm_templates(owner_id,grade,body) values(u,g,b);
  return jsonb_build_object('ok',true);
 elsif p_action='exam' then
  eid:=(p->>'id')::uuid; dt:=(p->>'date')::date; title0:=trim(p->>'title');
  if dt is null or coalesce(length(title0),0) not between 1 and 32 or jsonb_typeof(m) is distinct from 'object' or m='{}'
   or exists(select from jsonb_object_keys(m) k where not k=any(ids)) then raise exception '请检查日期、考试名称和学生名单';end if;
  if eid is not null then
   select snapshot into t from rw_private.crm_exams where owner_id=u and cohort=c and id=eid;
   if not found then raise exception '考试不存在';end if;
  end if;
  perform rw_private.crm_check(t,m);
  if eid is null then
   insert into rw_private.crm_exams(owner_id,cohort,title,exam_day,snapshot,marks)
   values(u,c,title0,dt,t,m) returning id,rev into eid,ver;
  else
   update rw_private.crm_exams set title=title0,exam_day=dt,marks=marks||m,rev=rev+1,updated_at=now()
    where id=eid and owner_id=u and cohort=c and rev=(p->>'rev')::int returning rev into ver;
  end if;
 else raise exception '未知操作'; end if;
 if ver is null then raise exception '记录已更新，请重新打开后核对再保存';end if;
 return jsonb_build_object('id',eid,'rev',ver);
exception when unique_violation then raise exception '已有同名考试、模板或档案，请重新核对';
end $$;
revoke all on function public.rw_teacher_crm(text,jsonb) from public,anon,authenticated;
grant execute on function public.rw_teacher_crm(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
