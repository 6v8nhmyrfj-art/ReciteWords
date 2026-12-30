import {studentPortal} from './test-students.mjs?v=media-volume-1213';
import {shortBookTitle,bookDescription,shortInstructions} from './book-label.mjs?v=exam-pack-1213';
import {pinnedTeacher} from './pinned-tasks.mjs?v=month50';
import {teacherWeekly} from './teacher-weekly.mjs?v=scopes3';
import {classProgress} from './class-progress.mjs?v=class-modes-20261129';
import {teacherLibrary} from './teacher-library.mjs?v=pick1223';

import {teacherClasses} from './teacher-classes.mjs?v=gradegrid1';
import {taskHistory} from './teacher-task-history.mjs?v=duplex-1218';
export async function teacher(api,logout,enroll,accountId,liveApi=api){
 const css=document.createElement('link');css.rel='stylesheet';css.href='./teacher.css?v=crm-1220';document.head.append(css);
 const body=document.body,main=document.createElement('main');main.id='teacher-main';body.replaceChildren(main);
 const nav=document.createElement('nav'),v=document.createElement('div'),notice=document.createElement('p');notice.id='msg';notice.setAttribute('role','status');main.append(nav,notice,v);
 const tabs=['教学概览','班级与学生','我的词库','任务管理'];
 const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const btn=(label,action,cls)=>{const b=E('button',label,cls);b.onclick=async()=>{b.disabled=true;try{await action()}catch(e){notice.textContent=e.message}finally{b.disabled=false}};return b};
 const libraryState={};
 const get=(name)=>api('/rest/v1/'+name);let data,libs,tasks,groups,overviewLife;
 async function sync(){[data,libs,tasks]=await Promise.all([api('/rest/v1/rpc/rw_dashboard','POST',{}),api('/rest/v1/rpc/rw_library_catalog','POST',{}),api('/rest/v1/rpc/rw_task_catalog','POST',{})]);groups=[...new Set(['七年级青云班','七年级强化班','八年级青云班','八年级强化班','九年级强化班','MySelf',...data.members.map(m=>m.cohort||'待分班')])]}
 const members=g=>data.members.filter(m=>(m.cohort||'待分班')===g);
 const checked=ms=>ms.filter(m=>data.checked.includes(m.user_id)).length;
 const acc=a=>{let n=a.reduce((s,r)=>s+Number(r.n),0);return n?Math.round(100*a.reduce((s,r)=>s+Number(r.hits),0)/n)+'%':'暂无作答'};
 const rows=(a,id)=>a.filter(r=>(r.student||r.user_id)===id);
 function page(i,title){overviewLife?.abort();overviewLife=null;nav.replaceChildren(...tabs.map((t,k)=>{const b=btn('',()=>{
   const toggle=k===0&&v.querySelector('.to-title');
   if(toggle){toggle.click();window.scrollTo(0,0)}else open(k)
  },k===i?'on':'');if(k===i)b.setAttribute('aria-current','page');const icon=E('span',['⌂','♧','▤','☷'][k]);icon.setAttribute('aria-hidden','true');b.append(icon,E('span',t));return b}));v.replaceChildren();notice.textContent='';if(title)v.append(E('h2',title));window.scrollTo(0,0)}
 function stats(items){const box=E('div',null,'stats');for(const [k,x] of items){const s=E('section');s.append(E('small',k),E('b',String(x)));box.append(s)}return box}
 async function resetPassword(m){
 await api('/rest/v1/rpc/rw_reset_student_password','POST',{p_student:m.user_id,p_password:'12345678'});
 notice.textContent=m.display_name+' 的密码已重置为 12345678，下次登录须修改密码。';
 }
 function move(m){const f=form(1,'调整班级 · '+m.display_name),g=field(f,'班级','select',groups.filter(x=>x!=='待分班').map(x=>[x,x]));if(m.cohort)g.value=m.cohort;submit(f,async()=>{await api('/rest/v1/rpc/rw_move_student','POST',{p_student:m.user_id,p_cohort:g.value});await sync();roster(g.value)})}
 function history(m){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()),d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));const week=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);
  taskHistory(api,{id:m.user_id,name:m.display_name,cohort:m.cohort||'待分班'},{today,week,end:d.toISOString().slice(0,10)});
 }
 function legacy(m){
  page(1,m.display_name);classProgress(api,v,m.user_id);
  const a=rows(data.answers,m.user_id),l=rows(data.learned,m.user_id);v.append(btn('‹ '+(m.cohort||'待分班'),()=>roster(m.cohort||'待分班')),stats([['累计已学',l.length],['本周正确率',acc(a)],['今日打卡',checked([m])?'已完成':'待完成']]),E('h3','逐词作答'));if(!a.length)v.append(E('p','本周尚无任务测验记录'));for(const r of a)v.append(E('p',r.word+'　答对 '+r.hits+' / '+r.n));v.append(btn('调整班级',()=>move(m)),btn('重置密码为 12345678',()=>resetPassword(m)),E('h3','已学单词'),E('p',l.map(r=>r.word).join(' · ')||'尚无记录'));
 }
 function roster(g){page(1,'');showClasses(g)}
 function showClasses(g=null){teacherClasses({api,liveApi,container:v,groups,members,initial:g,onSync:async()=>{api.invalidate?.();await sync()},onMove:move,onReset:resetPassword,onLegacy:legacy,onHistory:history,notice})}

 function form(i,title){page(i,title);const f=E('form');v.append(f);return f}
 function field(f,label,tag,opts){const l=E('label',label),n=E(tag);if(opts)for(const [value,name] of opts){const o=E('option',name);o.value=value;n.append(o)}l.append(n);f.append(l);return n}
 function submit(f,action){const b=E('button','保存');b.className='accent';f.append(b);f.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{await action()}catch(e){notice.textContent=e.message}finally{b.disabled=false}}}
 function publish(id){if(!libs.length){open(2);notice.textContent='先保存一个词库，再发布任务。';return}const f=form(3,'布置任务'),t=field(f,'任务名称','input'),g=field(f,'布置给','select',[['','全部班级'],...groups.filter(x=>x!=='待分班').map(x=>[x,x])]),l=field(f,'词库','select',libs.map(l=>[l.id,shortBookTitle(l)]));if(id)l.value=id;t.required=true;submit(f,async()=>{await api('/rest/v1/rw_tasks','POST',{title:t.value.trim(),cohort:g.value||null,category:libs.find(x=>x.id===l.value).category||'reading',words:(await api.loadBook('library',libs.find(x=>x.id===l.value))).words});await sync();open(3);notice.textContent='已发布'})}
 function overview(){
  const heading=E('h1',null,'to-brand'),brand=E('img'),tools=E('div',null,'to-actions'),weeklyHost=E('div');
  brand.src='./assets/brand/logo-s-blue.svg';brand.alt='';brand.width=36;brand.height=29;
  tools.id='overview-tools';tools.hidden=true;
  const toggle=E('button','教学概览','to-title');
  toggle.type='button';toggle.setAttribute('aria-controls',tools.id);toggle.setAttribute('aria-expanded','false');
  toggle.onclick=()=>{tools.hidden=!tools.hidden;toggle.setAttribute('aria-expanded',String(!tools.hidden))};
  heading.append(brand,toggle);
  tools.append(
   btn('专项语法出题器',()=>{
    const d=document.createElement('dialog');
    d.style.cssText='margin:0;border:0;padding:0;width:100vw;height:100dvh;max-width:none;max-height:none';
    d.innerHTML='<iframe title="专项语法出题器" style="border:0;width:100%;height:100%;display:block"></iframe>';
    d.firstChild.src=new URL('./grammar-page.html?v=grammar5',import.meta.url);
    d.onclose=()=>d.remove();document.body.append(d);d.showModal()
   }),
   btn('生词口答',async()=>{const {teacherRecall}=await import('./teacher-recall.mjs?v=meaning-1219-v2');await teacherRecall(api,data.members,groups)},'to-recall'),
   btn('课堂默写',async()=>{const {dictation}=await import('./teacher-dictation.mjs?v=dict-1216');await dictation(api)}),
   btn('课堂过关',async()=>{const {classroom}=await import('./classroom.mjs?v=exam-pack-1213');await classroom(api)}),
   btn('词形考查',async()=>{const {teacherForms}=await import('./word-form-cards.mjs?v=screen-audio-1213');await teacherForms(api,groups,()=>weeklyHost.dispatchEvent(new Event('weekly-refresh')))}),
   btn('发音过关',async()=>{const {speechTrial}=await import('./speech-trial.mjs?v=media-volume-1213');await speechTrial(api)}),
   btn('记录表打印',async()=>{
    const {recordPrint}=await import('./record-print.mjs?v=register-1220');
    if(tools.isConnected)await recordPrint(liveApi,overviewLife.signal);
   },'to-print'),
   btn('学生端',()=>studentPortal(api),'to-portal'),
   btn('＋ 布置任务',()=>publish(),'to-task'),
   btn('每周任务',async()=>{const {weeklyTeacher}=await import('./weekly.mjs?v=scopes3');await weeklyTeacher(api)},'to-task'),
   btn('置顶任务',()=>pinnedTeacher(api),'to-task'),
   btn('单词测试',async()=>{const {publishWordTest}=await import('./weekly.mjs?v=scopes3');await publishWordTest(api)},'to-task')
  );
  v.append(heading,tools,weeklyHost);
  overviewLife=new AbortController();
  void teacherWeekly(api,weeklyHost,{signal:overviewLife.signal,onCheckin:ids=>{data.checked=ids}});
  const weak=new Map();for(const a of data.answers){const r=weak.get(a.word)||{n:0,hits:0};r.n+=Number(a.n);r.hits+=Number(a.hits);weak.set(a.word,r)}if(weak.size){const details=E('details'),summary=E('summary','本周易错词');details.append(summary);for(const [word,r] of [...weak].filter(([,r])=>r.hits<r.n).sort((a,b)=>a[1].hits/a[1].n-b[1].hits/b[1].n).slice(0,10))details.append(E('p',word+'　答对 '+r.hits+' / '+r.n));v.append(details)}v.append(btn('刷新数据',async()=>{api.invalidate?.();await sync();open(0)}),btn('退出登录',logout));
 }
 function open(i){
  page(i,'');
  if(!i){overview();return}
 if(i===1){showClasses();return}
 if(i===2){
  teacherLibrary({api,members,items:libs,host:v,accountId,state:libraryState,groups:groups.filter(g=>members(g).length&&g!=='待分班'),
   onSaved:async()=>{await sync();return libs}});
  return
 }
 const life=overviewLife=new AbortController();
 const tools={
  test:async()=>{const {publishWordTest}=await import('./weekly.mjs?v=scopes3');await publishWordTest(api)},
  forms:async()=>{const {teacherForms}=await import('./word-form-cards.mjs?v=screen-audio-1213');await teacherForms(api,groups,()=>{if(!life.signal.aborted)open(3)})},
  classroom:async()=>{const {classroom}=await import('./classroom.mjs?v=exam-pack-1213');await classroom(api)},
  weekly:async()=>{const {weeklyTeacher}=await import('./weekly.mjs?v=scopes3');await weeklyTeacher(api)},
  speech:async()=>{const {speechTrial}=await import('./speech-trial.mjs?v=media-volume-1213');await speechTrial(api)},
  pin:()=>pinnedTeacher(api),oldPublish:()=>publish()
 };
 v.textContent='正在加载任务管理…';
 import('./teacher-desk.mjs?v=sunday-1220').then(({taskDesk})=>{
  if(!life.signal.aborted)return taskDesk({host:v,api,libs,groups,oldTasks:tasks,tools,signal:life.signal})
 }).catch(e=>{
  if(life.signal.aborted)return;
  notice.textContent=e.message;
  v.replaceChildren(btn('重新加载任务管理',()=>open(3)),btn('置顶任务',tools.pin),btn('每周任务',tools.weekly),btn('单词测试',tools.test),btn('布置任务',tools.oldPublish))
 })
 }
 try{await sync();open(0)}catch(e){notice.textContent=e.message;v.append(btn('重新加载',()=>location.reload()),btn('退出登录',logout))}
}

