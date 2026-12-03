import {taskHistory} from './teacher-task-history.mjs';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
export function studentWeek(s,today){
 const tasks=[...s.items.map(i=>({...i,label:i.kind==='form'?i.title:({vocabulary:'学习',review:'复习',transform:'词形转换',test:'单词测试'})[i.kind]+' · '+i.title,unit:'条'})),...s.oral.map(i=>({...i,label:'每日口头抽查',unit:'轮'}))];
 const fraction=i=>i.total>0?Math.min(1,Math.max(0,i.done/i.total)):i.skipped?1:0;
 const completed=tasks.filter(i=>(i.total>0||i.skipped)&&i.done>=i.total).length;
 const percent=tasks.length?Math.floor(tasks.reduce((sum,i)=>sum+fraction(i),0)*100/tasks.length):null;
 return {...s,tasks,completed,percent,overdue:tasks.filter(i=>i.date<today&&fraction(i)<1).length};
}
export async function teacherWeekly(api,host,{cohort='',onStudent}={}){
 const panel=el('section',null,'tw-panel');host.append(panel);
 let data,pinned,loading=false,reload=false;
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b};
 async function load(force=false){
  if(loading){reload ||= force;return}loading=true;
  if(force)api.invalidate?.();
  panel.replaceChildren(el('h2','本周打卡总览'),el('p','正在读取本周进度…'));
  try{[data,pinned]=await Promise.all([api('/rest/v1/rpc/rw_teacher_weekly','POST',{}),api('/rest/v1/rpc/rw_teacher_pinned','POST',{})]);if(panel.isConnected)draw()}
  catch(e){if(panel.isConnected)panel.replaceChildren(el('h2','本周打卡总览'),el('p','进度暂时无法读取：'+e.message),button('重试',()=>load(true)))}
  finally{loading=false;if(reload&&panel.isConnected){reload=false;void load(true)}}
 }
 function detail(s){taskHistory(api,s,data)}
 const pinLabel=t=>t.title?.startsWith('作文话题 1')?'作文中译英':t.kind==='screening'&&/完[型形]/.test(t.title)?'完形筛词':({screening:'筛词',weekly:'周任务',library:'词书学习',classroom:'课堂过关',note:'文字任务'})[t.kind]||'置顶任务';
 const pinStatus=t=>t.complete?'✓ 已完成':t.total>0?(t.done?Math.floor(t.done*100/t.total)+'%':'未开始'):t.kind==='note'?'仅提醒':'待核验';
 function pinDetail(s,tasks){
  const d=el('dialog',null,'tw-dialog'),head=el('div',null,'tw-head');head.append(el('h2',s.name+' · 重要任务 '+tasks.length+' 项'),button('关闭',()=>d.close()));d.append(head);
  for(const t of tasks){const item=el('div',null,'tw-detail-row');item.append(el('strong',t.title),el('b',pinStatus(t),t.complete?'to-complete':''));if(t.library_title)item.append(el('small',t.library_title));
   if(t.total>0)item.append(el('small',`${t.done}/${t.total} ${t.kind==='screening'?'词已筛选':'项已完成'}`));
   if(t.instructions)item.append(el('small',t.instructions));
   if(t.kind==='screening')item.append(el('small','筛完表示已判断认识或不认识，不等于测试过关。'));
   if(t.total===null||t.total===undefined)item.append(el('small',t.kind==='note'?'文字提醒未设置完成记录，不自动标记完成。':'此入口未绑定可核验的完成范围，不自动标记完成。'));
   if(t.kind==='screening')item.append(button('查看已筛与待学词',async e=>{
    const b=e.currentTarget;b.disabled=true;try{
     const rows=await api('/rest/v1/rpc/rw_task_history','POST',{p_student:s.id,p_key:t.id});
     const missed=rows.filter(r=>r.status==='不认识');
     const box=el('details'),summary=el('summary',`已筛 ${rows.length} · 熟悉 ${rows.length-missed.length} · 待学 ${missed.length}`);box.open=true;box.append(summary,el('p',missed.map(r=>r.word).join(' · ')||'暂无待学词'));b.replaceWith(box)
    }catch(error){b.textContent='重试读取';b.disabled=false}
   }));
   d.append(item);
  }
  d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();
 }
 function pinCell(s){
  const tasks=pinned?.students?.find(x=>x.id===s.id)?.tasks||[];
  if(!tasks.length)return el('span','未布置','to-pin-empty');
  const b=button('',()=>pinDetail(s,tasks));b.className='to-pin';b.setAttribute('aria-label',s.name+' 重要任务详情');
  if(tasks.length<=2){for(const t of tasks)b.append(el('span',pinLabel(t)+' '+pinStatus(t),t.complete?'to-complete':''));}
  else{const done=tasks.filter(t=>t.complete).length;b.append(el('span',done===tasks.length?'✓ 全部完成':`${done}/${tasks.length} 项完成`,done===tasks.length?'to-complete':''),el('small',done===tasks.length?`共 ${tasks.length} 项 ›`:`剩余 ${tasks.length-done} 项 ›`));}
  return b;
 }
 function overview(container,selected=null){
  const students=data.students.filter(s=>selected===null||s.cohort===selected).map(s=>studentWeek(s,data.today));
  const metrics=el('div',null,'to-metrics');
  for(const [n,label] of [[students.length,'学生人数'],[students.filter(s=>s.percent===100).length,'全部完成'],[students.filter(s=>s.overdue>0).length,'有逾期']]){const box=el('div');box.append(el('b',n),el('small',label));metrics.append(box)}
  container.append(metrics);
  const grid=el('div',null,'to-groups'),order=['七年级青云班','七年级强化班','八年级青云班','八年级强化班','九年级强化班'];
  const groups=[...new Set(students.map(s=>s.cohort))].sort((a,b)=>(order.indexOf(a)<0?99:order.indexOf(a))-(order.indexOf(b)<0?99:order.indexOf(b))||a.localeCompare(b,'zh-CN'));
  for(const group of groups){const members=students.filter(s=>s.cohort===group).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')),card=el('section',null,'to-group'),title=el('h3',group);title.append(el('small',members.length+'人'));card.append(title);const labels=el('div',null,'to-columns');labels.append(el('span','学生'),el('span','重要任务'),el('span','本周任务'));card.append(labels);
   for(const s of members){const row=el('div',null,'to-student'),name=button(s.name,()=>detail(s));name.className='to-name';name.setAttribute('aria-label',s.name+' 周任务详情');const right=el('span',null,'to-result');right.append(el('b',s.percent===null?'未布置':s.percent===100?'✓ 100%':s.percent+'%',s.percent===100?'to-complete':''),el('small',s.percent===null?'—':`${s.completed}/${s.tasks.length} 项`));if(s.overdue)right.append(el('em','逾期'+s.overdue));const bar=el('progress');bar.max=100;bar.value=s.percent??0;bar.setAttribute('aria-label',s.name+'完成比例');right.append(bar);row.append(name,pinCell(s),right);card.append(row)}grid.append(card)
  }
  container.append(grid,el('p','重要任务仅统计当前置顶任务 · 点击中间状态看明细 · 周任务独立统计','to-note'));
 }
 function screenshot(){
  const picker=el('dialog',null,'tw-dialog'),head=el('div',null,'tw-head');head.append(el('h2','选择截图班级'),button('关闭',()=>picker.close()));picker.append(head);
  const choices=el('div',null,'to-class-picker');for(const group of [...new Set(data.students.map(s=>s.cohort))])choices.append(button(group+' · '+data.students.filter(s=>s.cohort===group).length+' 人',()=>{picker.close();classShot(group)}));
  picker.append(choices);if(!choices.children.length)picker.append(el('p','暂无班级学生'));picker.addEventListener('close',()=>picker.remove());document.body.append(picker);picker.showModal();
 }
 function classShot(group){
  const d=el('dialog',null,'to-shot to-class-shot'),bar=el('div',null,'to-shot-tools'),sheet=el('div',null,'to-sheet');bar.append(button('更换班级',()=>{d.close();screenshot()}),button('关闭截图',()=>d.close()));d.append(bar,sheet);
  const h=el('div',null,'tw-head');h.append(el('h2',group+' · 本周打卡'),el('small',data.week+' — '+data.end));sheet.append(h);overview(sheet,group);
  function fit(){sheet.style.transform='';sheet.style.width='';const width=Math.min(720,innerWidth-24);sheet.style.width=width+'px';const scale=Math.min(1,(innerHeight-70)/sheet.scrollHeight);sheet.style.transform=`scale(${scale})`;sheet.style.marginLeft=((innerWidth-24-width*scale)/2)+'px'}
  d.addEventListener('close',()=>{window.removeEventListener('resize',fit);d.remove()});document.body.append(d);d.showModal();window.addEventListener('resize',fit);requestAnimationFrame(fit);
 }
 function draw(){
  panel.replaceChildren();const head=el('div',null,'tw-head'),actions=el('div');actions.append(button('截图视图',screenshot),button('刷新进度',()=>load(true)));head.append(el('h2','本周打卡总览'),actions);panel.append(head,el('small',`${data.week} ～ ${data.end} · 北京时间`));overview(panel);
 }

 host.addEventListener("weekly-refresh",()=>load(true));
 await load();
}
