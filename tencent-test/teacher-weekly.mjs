import {distinctScreenings,downloadCombinedScreening} from './screening-list.mjs?v=duplex-1218';
import {screeningStats} from './screening-stats.mjs';
import {taskHistory} from './teacher-task-history.mjs?v=duplex-1218';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
export function studentWeek(s,today){
 const tasks=[...s.items.map(i=>({...i,label:i.kind==='form'?i.title:({vocabulary:'学习',review:'复习',transform:'词形转换',test:'单词测试'})[i.kind]+' · '+i.title,unit:'条'})),...s.oral.map(i=>({...i,label:'每日口头抽查',unit:'轮'}))];
 const fraction=i=>i.total>0?Math.min(1,Math.max(0,i.done/i.total)):i.skipped?1:0;
 const completed=tasks.filter(i=>(i.total>0||i.skipped)&&i.done>=i.total).length;
 const percent=!tasks.length?null:completed===tasks.length?100:Math.min(99,Math.round(completed*100/tasks.length));
 const required=tasks.filter(i=>i.pool||i.recall),finished=required.filter(i=>i.complete).length;
 if(required.length)return {...s,tasks:required,completed:finished,percent:Math.round(finished*100/required.length),overdue:required.filter(i=>i.date<today&&!i.complete).length};
 return {...s,tasks,completed,percent,overdue:tasks.filter(i=>i.date<today&&fraction(i)<1).length};
}
export async function teacherWeekly(api,host,{signal,onCheckin}={}){
 const panel=el('section',null,'tw-panel');host.append(panel);
 let data,pinned,loading=false,reload=false;
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b};
 const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
 let currentDay=day(),checked=null,refreshing=false;
 const checkinViews=new Set();
 function watch(node,render){
  const update=()=>{if(node.isConnected)render();else checkinViews.delete(update)};
  checkinViews.add(update);render();
 }
 async function refreshCheckin(){
  if(signal?.aborted||!host.isConnected){stop();return}
  if(document.hidden||refreshing)return;
  refreshing=true;
  const date=day();
  if(date!==currentDay){
   currentDay=date;checked=null;checkinViews.forEach(update=>update());
   void load(true);
  }
  try{
   const ids=await api('/rest/v1/rpc/rw_today_checkin','POST',{});
   if(!Array.isArray(ids))throw Error('无效打卡记录');
   if(!host.isConnected||signal?.aborted||date!==day())return;
   checked=new Set(ids);onCheckin?.(ids);
  }catch{checked=undefined}
  finally{refreshing=false;checkinViews.forEach(update=>update())}
 }
 function stop(){
  clearInterval(timer);document.removeEventListener('visibilitychange',refreshCheckin);checkinViews.clear();
 }
 const timer=setInterval(refreshCheckin,30000);
 signal?.addEventListener('abort',stop,{once:true});
 document.addEventListener('visibilitychange',refreshCheckin);
 function checkinCount(ms){return ms.filter(s=>checked.has(s.id)).length+' / '+ms.length}
 function classList(group,ms,todayOnly){
  const d=el('dialog',null,'tw-dialog to-roster'),head=el('div',null,'tw-head'),summary=el('p',null,'tw-summary');
  const title=group+(todayOnly?' · 今日打卡':' · 班级学生');
  d.setAttribute('aria-label',title);head.append(el('h2',title),button('关闭',()=>d.close()));
  d.append(head,summary);
  const statuses=[];
  for(const s of ms){
   const row=button('',()=>detail(s)),status=el('small');
   row.append(el('strong',s.name),status);d.append(row);
   if(todayOnly)statuses.push([s.id,status]);
   else status.textContent=s.tasks.length?'本周 '+s.completed+'/'+s.tasks.length+' 项 ›':'未布置 ›';
  }
  watch(d,()=>{
   summary.textContent=ms.length+' 名学生 · 今日打卡 '+(checked?checkinCount(ms):'暂未获取');
   for(const [id,status] of statuses){
    const done=checked?.has(id);
    status.textContent=!checked?'暂未获取':done?'✓ 今日已打卡':'尚未打卡';
    status.className=!checked?'':done?'to-done':'to-pending';
   }
  });
  d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();
 }
 function groupTitle(group,ms,classes){
  const title=el('h3'),name=button(group,()=>classList(group,ms,false));
  const daily=button('',()=>checked?classList(group,ms,true):refreshCheckin()),number=el('b');
  daily.className='to-checkin';daily.append('今日打卡 ',number);title.append(name,daily);
  if(classes){
   const sheets=button('',async()=>{
    sheets.disabled=true;
    try{
     const {openClassSheets}=await import('./class-sheets.mjs?v=sheet7');
     if(title.isConnected&&!signal?.aborted)await openClassSheets(api,group,classes,signal)
    }catch{alert('生词单加载失败，请刷新页面重试。')}
    finally{sheets.disabled=false}
   });
   sheets.className='to-sheets';sheets.setAttribute('aria-label',group+' 下载生词单');
   sheets.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>生词单';
   const lab=button('记忆练习',async()=>{try{const {practice}=await import('./practice-sheet.mjs?v=batch8');practice(api,ms,group,data.students)}catch{alert('加载失败，请刷新后重试')}})
   lab.className='to-sheets';lab.style.color='#155fc3';lab.setAttribute('aria-label',group+' 生词记忆练习')
   title.style.flexWrap='wrap';title.append(sheets,lab)
  }
  watch(title,()=>{
   number.textContent=checked?checkinCount(ms):checked===null?'…':'点击重试';
   daily.setAttribute('aria-label',group+' '+daily.textContent);
   daily.classList.toggle('to-done',!!checked&&ms.every(s=>checked.has(s.id)));
  });
  return title
 }
 async function load(force=false){
  if(loading){reload ||= force;return}loading=true;
  if(force)api.invalidate?.();
  panel.replaceChildren(el('h2','本周学生进度'),el('p','正在读取本周进度…'));
  try{[data,pinned]=await Promise.all([api('/rest/v1/rpc/rw_teacher_weekly','POST',{}),api('/rest/v1/rpc/rw_teacher_pinned','POST',{})]);if(panel.isConnected)draw()}
  catch(e){if(panel.isConnected)panel.replaceChildren(el('h2','本周学生进度'),el('p','进度暂时无法读取：'+e.message),button('重试',()=>load(true)))}
  finally{loading=false;if(reload&&panel.isConnected){reload=false;void load(true)}}
 }
 function detail(s){taskHistory(api,s,data)}
 const pinLabel=t=>t.title?.startsWith('作文话题 1')?'作文中译英':t.kind==='screening'&&/完[型形]/.test(t.title)?'完形筛词':({screening:'筛词',weekly:'周任务',library:'词书学习',classroom:'课堂过关',note:'文字任务'})[t.kind]||'置顶任务';
 const pinStatus=t=>t.complete?'✓ 已完成':t.total>0?(t.done?Math.floor(t.done*100/t.total)+'%':'未开始'):t.kind==='note'?'仅提醒':'待核验';
 function pinDetail(s,tasks){
  const d=el('dialog',null,'tw-dialog'),head=el('div',null,'tw-head');head.append(el('h2',s.name+' · 重要任务 '+tasks.length+' 项'),button('关闭',()=>d.close()));d.append(head);
  const screenings=distinctScreenings(tasks);
  if(screenings.length){
   const summary=el('div',null,'tw-combined'),info=el('div',null,'tw-combined-info');
   const count=el('strong','全部生词 '+screenings.reduce((sum,t)=>sum+Math.max(0,(t.done||0)-(t.familiar||0)),0)+' 个');
   const books=el('small','共 '+screenings.length+' 本词书'),status=el('small',null,'tw-combined-status');
   status.setAttribute('role','status');
   info.append(count,books);
   const download=button('下载全部生词单（Word）',async()=>{
    download.disabled=true;status.textContent='正在汇总生词…';
    try{
     const result=await downloadCombinedScreening(api,s,screenings);
     count.textContent='全部生词 '+result.total+' 个';books.textContent='共 '+result.books+' 本词书';
     status.textContent=result.total?'Word 生词表已生成':'暂无已标记的不熟悉词汇';
    }catch(e){status.textContent='下载失败：'+(e.message||'请重试')}
    finally{download.disabled=false}
   });
   download.className='tw-combined-download';
   summary.append(info,download,status);d.append(summary);
  }
  for(const t of tasks){const item=el('div',null,'tw-detail-row');item.append(el('strong',t.title));
   if(t.total!=null)item.append(el('small',t.kind==='screening'?screeningStats(t.done,t.total,t.familiar):'已完成 '+t.done+' / '+t.total));
   if(t.kind==='screening')item.append(button('查看已筛选、待筛选',async()=>{const {screeningList}=await import('./screening-list.mjs?v=duplex-1218');await screeningList(api,t,s.id)}));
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
  if(!students.length){container.append(el('p','暂无班级学生'));return}
  const grid=el('div',null,'to-groups'),order=['七年级青云班','七年级强化班','八年级青云班','八年级强化班','九年级强化班'];
  const groups=[...new Set(students.map(s=>s.cohort))].sort((a,b)=>(order.indexOf(a)<0?99:order.indexOf(a))-(order.indexOf(b)<0?99:order.indexOf(b))||a.localeCompare(b,'zh-CN'));
  for(const group of groups){const members=students.filter(s=>s.cohort===group).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')),card=el('section',null,'to-group');card.append(groupTitle(group,members,selected===null?groups:null));const labels=el('div',null,'to-columns');labels.append(el('span','学生'),el('span','重要任务'),el('span','本周必做'),el('span','加量词数'));card.append(labels);
   for(const s of members){const row=el('div',null,'to-student'),name=button(s.name,()=>detail(s));name.className='to-name';name.setAttribute('aria-label',s.name+' 周任务详情');const right=el('span',null,'to-result');right.append(el('b',s.percent===null?'未布置':s.percent+'%',s.percent===100?'to-complete':''),el('small',s.percent===null?'—':`${s.completed}/${s.tasks.length} 项`));if(s.tasks.length)right.append(el('em',s.percent===100?'已完成':'待完成 '+(s.tasks.length-s.completed),s.percent===100?'to-complete':''));const bar=el('progress');bar.max=100;bar.value=s.percent??0;bar.setAttribute('aria-label',s.name+'完成比例');right.append(bar);const extra=button(s.pool?.extra?'+'+s.pool.extra:'—',()=>detail(s));extra.className='pool-earned'+(s.pool?.extra?'':' empty');extra.setAttribute('aria-label',s.name+' 自主加量 '+(s.pool?.extra||0)+' 词');
    row.append(name,pinCell(s),right,extra);card.append(row)}
   const more=members.filter(s=>s.pool?.extra>0);
   card.append(el('p','本班 '+more.length+' 人自主加量，共 '+more.reduce((n,s)=>n+s.pool.extra,0)+' 词。加量不影响必做进度。','pool-note'));grid.append(card)
  }
  container.append(grid);
 }
 function screenshot(){
  const picker=el('dialog',null,'tw-dialog'),head=el('div',null,'tw-head');head.append(el('h2','选择班级截屏'),button('关闭',()=>picker.close()));picker.append(head);
  const choices=el('div',null,'to-class-picker');for(const group of [...new Set(data.students.map(s=>s.cohort))])choices.append(button(group+' · '+data.students.filter(s=>s.cohort===group).length+' 人',()=>{picker.close();classShot(group)}));
  picker.append(choices);if(!choices.children.length)picker.append(el('p','暂无班级学生'));picker.addEventListener('close',()=>picker.remove());document.body.append(picker);picker.showModal();
 }
 function classShot(group){
  const d=el('dialog',null,'to-shot to-class-shot'),bar=el('div',null,'to-shot-tools'),sheet=el('div',null,'to-sheet');bar.append(button('更换班级',()=>{d.close();screenshot()}),button('关闭截图',()=>d.close()));d.append(bar,sheet);
  const h=el('div',null,'tw-head');h.append(el('h2','本周打卡总览'),el('small',data.week+' — '+data.end));sheet.append(h);overview(sheet,group);
  function fit(){sheet.style.transform='';sheet.style.width='';const width=Math.min(720,d.clientWidth-24);sheet.style.width=width+'px';const scale=Math.min(1,(d.clientHeight-70)/sheet.scrollHeight);sheet.style.transform=`scale(${scale})`;sheet.style.marginLeft=((d.clientWidth-24-width*scale)/2)+'px'}
  d.addEventListener('close',()=>{window.removeEventListener('resize',fit);d.remove()});document.body.append(d);d.showModal();window.addEventListener('resize',fit);requestAnimationFrame(fit);
 }
 function draw(){
  panel.replaceChildren();
  const head=el('div',null,'tw-head'),heading=el('div',null,'to-week');
  const md=date=>date.slice(5,10).replace('-','/');
  heading.append(el('h2','本周学生进度'),el('small',md(data.week)+'–'+md(data.end)+' · 生词复习进度'));
  head.append(heading,button('截屏视图',screenshot));panel.append(head);overview(panel);
 }
 host.addEventListener('weekly-refresh',()=>{void refreshCheckin();void load(true)});
 void refreshCheckin();
 await load();
}
