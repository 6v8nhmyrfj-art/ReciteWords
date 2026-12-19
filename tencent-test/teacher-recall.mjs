import {backendConfig} from './backend-config.mjs?v=recall-1216';
import {matchesRecall,recallPrompt,RECALL_GRADE_VERSION} from './recall-match.mjs?v=meaning-1219-v2';
import {startLocalSpeech} from './recall-speech.mjs?v=desk-mic-1217';

// Teacher and free practice use snapshots. Only a scheduled student task writes answers.
import {recallSource,rangeTemplate} from './recall-source.mjs?v=recall-range-1216';
const template=`
<main><header><button id="leave">‹ 概览</button><b>生词口答</b><button id="choose">全部分组 ›</button></header>
<button id="who"></button>
<div id="setup">
<div id="roster"><label>班级<select id="groupSelect"></select></label><label>学生<select id="studentSelect"></select></label></div>
${rangeTemplate}
<div id="quiz" hidden>
<nav><button id="cn">看中文 · 说英文</button><button id="en">看英文 · 说中文</button></nav>
<section><div class="row"><b id="group"></b><small id="count"></small></div><div id="bars"></div>
<div id="practice"><div class="face"><span id="prompt"></span><strong id="word"></strong><small id="pos"></small></div>
<div id="entry"><form id="form"><input id="input" autocorrect="off" aria-label="口答内容" enterkeyhint="send" autocomplete="off" spellcheck="false" autocapitalize="off" maxlength="500"><button class="blue" id="send">提交</button></form>
<div id="success" hidden role="status"></div><div id="hint" class="tip" role="status"></div>
<button id="mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0014 0m-7 7v5m-4 0h8"/></svg><span id="micText">本机录音</span></button>
<div class="bottom"><button id="skip">想不起来</button></div></div>
<div id="result" hidden><div id="feedback" role="status"><div id="message"></div><b id="answer"></b></div><button id="advance" class="blue">下一题</button></div></div>
<div id="end" hidden><h2 id="headline"></h2><p id="stats"></p><div id="errors"></div><button id="retry">只练错词</button><button id="again">重练本组</button><button id="next" class="blue">下一组</button></div>
</section>
<div class="summary"><span><span id="scope">本周已练</span><b id="week"></b></span><span>答对<b class="green" id="right"></b></span><span>待巩固<b class="orange" id="wrong"></b></span></div>
<div class="note" id="trial">教师试练 · 关闭后不保存</div></div>
<dialog id="permission"><h2>启用本机录音</h2><p>浏览器支持时使用设备自带的离线识别。否则首次下载本地语音包，英文约 40 MB，中文约 42 MB，建议使用 Wi-Fi。</p><p>语音包就绪后点开始录音并允许使用麦克风，说完点结束。识别文字可以修改，提交后才判分。录音不上传。</p><div class="row"><button id="keyboard">用键盘</button><button class="blue" id="enable">继续</button></div></dialog>
<dialog id="dialog"><div class="row"><b id="caption"></b><button id="closeDialog">关闭</button></div><div id="groups"></div><small>每组 10 词，最后一组按实际数量练习。两个方向分别记录。</small></dialog></main>
`;
const languages=['en-US','zh-CN'];
const studentDir=languages.indexOf('zh-CN');
export const studentRecall=api=>openRecall(api,null);
export async function teacherRecall(api,members,groups){
 const tests=await api('/rest/v1/rpc/rw_test_roster','POST',{});
 return openRecall(api,{members,groups,tests});
}
export async function taskRecall(api,item,active,refresh){
 if(api.readOnly||document.getElementById('teacher-recall'))return;
 const call=(p_action,p={})=>api('/rest/v1/rpc/rw_recall_task','POST',{p_action,p:{task:item.id,...p,direction:'en-zh'}});
 const {words,direction}=await call('open');
 if(direction!=='en-zh')throw Error('口答方向尚未更新，请刷新后再试。');
 if(!active())return;
 if(!words?.length)throw Error('本次暂无口答内容');
 return openRecall(api,null,{item,words,call,active,refresh})
}
async function openRecall(api,teacher,assignment=null){
 if(document.getElementById('teacher-recall'))return;
 const host=document.createElement('div'),root=host.attachShadow({mode:'open'});
 host.id='teacher-recall';host.dataset.gradingVersion=RECALL_GRADE_VERSION;
 host.setAttribute('role','dialog');host.setAttribute('aria-label','生词口答');
 host.setAttribute('aria-modal','true');
 const style=document.createElement('link');
 style.rel='stylesheet';style.href='./teacher-recall.css?v=desk-mic-1217';
 root.innerHTML=template;
 let saving=false,pending=null;
 const previous=document.activeElement,main=teacher?document.getElementById('teacher-main'):document.querySelector('main'),overflow=document.body.style.overflow;
 host.hidden=true;root.prepend(style);
 const styled=new Promise((resolve,reject)=>{style.onload=resolve;style.onerror=()=>reject(Error('口答界面加载失败，请刷新重试'))});
 document.body.append(host);
 try{await styled}catch(e){host.remove();throw e}
 if(assignment&&!assignment.active()){host.remove();return}
 host.hidden=false;
 if(main)main.inert=true;
 document.body.style.overflow='hidden';
 const $=id=>root.getElementById(id),life=new AbortController();
 let dir=0,g=0,composing=false,timer,sets,data=[],session,capture=null,keyboardMode=true;
 const consent=new Set(),classBox=$('groupSelect'),studentBox=$('studentSelect'),field=$('input');
 const modelBase=new URL(backendConfig.localSpeechPath,backendConfig.baseUrl).href;
 function exit(){
  if(saving||life.signal.aborted)return;
  clearTimeout(timer);cancelMic();life.abort();host.remove();
  if(main)main.inert=false;
  document.body.style.overflow=overflow;
  if(previous?.isConnected)previous.focus({preventScroll:true});
  assignment?.refresh()
 }
 $('leave').onclick=()=>{if(assignment||$('quiz').hidden)exit();else setup()};
 $('roster').hidden=!teacher;
 $('setup').querySelector('.note').textContent=teacher?'教师试练 · 不发布任务，不计入成绩':'自主练习 · 不计入作业成绩';
 if(!teacher){
  $('quiz').querySelector('nav').hidden=true;
  $('trial').textContent='自主练习 · 关闭后不保存';
  $('setup').querySelector('.dirnote').textContent='看英文，说中文 · 每组 10 词';
  $('permission').querySelector('p').textContent='优先在本机识别中文。若需下载中文语音包，约 42 MB，建议使用 Wi-Fi。';
 }
 root.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.isComposing||root.querySelector('dialog[open]'))return;
  e.preventDefault();
  if(capture)cancelMic();else if(!assignment&&!$('quiz').hidden)setup();else exit()
 });
 function setup(){
  clearTimeout(timer);cancelMic();
  $('who').hidden=$('choose').hidden=$('quiz').hidden=true;
  $('setup').hidden=false;host.scrollTop=0;
  $('leave').textContent=teacher?'‹ 概览':'‹ 词库';
  if(session)source.refresh();
  if(teacher)classBox.focus({preventScroll:true});
 }
 $('who').onclick=setup;
 const source=assignment?null:recallSource({$,api,teacher,signal:life.signal,launch});
 function initRoster({members,groups,tests}){
 const roster=groups.map(group=>({
  group,students:[
   ...(tests.groups.find(t=>t.cohort===group)?.students||[]).map(m=>({id:m.id,name:'测试学生 · '+m.name})),
   ...members.filter(m=>(m.cohort||'待分班')===group).map(m=>({id:m.user_id,name:m.display_name})).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'))
  ]
 })).filter(c=>c.students.length);
 classBox.replaceChildren(...roster.map(c=>new Option(c.group,c.group)));
 classBox.onchange=()=>{
  studentBox.replaceChildren(...(roster[classBox.selectedIndex]?.students||[]).map(m=>new Option(m.name,m.id)));
  source.change(studentBox.value)
 };
 studentBox.onchange=()=>source.change(studentBox.value);
 classBox.onchange();
 }
 function launch(words,run,description,byBook){
  session=run;data=words;
  sets=run.sets??=languages.map(()=>Array.from({length:Math.ceil(data.length/10)},(_,j)=>{
   const ids=data.slice(j*10,j*10+10).map((_,i)=>i+10*j);
   return {ids,queue:ids,at:0,status:{},draft:'',feedback:null}
  }));
  keyboardMode=true;dir=teacher?run.dir:studentDir;g=run.groups[dir];
  $('scope').textContent=byBook?'本次已练':'本周已练';
  $('who').textContent=(teacher?studentBox.selectedOptions[0].textContent+' · ':'')+description+'　更换 ›';
  $('leave').textContent='‹ 选词';
  $('who').hidden=$('choose').hidden=$('quiz').hidden=false;
  if(assignment){
   $('leave').textContent='‹ 任务';
   $('who').hidden=$('choose').hidden=$('quiz').querySelector('nav').hidden=$('again').hidden=true;
   root.querySelector('header b').textContent=assignment.item.title;
   $('scope').textContent='本次已练';
   $('trial').textContent='进度自动保存 · 错词在本组末尾重练';
   for(const group of sets[dir]){
    for(const i of group.ids)if(typeof data[i].passed==='boolean')group.status[i]=data[i].passed;
    const unseen=group.ids.filter(i=>data[i].passed==null);
    // Resume unfinished groups, without replaying passed items.
    group.queue=unseen.length?group.ids:bad(group);group.retrying=!unseen.length;
    group.at=unseen.length?group.ids.length-unseen.length:0;
    if(unseen.length)group.queue=[...group.ids.filter(i=>data[i].passed!=null),...unseen];
   }
   g=sets[dir].findIndex(s=>s.at<s.queue.length);
   if(g<0){exit();return}
  }
  $('setup').hidden=true;host.scrollTop=0;paint()
 }
 const state=()=>sets[dir][g],bad=s=>s.ids.filter(i=>s.status[i]===false);
 const label=()=>dir?'中文':'英文';
 function fit(){
  const v=window.visualViewport;if(v&&v.scale>1.05)return;
  const height=Math.round(v?.height||innerHeight);
  host.style.setProperty('--view',height+'px');
  host.classList.toggle('compact',height<=615);
  host.classList.toggle('tiny',height<360)
 }
 window.visualViewport?.addEventListener('resize',fit,{signal:life.signal});
 window.addEventListener('resize',fit,{signal:life.signal});
 window.addEventListener('pagehide',()=>cancelMic(),{signal:life.signal});
 fit();
 function aim(){
  if(!saving&&!$('dialog').open&&!$('permission').open&&!$('practice').hidden&&!$('entry').hidden&&root.activeElement!==field)
   field.focus({preventScroll:true});
 }
 function micUI(mode='idle',status=''){
  $('mic').dataset.mode=mode;
  $('micText').textContent=({idle:'本机录音 · 说'+label(),loading:'取消准备',listening:'结束录音',waiting:'取消识别'})[mode];
  $('hint').textContent=status||'也可用键盘麦克风或直接打字';
  field.disabled=mode!=='idle';
  $('send').disabled=field.disabled||!field.value.trim()||composing;
  $('skip').disabled=field.disabled;
 }
 function cancelMic(){
  const c=capture;capture=null;c?.abort();if(!pending)micUI()
 }
 async function record(){
  field.blur();composing=false;keyboardMode=false;$('success').hidden=true;
  const controller=new AbortController();capture=controller;
  const valid=()=>controller===capture&&!life.signal.aborted;
  const finish=(text,status)=>{
   if(!valid())return;
   capture=null;
   if(text){field.value=text;state().draft=text}
   micUI('idle',status);
  };
  micUI('loading','正在准备…');
  try{
   const handle=await startLocalSpeech({lang:languages[dir],signal:controller.signal,modelBase,
    onStatus:msg=>{if(valid())$('hint').textContent=msg},
    onReady:msg=>{if(valid()){finish('',msg);$('micText').textContent='开始录音 · 说'+label()}},
    onText:text=>finish(text,'请核对文字，可修改或重新录音'),
    onError:msg=>finish('',msg)
   });
   if(!valid())return;
   if(!handle)return finish('','请重试或使用键盘');
   controller.handle=handle;
   micUI('listening','正在听，请说'+label()+'…');
  }catch{controller.abort();finish('','无法启用本机录音，请使用键盘。')}
 }
 // Keep the focused keyboard from collapsing and moving the tap target
 // before click is delivered. Blur only when recording actually starts.
 $('mic').onpointerdown=e=>{if(root.activeElement===field&&e.button===0)e.preventDefault()};
 $('mic').onmousedown=e=>e.preventDefault();
 $('mic').onclick=()=>{
  if(saving||pending)return;
  if(capture?.handle&&$('mic').dataset.mode==='listening'){
   micUI('waiting','正在本机识别…');capture.handle.stop();return
  }
  if(capture){cancelMic();return}
  if(!consent.has(dir)){$('permission').showModal();return}
  record()
 };
 $('enable').onclick=()=>{consent.add(dir);$('permission').close();record()};
 $('keyboard').onclick=()=>{$('permission').close();keyboardMode=true;aim()};
 function paint(){
  session.dir=dir;session.groups[dir]=g;
  clearTimeout(timer);cancelMic();$('success').hidden=true;composing=false;
  const s=state(),n=s.queue.length,done=s.at>=n,i=s.queue[s.at],a=sets[dir].flatMap(x=>Object.values(x.status));
  $('week').textContent=a.length+' / '+data.length;$('right').textContent=a.filter(Boolean).length;$('wrong').textContent=a.filter(v=>!v).length;
  $('cn').className=dir?'':'on';$('en').className=dir?'on':'';
  $('group').textContent='第 '+(g+1)+' / '+sets[dir].length+' 组'+(s.queue.length===s.ids.length&&!s.retrying?'':' · 错词回练');
  $('count').textContent='第 '+Math.min(s.at+1,n)+' / '+n+' 词';
  $('bars').innerHTML=s.queue.map((j,k)=>'<i class="'+(k===s.at&&!s.feedback?'now':k>s.at?'':s.status[j]?'yes':'no')+'"></i>').join('');
  $('practice').hidden=done;$('end').hidden=!done;
  if(done){
   field.blur();const misses=bad(s);$('headline').textContent=misses.length?'本组已练完':'本组全部答对';
   $('stats').textContent='已答对 '+(s.ids.length-misses.length)+' / '+s.ids.length+' 词 · 待巩固 '+misses.length+' 词';
   $('errors').replaceChildren(...misses.map(j=>{
    const row=document.createElement('div'),en=document.createElement('b');
    row.className='row';en.textContent=data[j].en;row.append(en,data[j].zh);return row
   }));
   $('retry').hidden=!misses.length;
   $('next').hidden=!!assignment&&misses.length>0;
   $('next').textContent=g===sets[dir].length-1?'查看分组进度':'下一组';
   if(assignment){
    const remaining=sets[dir].some(group=>group.at<group.queue.length);
    $('next').textContent=remaining?'下一组':'完成并返回';
    if(!remaining&&!misses.length){$('headline').textContent='本次口答已完成';$('stats').textContent=data.length+' 词全部过关 · 已保存'}
   }
   return
  }
  const word=data[i],prompt=recallPrompt(word,languages[dir]);
  $('word').textContent=prompt;$('word').classList.toggle('long',prompt.length>(dir?14:8));
  $('pos').textContent=word.pos||'';$('prompt').textContent='请说出'+(dir?'中文意思':'英文');
  field.lang=languages[dir];field.value=s.draft;field.setAttribute('aria-label',label()+'答案');micUI();
  $('entry').hidden=!!s.feedback;$('result').hidden=!s.feedback;
  if(!s.feedback){if(keyboardMode)aim();return}
  $('message').textContent=s.feedback.text?'你的回答「'+s.feedback.text+'」 · 待巩固':'已加入待巩固';
  $('answer').textContent=dir?word.zh:word.en;
  $('advance').textContent=s.at+1===n?'查看本组结果':'下一题';
  $('advance').focus({preventScroll:true});
 }
 async function check(text){
  const s=state(),i=s.queue[s.at];if(i===undefined||s.feedback||capture||composing||saving)return;
  let ok;
  if(assignment){
   // Keep the same request id on a lost acknowledgement, including for skips.
   pending??={id:crypto.randomUUID(),idx:i,answer:text};text=pending.answer;
   saving=true;field.readOnly=true;
   $('success').hidden=true;
   $('leave').disabled=$('send').disabled=$('mic').disabled=$('skip').disabled=true;
   $('hint').textContent='正在保存…';
   try{
    const res=await assignment.call('answer',pending);
    if(typeof res?.ok!=='boolean')throw Error('没有收到保存确认');
    ok=res.ok;pending=null;
   }catch(err){
    $('hint').textContent=(err.message||'保存未确认')+' 可重试或返回后续答。';
    $('send').textContent='重试';$('send').disabled=false;
    return
   }finally{
    saving=false;$('leave').disabled=false;
    if(!pending){
     field.readOnly=false;$('send').textContent='提交';$('mic').disabled=$('skip').disabled=false;
    }
   }
  }else ok=matchesRecall(data[i],languages[dir],text);
  s.status[i]=ok;s.draft='';
  if(!ok){s.feedback={text};paint();return}
  s.at++;paint();
  if(s.at<s.queue.length){
   $('success').textContent='✓ '+(dir?data[i].zh:data[i].en)+' · 答对了';
   $('success').hidden=false;
   timer=setTimeout(()=>$('success').hidden=true,1250)
  }
 }
 field.onfocus=()=>{keyboardMode=true};
 field.oncompositionstart=()=>composing=true;
 field.oncompositionend=()=>{composing=false;field.oninput()};
 field.oninput=()=>{
  const s=state();if(capture||saving||pending||s.feedback||s.at>=s.queue.length)return;
  s.draft=field.value;micUI();$('success').hidden=true
 };
 field.onkeydown=e=>{
  if(e.key!=='Enter'||e.isComposing||composing||e.keyCode===229)return;
  e.preventDefault();if(!e.repeat&&!$('send').disabled)check(field.value)
 };
 $('send').onpointerdown=e=>{if(root.activeElement===field&&e.button===0)e.preventDefault()};
 $('send').onmousedown=e=>e.preventDefault();
 $('form').onsubmit=e=>{e.preventDefault();if(!$('send').disabled)check(field.value)};
 $('advance').onclick=()=>{const s=state();if(!s.feedback)return;s.at++;s.feedback=null;paint()};
 $('skip').onclick=()=>check('');
 if(teacher)$('cn').onclick=()=>{dir=0;g=session.groups[0];paint()};$('en').onclick=()=>{dir=1;g=session.groups[1];paint()};
 $('choose').onclick=()=>{
  cancelMic();clearTimeout(timer);
  $('caption').textContent=(dir?'英译中':'中译英')+' · '+data.length+' 词';
  $('groups').replaceChildren(...sets[dir].map((s,k)=>{
   const b=document.createElement('button');
   b.textContent='第 '+(k+1)+' 组 · 已练 '+Object.keys(s.status).length+'/'+s.ids.length+' · 待巩固 '+bad(s).length+' ›';
   b.onclick=()=>{g=k;closeGroups()};return b
  }));$('dialog').showModal()
 };
 function closeGroups(){$('dialog').close();paint()}
 $('closeDialog').onclick=closeGroups;
 $('dialog').oncancel=e=>{e.preventDefault();closeGroups()};
 $('next').onclick=()=>{
  if(assignment){
   const next=sets[dir].findIndex(group=>group.at<group.queue.length);
   if(next<0)return exit();
   g=next;paint();return
  }
  if(g+1<sets[dir].length){g++;paint()}else $('choose').click()};
 function reset(all){const s=state();s.queue=all?s.ids:bad(s);s.retrying=!all;s.at=0;s.draft='';s.feedback=null;if(all)s.status={};paint()}
 $('retry').onclick=()=>reset(false);$('again').onclick=()=>reset(true);
 if(assignment)launch(assignment.words,{dir:studentDir,groups:[0,0]},assignment.item.title,false);
 else{setup();if(teacher)initRoster(teacher);else source.change(null)}
}
