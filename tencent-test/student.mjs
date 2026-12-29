import {icon,brandMarkup,panel} from './student-mobile.mjs?v=profile-1217';
import {screeningPhonetic} from './screening-phonetics.mjs';
import {prepareFeedbackSound as prepareChime,correctChime} from './media-playback.mjs?v=media-volume-1213';
import {shortBookTitle} from './book-label.mjs?v=exam-pack-1213';
import {speak,audible,quiet} from './reading-audio.mjs?v=media-volume-1213';
import {example,choices,norm,partOfSpeech} from './word-context.mjs?v=books-periods-20261106';
export async function student(api,me,member,basic,logout){
const link=document.createElement('link');link.rel='stylesheet';link.href='./student.css?v=sunday-1220';document.head.append(link);const mobile=link.cloneNode();mobile.href='./student-mobile.css?v=profile-1217';document.head.append(mobile);
const E=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const header=E('header'),app=E('main'),nav=E('nav'),msg=E('p');msg.setAttribute('role','status');const logo=E('img');logo.src='./assets/brand/logo-s-blue.svg';logo.alt='S 品牌标志';logo.width=36;logo.height=29;header.append(logo,E('strong','盛老师词汇训练'),E('small',member.display_name));document.body.replaceChildren(header,msg,app,nav);
let known=[],tasks=[],progress=[],due=[],tab=0,version=0,loadedDay='';
const tabs=['班级任务','自主学习','测单词','我的'];
function button(text,fn,cls='soft'){const b=E('button',text,cls);b.onclick=async()=>{b.disabled=true;msg.textContent='';try{await fn()}catch(e){msg.textContent=e.message}finally{b.disabled=false}};return b}
function row(name,detail,fn){const b=button('',fn,'row'),s=E('span');s.append(E('strong',name),E('small',detail));b.append(E('em','Aa'),s,E('b','›'));return b}
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
async function refresh(i=tab){
 loadedDay=day();const jobs=[];
 if(i===1||i===3)jobs.push(api('/rest/v1/rw_review_cards?select=word,meaning,due_at&student=eq.'+me.id+'&due_at=lte.now&order=due_at.asc&limit=1000').then(x=>due=x));
 if(i===1)jobs.push(refreshKnown());
 await Promise.all(jobs)
}
async function refreshKnown(){known=await api('/rest/v1/rw_known_checks?select=word,meaning,due_at,state&student=eq.'+me.id+'&order=due_at.asc&limit=1000')}
const countWords=t=>t.word_count??t.words?.length??0;
const pending=t=>Array.from({length:countWords(t)},(_,i)=>i).filter(i=>!progress.some(r=>r.task_id===t.id&&r.word_index===i));
async function home(i){
 document.body.classList.remove('study-focus','weekly-page');quiet();const stamp=++version;tab=i;
 const active=()=>stamp===version;
 document.body.classList.toggle('sh-mode',i!==0);
 header.className=i?'sh-phone':'';nav.className=i?'sh-dock':'';
 if(i)header.innerHTML='<div class="sh-logo">'+brandMarkup+'</div>';
 else header.replaceChildren(logo,E('strong','盛老师词汇训练'),E('small',member.display_name));
 nav.replaceChildren(...tabs.map((label,k)=>{
  const b=button('',()=>home(k),k===i?'on':'');
  if(i){b.innerHTML=icon(['home','open','write','me'][k],22);b.append(label);if(k===i)b.setAttribute('aria-current','page')}
  else b.append(E('span',['⌂','▤','✎','○'][k]),E('small',label));
  return b
 }));
 const heading=i?[]:[E('h1',tabs[i])];
 app.replaceChildren(...heading,E('p','加载中…'));window.scrollTo(0,0);
 try{
  await api.flushPending?.();if(!active())return;await refresh(i);if(!active())return;
  if(!i)app.replaceChildren(...heading,button('刷新',()=>{api.invalidate?.();return home(i)},'back'));
  if(i===0){const {weeklyStudent}=await import('./weekly.mjs?v=labqty50');if(stamp!==version)return;try{await weeklyStudent({studentName:member.display_name,api,app,button,active:()=>stamp===version,refresh:()=>home(0),start})}catch(e){if(stamp===version){app.replaceChildren(E('h1','班级任务'),E('p',e.message),button('重试加载',()=>home(0)))}};}

  if(i===0)return;
  const review=()=>{if(!due.length){const {body}=panel('待巩固词汇');body.textContent='今天的到期词已清。';return}
   return start({title:'到期复习',words:due.slice(0,20).map(r=>({en:r.word,zh:r.meaning}))},'review')};
  const common={exam:async(history=false)=>{
   const {examSheet}=await import('./exam-sheet.mjs');
   if(active())examSheet({api,accountId:me.id,preferredGrade:member.cohort,history})
  },api,app,E,button,row,active,preferredGrade:member.cohort?.match(/[七八九]年级/)?.[0]};
  async function shelfPage(pickTest){
   const {shelf}=await import('./student-shelf.mjs?v=screen50-1222b');if(!active())return;
   const checks=known.filter(x=>x.state!=='relearn'&&Date.parse(x.due_at)<=Date.now()).length;
   return shelf({...common,start,basic,due,review,checks,check:()=>start({title:'熟词抽查',words:[]},'check'),pickTest,backToQuiz:()=>home(2),backToShelf:()=>home(1)})
  }
  function classRecords(){return import('./class-progress.mjs?v=class-modes-20261129').then(({classProgress})=>{
   if(active())classProgress(api,panel('课堂过关记录').body,me.id)
  })}
  if(i===1)await shelfPage(false);
  if(i===2){
   const {masteryBooks}=await import('./mastery.mjs?v=exam95a');if(!active())return;
   await masteryBooks({...common,start:t=>start({...t,words:[]},'quiz'),classRecords,selfTest:()=>shelfPage(true),
    classroom:async()=>{const {classroom}=await import('./classroom.mjs?v=exam-pack-1213');if(active())await classroom(api)}});
  }
  if(i===3){
   const {profile}=await import('./student-tools.mjs?v=labqty50');if(!active())return;
   await profile({...common,me,member,due,logout,review,classRecords,books:()=>home(1)})
  }
 }catch(e){if(active()){app.replaceChildren(...heading,E('p',e.message),button('重试加载 / 保存',()=>{api.invalidate?.();return home(i)},'primary'),button('退出登录',logout));msg.textContent=''}}
}
function feedback(b,ok){
 b.dataset.feedback=ok?'correct':'incorrect';b.setAttribute('aria-label',(ok?'答对：':'答错：')+b.textContent);
 b.style.background=ok?'#d8f5df':'#ffe1df';b.style.color=ok?'#145c30':'#912822';b.style.borderColor=ok?'#339557':'#cd5047';b.style.opacity='1';
 if(ok)correctChime();
 if(!ok&&!matchMedia('(prefers-reduced-motion: reduce)').matches)b.animate?.([{transform:'translateX(0)'},{transform:'translateX(-5px)'},{transform:'translateX(5px)'},{transform:'translateX(0)'}],{duration:260});
}
function mix(items){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
async function start(t,mode,groupConfig){if(api.readOnly)throw Error('当前为只读查看，请使用测试学生试做任务。');if(day()!==loadedDay)return home(tab);document.body.classList.add('study-focus');window.scrollTo(0,0);const stamp=groupConfig?.stamp??++version,key='rw-study:'+me.id+':'+(t.id||'basic');if(mode==='quiz'){const {assessment}=await import('./mastery.mjs?v=profile-1217');if(stamp!==version)return;return assessment({t,me,basic,app,E,button,mix,api,prepareChime,feedback,active:()=>stamp===version,back:()=>home(tab)});}if(!groupConfig){await refreshKnown();if(!t.words)t=await api.loadBook(t.kind||'task',t);if(stamp!==version)return}let list=t.words.map((_,i)=>i);if(!groupConfig&&(mode==='task'||mode==='self')){const {groupStudy}=await import('./group-study.mjs?v=media-volume-1213');if(stamp!==version)return;return groupStudy({t,basic,mode,api,me,app,E,button,mix,active:()=>stamp===version,back:()=>home(tab),prepareChime,feedback,learn:(book,config)=>start(book,mode,{...config,stamp})});}
if(mode==='task'&&!groupConfig)list=pending(t);if(mode==='self'&&!groupConfig){const n=Number(localStorage.getItem(key))||0;let queue;try{queue=JSON.parse(localStorage.getItem(key+':queue'))}catch{}if(Array.isArray(queue)&&queue.length&&queue.every(x=>Number.isInteger(x)&&x>=0&&x<t.words.length))list=queue;else if(n>0&&n<list.length)list=list.slice(n)}
if(groupConfig)list=[...groupConfig.list];
if(mode==='self'&&!groupConfig)list=list.filter(k=>!known.some(x=>x.word===norm(t.words[k].en)&&x.state!=='relearn'));
const total=list.length;let correct=0,tries=0,skipped=0;
const check=known.find(x=>x.state!=='relearn'&&Date.parse(x.due_at)<=Date.now());
if(check && mode!=='relearn' && mode!=='quiz'){
 const card=E('section',null,'card'),w={en:check.word,zh:check.meaning};app.replaceChildren(E('h1','熟词抽查'),card);
 card.append(E('small','之前斩过的词 · 独立回忆'),audible(w.en,'word'),E('small',partOfSpeech(tasks.flatMap(t=>t.words||[]).find(x=>norm(x.en)===norm(w.en))||w)),E('p','选择中文意思'));speak([w.en]);
 let id=crypto.randomUUID(),choice=null,locked=false;
 for(const opt of [...choices(w,[...t.words,...basic.words],mix),{en:'',zh:'想不起来'}]){const option=button(opt.zh,async()=>{
  if(locked)return;locked=true;prepareChime();choice??=opt;
  try{const ok=await api('/rest/v1/rpc/rw_check_familiar','POST',{p_id:id,p_word:w.en,p_choice:choice.en});
  if(stamp!==version)return;
  feedback(option,ok);await new Promise(resolve=>setTimeout(resolve,180));if(stamp!==version)return;
  if(!ok){await refresh();if(stamp!==version)return;return start({title:'重新学习',words:[w]},'relearn')}
  known=known.filter(x=>x!==check);if(mode==='check')return home(tab);draw()
  }catch(e){locked=false;throw e}
 },'option');card.append(option)}return
}

function draw(){if(stamp!==version)return;quiet();app.replaceChildren(button('‹ '+tabs[tab],()=>home(tab),'back'),E('h1',shortBookTitle(t)));const card=E('section',null,'card');app.append(card);if(!list.length){if(groupConfig)return groupConfig.done();if(mode==='self'){localStorage.removeItem(key);localStorage.removeItem(key+':queue')}card.append(E('h2',mode==='task'&&!skipped?'今日任务已打卡':skipped?'本轮学习结束':'本轮完成'),E('p','作答 '+tries+' 次 · 答对 '+correct+' 次'+(skipped?' · 跳过 '+skipped+' 词，未计打卡':'')),button('返回'+tabs[tab],()=>home(tab),'primary'));return}
const index=list[0],w=t.words[index],context=example(w)||example(tasks.flatMap(x=>x.words||[]).find(x=>norm(x.en)===norm(w.en)&&example(x))||w);
card.append(E('small','第 '+(total-list.length+1)+' / '+total+' 词'),audible(w.en,'word'),E('small',partOfSpeech({...tasks.flatMap(t=>t.words||[]).find(x=>norm(x.en)===norm(w.en)),...w})));const ipa=screeningPhonetic(w);if(ipa)card.append(E('small',ipa));speak([w.en]);
const supplied=context?.en;
const target=norm(w.en);
const sentence=supplied&&(' '+norm(supplied).replace(/[^a-z0-9'-]+/g,' ')+' ').includes(' '+target+' ')?supplied:'Can you spell “'+w.en+'”?';
if(supplied&&(mode!=='review'||known.some(x=>x.word===target&&x.state==='relearn')))card.append(audible(sentence));
card.append(E('p','选择正确的中文意思'));
let busy=false,pendingChoice=null,requestId=null;
const options=choices(w,[...t.words,...basic.words],mix);
const hint=E('p');hint.setAttribute('role','status');
for(const choice of options){
 const option=button(choice.zh,async()=>{
  if(busy||stamp!==version)return;
  if(day()!==loadedDay)return home(tab);
  prepareChime();if(!pendingChoice&&norm(choice.en)!==target)speak([w.en,sentence]);
  busy=true;pendingChoice??=choice;requestId??=crypto.randomUUID();
  const buttons=[...card.querySelectorAll('.option')];buttons.forEach(b=>b.disabled=true);
  const began=performance.now(),predicted=norm(pendingChoice.en)===target;feedback(option,predicted);hint.textContent='正在保存…';
  try{
   const ok=await api('/rest/v1/rpc/rw_practice','POST',{p_id:requestId,p_mode:groupConfig?'self':mode==='relearn'?'review':mode,p_task:groupConfig?groupConfig.refs[index].task:t.id||null,p_index:groupConfig?groupConfig.refs[index].index:index,p_word:norm(w.en),p_choice:pendingChoice.en});
   if(stamp!==version)return;
   if(ok!==predicted)feedback(option,ok);hint.textContent='已保存';tries++;requestId=null;pendingChoice=null;
   if(!ok){card.querySelector('button.back')?.remove();hint.textContent=(sentence===supplied&&context?.zh?context.zh+' ':'')+w.en+' 的意思是「'+w.zh+'」。再选一次。';buttons.forEach(b=>b.disabled=false);return}
   correct++;list.shift();groupConfig?.update(list);
   if(mode==='self'&&!groupConfig){localStorage.setItem(key+':queue',JSON.stringify(list));localStorage.setItem(key,String(list[0]??0))}
   await new Promise(resolve=>setTimeout(resolve,Math.max(0,180-(performance.now()-began))));draw();
  }catch(error){hint.textContent='尚未保存，请点刚才的选项重试。';buttons.forEach(b=>b.disabled=b!==option);throw error}
  finally{busy=false}
 },'option');card.append(option)
}
card.append(hint);

}
draw()}
try{await home(0)}catch(e){msg.textContent=e.message;app.append(button('重新加载',()=>home(tab)))}
}

