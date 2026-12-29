import {poolControls} from './pool-review.mjs?v=month50';
import {shortBookTitle,bookDescription,shortInstructions} from './book-label.mjs?v=exam-pack-1213';
const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
const labels={vocabulary:'词汇学习',review:'巩固复习',transform:'词形转换',test:'单词测试'};
export function weeklySummary(data){const targets=data.targets.map(t=>{const items=data.items.filter(i=>i.target===t.id),total=items.reduce((s,i)=>s+i.total,0),done=items.reduce((s,i)=>s+Math.min(i.done,i.total),0);return {...t,total,done,percent:total?Math.floor(100*done/total):100}});const ids=new Set(targets.map(t=>t.id)),current=data.items.filter(i=>ids.has(i.target));return {targets,total:current.length,done:current.filter(i=>i.done>=i.total).length,days:new Set(current.map(i=>i.date)).size,vocabulary:targets.filter(t=>t.kind==='vocabulary').reduce((s,t)=>s+t.total,0),transform:targets.filter(t=>t.kind==='transform').reduce((s,t)=>s+t.total,0)}}
function css(){if(document.getElementById('weekly-css'))return;const l=E('link');l.id='weekly-css';l.rel='stylesheet';l.href='./weekly.css?v=sunday-1220';document.head.append(l)}
export async function weeklyStudent({studentName,api,app,button,active,refresh,start}){
 css();const [week,pinData,formResponse]=await Promise.all([api('/rest/v1/rpc/rw_weekly','POST',{p_action:'list',p_payload:{}}),api('/rest/v1/rpc/rw_pinned','POST',{p_action:'list',p_payload:{}}),api('/rest/v1/rpc/rw_form_cards','POST',{p_action:'list',p:{upcoming:true,book_goals:true,progress_v2:true,pool_v1:true}})]);if(!active())return;
 const forms=formResponse.filter(f=>!f.book_goal),bookGoals=formResponse.filter(f=>f.book_goal&&!f.week_summary),weekCounts=formResponse.find(f=>f.week_summary&&!f.pool_info),pool=formResponse.find(f=>f.pool_info)?.pool_info;
 const data={...week,items:[...week.items],targets:[...week.targets]};
 const weekEnd=new Date(data.week+'T00:00:00Z');weekEnd.setUTCDate(weekEnd.getUTCDate()+6);
 for(const f of forms){data.items.push({...f,target:f.id});if(f.date>=data.week&&f.date<=weekEnd.toISOString().slice(0,10))data.targets.push({...f,kind:'form'})}
 const pins=(pinData.tasks||[]).sort((a,b)=>Number(a.title.startsWith("作文话题 1"))-Number(b.title.startsWith("作文话题 1"))),sum=weeklySummary(data),pinTargets=new Set(pins.filter(t=>t.kind==='weekly').map(t=>t.target)),regularGoals=sum.targets.filter(t=>!pinTargets.has(t.id));
 document.body.classList.add('weekly-page');app.replaceChildren();const root=E('div',null,'wk-root');app.append(root);
 const heading=E('div',null,'wk-heading');heading.append(E('h1','班级任务'),button('刷新',refresh,'wk-link'));root.append(heading);
 const hero=E('section',null,'wk-hero'),top=E('div',null,'wk-between');top.append(E('h2','本周目标'),E('small',data.week.slice(5)+' 起 · '+(data.cohort||'待分班')));hero.append(top);
 const ol=E('ol',null,'wk-compact-goals');
 function goalLink(t,label,progress,isPin,open){
  const li=E('li'),link=button('',open,'wk-goal-link');
  link.append(E('span',label),E('b',progress,progress.includes('✓')?'wk-complete':'wk-rate'));
  if(isPin)link.append(E('em','置顶','wk-pin-label'));
  link.append(E('span',' ›'));li.append(link);ol.append(li);
 }
 function openPin(t){
  const card=[...root.querySelectorAll('[data-pin-id]')].find(n=>n.dataset.pinId===t.id);
  if(!card){return refresh()}
  if(t.kind==='weekly'&&data.items.some(i=>i.target===t.target))return openGoal({...t,id:t.target});
  if(t.kind==='note'){const box=popup(t.title);box.list.append(E('p',t.instructions||'按老师要求完成'));return}
  const entry=card.querySelector('button');if(entry){entry.click();return}
  card.open=true;card.scrollIntoView({block:'center'});
 }
 const isDone=i=>i.complete===true||((i.total>0||i.skipped>0)&&i.done>=i.total);
 function popup(title){
  const d=E('dialog',null,'wk-editor wk-inbox'),head=E('div',null,'wk-between'),list=E('div',null,'wk-inbox-list');
  d.setAttribute('aria-label',title);head.append(E('h2',title),button('关闭',()=>d.close()));d.append(head,list);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return {d,list,head};
 }
 function openGoal(t){
  const items=data.items.filter(i=>i.target===t.id).sort((a,b)=>a.date.localeCompare(b.date));
  const next=items.find(i=>!isDone(i)&&i.date===data.today)||items.find(i=>!isDone(i));
  if(next){drawTask(next).click();return}
  const dialog=E('dialog',null,'wk-editor'),close=button('返回',()=>dialog.close());
  dialog.append(E('h2',t.title||labels[t.kind]),close);
  for(const i of items){const row=drawTask(i);row.addEventListener('click',()=>dialog.close(),{once:true,capture:true});dialog.append(E('small',i.date),row)}
  if(!items.length)dialog.append(E('p','这个目标暂未安排每日任务。'));
  document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 }
 function bookLine(g,container){
  const label=g.title.includes('词汇手册')?g.title.replace('词汇手册',''):shortBookTitle({title:g.title,word_count:g.total});
  const pending=g.practice_pending===true||g.practice_total==null,total=Number(g.practice_total??0),done=Math.min(total,Number(g.practice_done??0));
  const rate=total?Math.floor(done*100/total):g.complete?100:0;
  const progress=pending?'待筛词':done+' / '+total+' 词 · '+rate+'%';
  const link=button('',()=>{
   const pin=pins.find(t=>t.library===g.library&&!t.complete);
   const tasks=data.items.filter(i=>g.tasks.includes(i.id)&&!isDone(i)).sort((a,b)=>a.date.localeCompare(b.date));
   if(pin&&pin.kind==='screening'&&pin.done<pin.total)return openPin(pin);
   if(tasks.length)return drawTask(tasks[0]).click();
   const box=popup(label);box.list.append(E('p',progress));for(const f of forms.filter(f=>f.upcoming&&g.tasks.includes(f.id)))box.list.append(E('p',f.date+' · '+f.title));
  },'wk-goal-link');
  link.classList.add('wk-book-line');
  link.append(E('strong',label),E('small',pending?'':done+'/'+total+'词','wk-book-quantity'),E('b',g.complete?'✓ 已完成':pending?'待筛词':rate+'%',g.complete?'wk-complete':'wk-rate'),E('span','›','wk-book-arrow'));const li=E('li');li.append(link);container.append(li);
 }
 const currentGoals=bookGoals.filter(g=>g.week===data.week),scheduledGoals=bookGoals.filter(g=>g.week>data.week);
 const knownGoals=currentGoals.filter(g=>g.practice_total!=null&&!g.practice_pending);
 const vocabularyTotal=knownGoals.reduce((n,g)=>n+Number(g.practice_total||0),0),vocabularyDone=knownGoals.reduce((n,g)=>n+Math.min(Number(g.practice_total||0),Number(g.practice_done||0)),0);
 const pendingGoals=currentGoals.length-knownGoals.length;
 const weekCountsFallback=[...new Map(data.items.filter(i=>i.date>=data.week&&i.date<=weekEnd.toISOString().slice(0,10)).map(i=>[i.id,i])).values()];
 const taskTotal=weekCounts?.task_total??weekCountsFallback.length,taskDone=weekCounts?.task_done??weekCountsFallback.filter(isDone).length;
 const taskRate=taskTotal>0?Math.min(100,Math.max(0,Math.floor(100*taskDone/taskTotal))):0;
 const weekMetric=E('div',null,'wk-word-metric'),amount=E('div'),percentage=E('b',taskRate+'%','wk-word-rate');
 if(!knownGoals.length&&pendingGoals)amount.append(E('span','复习量待筛词后确定'));
 else{amount.append(E('strong',String(vocabularyDone)),E('span',' / '+vocabularyTotal+' 词'+(pendingGoals?'（已确定）':'')))}
 weekMetric.append(amount,percentage);hero.append(weekMetric);
 const progress=E('progress');progress.max=100;progress.value=taskRate;progress.setAttribute('aria-label','本周任务完成进度');hero.append(progress);
 const taskFoot=E('div',null,'wk-week-count');hero.append(taskFoot);
 taskFoot.append(E('span','任务 '+taskDone+' / '+taskTotal+' 项已完成'),E('span',pendingGoals?pendingGoals+' 本待筛词':'剩余 '+(vocabularyTotal-vocabularyDone)+' 词'));
 for(const g of [...currentGoals].sort((a,b)=>Number(a.complete)-Number(b.complete)))bookLine(g,ol);
 // Include other current goals not represented by a word-book workload.
 const bookTaskIds=new Set(currentGoals.flatMap(g=>g.tasks||[]));
 for(const t of regularGoals.filter(t=>t.kind!=='form'&&!data.items.some(i=>i.target===t.id&&bookTaskIds.has(i.id))).sort((a,b)=>a.percent-b.percent))goalLink(t,t.title,t.percent===100?'✓ 已完成':t.percent+'%',false,()=>openGoal(t));
 if(ol.children.length)hero.append(ol);else hero.append(E('p','暂无本周词书目标','wk-empty'));
 const required=forms.filter(f=>(f.pool||f.recall)&&f.date>=data.week&&f.date<=weekEnd.toISOString().slice(0,10));
 const controls=pool?.required?poolControls({api,summary:pool,forms:required,openRecall,active,refresh,week:data.week,today:data.today,done:required.filter(isDone).length,total:required.length,otherGoals:ol}):null;
 const goalBar=E('div');goalBar.style.cssText='position:relative;margin-bottom:12px';
 const goalMain=controls?.top||hero;
 const print=button('打印生词单',async()=>{const {weeklyPrint}=await import('./weekly-print.mjs?v=labqty50');await weeklyPrint(api,studentName)},'');
 print.style.cssText='position:absolute;right:12px;bottom:10px;font:600 13px system-ui;padding:9px 13px;color:#1253a5;background:#fff;border:1px solid #c8dfff;border-radius:10px;min-height:36px;width:auto';
 goalMain.style.paddingBottom='56px';goalMain.style.marginBottom='0';
 goalBar.append(goalMain,print);root.append(goalBar);
 if(controls)root.append(controls.msg);
 // Keep future goals available, below today's work rather than above it.
 let schedule;
 if(scheduledGoals.length){schedule=E('section',null,'wk-today wk-future-goals');const books=E('ul',null,'wk-compact-goals');schedule.append(E('h2','下周词书目标'),books);for(const g of scheduledGoals)bookLine(g,books)}
 function taskRow({title,subtitle,action,complete,disabled=false,onClick}){
  const row=button('',onClick,'wk-task'+(complete?' done':''));
  const text=E('span',null,'wk-text');
  text.append(E('strong',title),E('small',subtitle));
  const check=E('span',complete?'✓':'','wk-check');check.setAttribute('aria-hidden','true');
  row.append(check,text,E('span',action,'wk-action'));row.disabled=disabled;
  return row;
 }
 async function openRecall(i){
  if(api.readOnly){
   const detail=popup(i.title);
   detail.list.append(E('p',i.date+' · 看英文，说中文 · 已过关 '+i.done+' / '+i.total+' 词'),E('p','教师只读查看，可用测试学生试做。'));
   return
  }
  const {taskRecall}=await import('./teacher-recall.mjs?v=meaning-1219-v2');
  if(active())await taskRecall(api,i,active,()=>{if(active())refresh()});
 }
 const drawTask=(i,today=data.today)=>{
  const complete=isDone(i),early=i.date>today;
  if(i.desk!=null){
   const practice=(p_action,p)=>api('/rest/v1/rpc/rw_desk_practice','POST',{p_action,p:{...p,task:i.id}});
   return taskRow({title:i.title,subtitle:(i.desk===2?'看英文，说中文 · ':'')+'已完成 '+i.done+' / '+i.total+' 条',
    action:complete?'已完成':api.readOnly?'查看':early?'提前做':'去完成',complete,disabled:complete,onClick:async()=>{
     if(api.readOnly){const detail=popup(i.title);detail.list.append(E('p',i.date+' · 已完成 '+i.done+' / '+i.total+' 条'));return}
     const done=()=>{if(active())refresh()};
     const adapter=(_,method,body)=>practice(body.p_action,body.p);
     if(i.desk===2){
      const {taskRecall}=await import('./teacher-recall.mjs?v=meaning-1219-v2');
      if(active())await taskRecall(adapter,i,active,done)
     }else if(i.desk===0){
      const {bookScreening}=await import('./book-screening.mjs?v=month50');
      const state=await practice('list',{}),book=await api.loadBook('library',{id:state.library});
      if(active())await bookScreening({api,book,indices:state.indices,onLearn:done,onClose:done,
       screenCall:practice,taskKey:i.id,finishLabel:'返回班级任务'})
     }else{
      const {studentForms}=await import('./word-form-cards.mjs?v=screen50-1222b');
      if(active())await studentForms(adapter,i,done)
     }
    }});
  }
  if(i.recall)return taskRow({title:i.title,subtitle:'看英文，说中文 · 已过关 '+i.done+' / '+i.total+' 词',
   action:complete?'已完成':api.readOnly?'查看':i.done?'继续口答':early?'提前口答':'去口答',complete,disabled:complete,onClick:()=>openRecall(i)});
  if(i.kind==='form'){
   return taskRow({title:i.title,subtitle:i.cycle&&i.planned&&!i.pool?'按个人记录准备题目':`${i.pool?'生词复习':i.cycle?'个人周期任务':i.title.startsWith('作文默写 ·')?'中译英默写':'词形考查'} · 已完成 ${i.done}/${i.total} 题`,
    action:complete?'查看结果':i.done?'继续作答':early?'提前做':'去完成',complete,onClick:async()=>{
     const {studentForms}=await import('./word-form-cards.mjs?v=screen50-1222b');
     await studentForms(api,i,()=>{if(active())refresh()});
    }});
  }
  
  const onClick=async()=>{if(complete)return;
  const enter=async()=>{const {classroom}=await import('./classroom.mjs?v=exam-pack-1213');await classroom(api,{weeklyItem:i.id,screeningKey:i.screening_signature,title:labels[i.kind]+' · '+i.title,onClose:()=>{if(active())refresh()}})};
  if(i.kind==='vocabulary'){const {weeklyPronunciation}=await import('./weekly-pronunciation.mjs?v=media-volume-1213');await weeklyPronunciation(api,i.id,enter)}else await enter();
 };
  return taskRow({title:`${labels[i.kind]} · 第 ${i.start}–${i.end} ${i.kind==='transform'?'组':'词'}`,
   subtitle:`${shortBookTitle(i)}${i.skipped?' · 已跳过熟悉 '+i.skipped+' 词':''}${early?' · 原定 '+i.date.slice(5):''}`,
   action:complete?'已完成':early?'提前做':i.done?'继续':'去完成',complete,disabled:complete,onClick});
 };
 function groupHandbooks(items){
  const groups=new Map();
  for(const item of items){
   if(!item.handbook_type){groups.set(item.id,[item]);continue}
   const key=item.handbook_type;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(item);
  }
  return [...groups.values()].map(group=>group.sort((a,b)=>a.book_level-b.book_level||a.date.localeCompare(b.date)));
 }
 function drawGroup(items){
  if(!items[0].handbook_type)return drawTask(items[0]);
  const title=items[0].handbook_type==='study'?'词汇学习':'巩固复习';
  const books=new Set(items.map(i=>i.book_id||i.book_level)).size;
  return taskRow({title,subtitle:books+' 本词书 · '+items.length+' 段待完成',action:items.some(i=>i.done)?'继续':'去完成',complete:false,onClick:async()=>{
   const {studentForms}=await import('./word-form-cards.mjs?v=screen50-1222b');
   if(active())await studentForms(api,items[0],()=>{if(active())refresh()},items.slice(1));
  }});
 }
 const todayGroups=groupHandbooks(data.items.filter(i=>i.date===data.today&&!pinTargets.has(i.target))),panel=E('section',null,'wk-today'),todayHead=E('div',null,'wk-between wk-today-heading'),todayCount=E('strong','0'),todayStat=E('div',null,'wk-today-stat');
 todayStat.append(todayCount,E('span',' 项待完成'));todayHead.append(E('h2','今日任务'),todayStat);panel.append(todayHead);root.append(panel);
 const pinnedHost=E('div',null,'wk-pins');panel.append(pinnedHost);const {pinnedStudent}=await import('./pinned-tasks.mjs?v=month50');if(!active())return;await pinnedStudent({api,host:pinnedHost,active,start,drawTask,data:{...pinData,tasks:pins.filter(t=>!t.complete)},onRefresh:refresh});if(!active())return;
 const pendingGroups=todayGroups.map(group=>group.filter(i=>!isDone(i))).filter(group=>group.length);
 if(pendingGroups.length)panel.append(...pendingGroups.map(group=>controls&&group[0].pool?controls.task(group[0]):drawGroup(group)));
 if(controls)root.append(controls.extra,controls.entry);
 else if(pool&&pins.some(t=>t.kind==='screening'&&!t.complete))panel.append(E('p','先完成筛词，确认的生词会纳入复习计划。','wk-empty'));
 // Use the task's actual pin, not its book or subject, to determine importance.
 const pastRows=groupHandbooks(data.items.filter(i=>i.date<data.today&&!isDone(i)&&!pinTargets.has(i.target))).map(group=>({date:group.map(i=>i.date).sort()[0],item:group[0],make:()=>drawGroup(group)}));
 for(const pin of pins.filter(t=>!t.complete)){
  if(pin.kind==='weekly'){
   for(const i of data.items.filter(i=>i.target===pin.target&&i.date<data.today&&!isDone(i)))pastRows.push({date:i.date,item:i,important:true,make:()=>drawTask(i)});
  }else if(pin.kind==='screening'&&pin.starts_on&&pin.starts_on<data.today&&pin.done<pin.total){
   const title=pin.library_title?shortBookTitle({title:pin.library_title,word_count:pin.total}):shortBookTitle({title:pin.title,word_count:pin.total});
   pastRows.push({date:pin.starts_on,item:pin,important:true,make:()=>taskRow({title:'筛选陌生单词',subtitle:title,action:pin.done?'继续':'去完成',complete:false,onClick:()=>openPin(pin)})});
  }
 }

 // Only committed assignments appear. Keep dates for ordering and weekly credit.
 const future=data.items.filter(i=>i.date>data.today&&!isDone(i)).map(i=>({date:i.date,make:()=>drawTask(i)}));
 if(schedule)root.append(schedule);
 const history=()=>api('/rest/v1/rpc/rw_form_cards','POST',{p_action:'list',p:{history:'completed'}});
 const oralDates=[...new Set(data.oral_dates||[])];
 const completedOral=oralDates.length?(await history()).filter(t=>t.kind==='oral'):[];
 if(!active())return;
 let oralPendingToday=0;
 for(const date of oralDates.filter(d=>!completedOral.some(t=>t.date===d))){
  const make=()=>taskRow({title:'口头抽查',subtitle:'看英文，说中文',action:'去完成',complete:false,onClick:async()=>{const {dailyOral}=await import('./daily-oral.mjs?v=sunday-1220');await dailyOral(api,date,()=>{if(active())refresh()})}});
  if(date===data.today){panel.append(make());oralPendingToday++}
  else (date>data.today?future:pastRows).push({date,make});
 }
 if(future.length){
  const advance=E('details',null,'wk-details wk-advance');
  advance.append(E('summary','提前做 · '+future.length+' 项'));
  let day='';
  for(const item of future.sort((a,b)=>a.date.localeCompare(b.date))){
   if(item.date!==day){
    day=item.date;
    const dow='日一二三四五六'[new Date(day+'T00:00:00Z').getUTCDay()];
    advance.append(E('h3',day.slice(5).replace('-','月')+'日　周'+dow,'wk-early-date'));
   }
   advance.append(item.make());
  }
  advance.append(E('p','提前完成计入原定周，到期不用重做。','wk-empty'));
  panel.after(advance);
 }
 function entry(text,fn,cls=''){return button(text,fn,'wk-inbox-entry '+cls)}
 const overdue=entry('补做任务　'+pastRows.length+' 项　›',()=>{
  const {d,list}=popup('补做任务 · '+pastRows.length+' 项');d.classList.add('wk-makeup');list.classList.add('wk-three');list.setAttribute('role','region');list.setAttribute('aria-label','待补做任务列表');
  for(const r of pastRows.sort((a,b)=>Number(!!b.important)-Number(!!a.important)||a.date.localeCompare(b.date))){
   const row=r.make(),subtitle=row.querySelector('.wk-text small'),title=row.querySelector('.wk-text strong'),action=row.querySelector('.wk-action');
   const date=r.date.split('-').slice(1).map(Number);
   if(subtitle){const label=E('span',subtitle.textContent,'wk-makeup-book');subtitle.replaceChildren(label,E('span',' · '+date[0]+'月'+date[1]+'日','wk-makeup-date'))}
   if(r.important){row.classList.add('wk-important');title?.prepend(E('em','重要','wk-important-tag'),' ')}
   if(action)action.append(' ›');
   row.title=row.textContent;row.setAttribute('aria-label',r.date+' '+row.textContent);
   row.addEventListener('click',event=>{
    d.close();
    if(api.readOnly){
     event.stopImmediatePropagation();
     const i=r.item,detail=popup(i?.title||'口头抽查');
     detail.list.append(E('p','计划日期　'+r.date));
     if(i)detail.list.append(E('p',i.planned?'按个人记录准备题目':'已完成 '+i.done+' / '+i.total));
     detail.list.append(E('p','当前为教师只读查看。学生登录自己的账号后可以继续补做。'));
    }
   },{once:true,capture:true});list.append(row)}
  if(!pastRows.length)list.append(E('p','没有待补任务','wk-empty'));
  if(pastRows.length>3)d.append(E('p','向下滑动查看其余任务　⌄','wk-makeup-footer'));
 },'wk-overdue');
 if(pastRows.length){
  const label=E('span',null,'wk-makeup-label');label.append(E('strong','补做任务'),E('small','之前未完成的任务'));
  overdue.replaceChildren(E('span','◷','wk-makeup-clock'),label,E('b',pastRows.length+' 项待补'),E('span','›'));panel.append(overdue);
 }
 // A continuing screening pin can also appear in makeup; count its actionable entry only once.
 const pastPinIds=new Set(pastRows.filter(r=>r.item?.kind==='screening').map(r=>r.item.id));
 const pendingPins=pins.filter(t=>!t.complete&&!pastPinIds.has(t.id)&&!(t.kind==='weekly'&&pastRows.some(r=>r.item?.target===t.target)&&!data.items.some(i=>i.target===t.target&&i.date===data.today&&!isDone(i))));
 const count=pendingGroups.length+pendingPins.length+pastRows.length+oralPendingToday;
 todayCount.textContent=String(count);
 if(!count)panel.append(E('p','✓ 今日待办全部完成','wk-empty'));
 function records(list,rows){
  list.replaceChildren();
  for(const t of rows){const name=[t.pin?'原置顶目标':'',t.title||labels[t.kind]||'口头抽查',t.start?'第 '+t.start+'–'+t.end+' 条':''].filter(Boolean).join(' · ');
   list.append(button(name+'　›',()=>{const detail=popup(name);detail.list.append(E('p','✓ 已完成'),E('p','计划日期　'+(t.date||data.week)),E('p',t.total!=null?'完成进度　'+(t.done||0)+' / '+t.total:''));if(t.kind==='screening')detail.list.append(button('查看筛词与下载生词单',async()=>{const {screeningList}=await import('./screening-list.mjs?v=duplex-1218');await screeningList(api,t)}))},'wk-record'))}
  if(!rows.length)list.append(E('p','此时段暂无完成记录'));
 }
 const completed=[...new Map([...pins.filter(t=>t.complete&&t.kind!=='weekly').map(t=>({...t,pin:true,date:t.starts_on})),...data.items.filter(i=>isDone(i)&&i.date>=data.week&&i.date<=weekEnd.toISOString().slice(0,10)),...completedOral.filter(t=>t.date>=data.week&&t.date<=weekEnd.toISOString().slice(0,10))].map(t=>[t.id||'oral:'+t.date,t])).values()];
 root.append(entry('✓ 已完成　'+completed.length+' 项　›',()=>records(popup('本周已完成').list,completed)));
 root.append(entry('已归档任务　›',async()=>{
  const box=popup('已归档任务');box.list.textContent='正在读取…';
  try{const rows=await api('/rest/v1/rpc/rw_form_cards','POST',{p_action:'list',p:{history:'archive'}});box.list.replaceChildren();
   for(const t of rows){const line=E('div',null,'wk-record');line.append(E('strong',t.title||labels[t.kind]||'口头抽查'),E('p',t.date+' · '+(t.planned?'尚未开始':(t.done||0)+' / '+(t.total??'—'))));box.list.append(line)}
   if(!rows.length)box.list.textContent='暂无已归档任务';
  }catch(e){box.list.textContent='读取失败：'+e.message}
 }));
 root.append(entry('历史完成记录　›',async()=>{
  const {d,head,list}=popup('历史完成记录');list.textContent='正在读取…';
  try{const rows=await history();if(!d.open)return;const tabs=E('div',null,'wk-periods');head.after(tabs);
   function select(name){for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.textContent===name));records(list,rows.filter(t=>name==='全部'||(name==='本周'?t.date>=data.week:t.date<data.week)))}
   for(const name of ['全部','本周','往周'])tabs.append(button(name,()=>select(name)));select('全部');
  }catch(e){list.textContent='读取失败：'+e.message}
 }));

}
export function pinProgress(t){return t.complete?'✓ 已完成':t.total>0?(t.done?Math.floor(t.done*100/t.total)+'%':'未开始'):t.kind==='note'?'仅提醒':'待核验'}
export async function weeklyTeacher(api){
 css();const dialog=E('dialog',null,'wk-editor');document.body.append(dialog);const message=E('p',null,'wk-error');message.setAttribute('role','status');const button=(s,fn,cls='')=>{const b=E('button',s,cls);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){message.textContent=e.message}finally{b.disabled=false}};return b};const head=E('div',null,'wk-between');head.append(E('h2','安排每周任务'),button('关闭',()=>dialog.close()));dialog.append(head,E('p','选择已发布的课堂词书目标，系统将所选范围均分到周一至周五。新发布的词汇学习任务：先逐词发音过关，再测词义。每类可单独添加；复习需要重新完成，不沿用之前的过关。'));dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();
 try{const cat=await api('/rest/v1/rpc/rw_classroom','POST',{p_action:'catalog',p_payload:{}});if(!dialog.isConnected)return;if(!cat.goals.length){dialog.append(E('p','请先在“课堂过关”里设置班级、词书与目标范围。'));return}
 const form=E('form'),field=(label,type,opts)=>{const l=E('label',label),n=E(type);if(opts)for(const [v,s] of opts){const o=E('option',s);o.value=v;n.append(o)}l.append(n);form.append(l);return n};
 const g=field('班级 / 课堂词书','select',cat.goals.map(x=>[x.id,x.cohort+' · '+shortBookTitle(x)]));const date=field('开始日期（周一）','input');date.type='date';const now=new Date(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())+'T00:00:00Z');const dow=now.getUTCDay();now.setUTCDate(now.getUTCDate()+(dow===1?0:8-(dow||7)));date.value=now.toISOString().slice(0,10);
 const kind=field('任务类型','select',[['vocabulary','词汇学习'],['review','巩固复习'],['transform','词形转换']]),mode=field('作答方式','select',[['reading','英翻中 · 四选一'],['writing','中翻英 / 词形转换 · 默写']]);const a=field('起始序号','input'),b=field('结束序号','input');a.type=b.type='number';let publication=null;
 const list=E('div',null,'wk-published'),preview=E('p',null,'wk-preview');const update=()=>{publication=null;const n=Number(b.value)-Number(a.value)+1;preview.textContent=n>0?`共 ${n} 条，安排 ${Math.min(5,n)} 天，每天约 ${Math.floor(n/5)}–${Math.ceil(n/5)} 条；每组最多 5 题，全对过关。`:'请输入有效范围'};const setGoal=()=>{const x=cat.goals.find(x=>x.id===g.value);a.value=x.start;b.value=x.end;update();loadPublished()};
 async function loadPublished(){try{const x=cat.goals.find(x=>x.id===g.value),d=await api('/rest/v1/rpc/rw_weekly','POST',{p_action:'list',p_payload:{cohort:x.cohort,week:date.value}});list.replaceChildren(E('h3','该班本周已发布'));for(const t of d.targets)list.append(E('p',`${labels[t.kind]} · ${t.title} · ${t.start}–${t.end}`));if(!d.targets.length)list.append(E('p','尚无任务'))}catch(e){message.textContent=e.message}}
 g.onchange=setGoal;date.onchange=()=>{publication=null;loadPublished()};a.oninput=b.oninput=update;kind.onchange=()=>{publication=null;if(kind.value==='transform'){mode.value='writing';mode.disabled=true}else mode.disabled=false};mode.onchange=()=>publication=null;
 form.append(preview,E('p','词形转换词书：中文列写清“原词＋要求的形式”，英文列填写标准答案。例如：success 的形容词 → successful。','wk-note'));
 const save=E('button','发布这一类周任务');save.type='submit';form.append(save);form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{publication??={id:crypto.randomUUID(),goal:g.value,week:date.value,kind:kind.value,mode:mode.value,start:Number(a.value),end:Number(b.value)};await api('/rest/v1/rpc/rw_weekly','POST',{p_action:'publish',p_payload:publication});message.textContent='已发布，学生到安排日期即可完成。';await loadPublished()}catch(e){message.textContent=e.message}finally{save.disabled=false}};dialog.append(form,message,list);setGoal();
 }catch(e){dialog.append(message);message.textContent=e.message}
}
export async function publishWordTest(api){
 css();const d=E('dialog',null,'wk-editor'),message=E('p',null,'wk-error'),head=E('div',null,'wk-between'),close=E('button','关闭');close.type='button';close.onclick=()=>d.close();head.append(E('h2','发布单词测试'),close);d.append(head,message);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
 try{const c=await api('/rest/v1/rpc/rw_classroom','POST',{p_action:'catalog',p_payload:{}});if(!d.isConnected)return;const cohorts=[...new Set(c.members.map(m=>m.cohort))].filter(Boolean);if(!cohorts.length||!c.libraries.length){message.textContent='请先添加班级学生和词书';return}
 const form=E('form'),field=(label,type,choices)=>{const l=E('label',label),input=E(type);for(const [v,text] of choices||[]){const o=E('option',text);o.value=v;input.append(o)}l.append(input);form.append(l);return input};
 const cohort=field('布置班级','select',cohorts.map(x=>[x,x])),lib=field('选择词书','select',c.libraries.map(x=>[x.id,shortBookTitle(x)])),from=field('起始序号','input'),to=field('结束序号','input'),date=field('任务日期','input');from.type=to.type='number';from.min=to.min='1';from.required=to.required=true;from.value='1';to.value=String(Math.min(100,c.libraries[0].count));date.type='date';date.required=true;date.min=date.value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
 const info=E('p',null,'wk-preview');const update=()=>{const n=Number(to.value)-Number(from.value)+1;info.textContent=n>0?`看英文 → 说中文。共 ${n} 词，抽查 ${n<10?n:Math.ceil(n*.5)} 词，正确率达到 90% 通过。熟悉词也参与；安排日期当天开放。`:'请填写有效范围'};lib.onchange=()=>{from.value='1';to.value=String(Math.min(100,c.libraries.find(x=>x.id===lib.value).count));update()};from.oninput=to.oninput=update;update();const save=E('button','发布单词测试');save.type='submit';form.append(info,save);d.append(form);let lastKey='',id;
 form.onsubmit=async e=>{e.preventDefault();const payload={cohort:cohort.value,library:lib.value,date:date.value,start:Number(from.value),end:Number(to.value)};const key=JSON.stringify(payload);if(key!==lastKey){id=crypto.randomUUID();lastKey=key}save.disabled=true;message.textContent='正在发布…';try{await api('/rest/v1/rpc/rw_weekly','POST',{p_action:'publish_test',p_payload:{...payload,id}});message.textContent='已发布，已加入该班本周目标及安排日期的任务。';save.textContent='已发布';for(const x of form.querySelectorAll('input,select'))x.disabled=true}catch(e){message.textContent=e.message;save.disabled=false}};
 }catch(e){message.textContent=e.message}
}
