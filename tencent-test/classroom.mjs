import {muted} from './test-sound.mjs';
import {shortBookTitle,bookDescription,shortInstructions} from './book-label.mjs?v=compact-labels-20261129';
import {oralAnswer} from './oral-answer.mjs?v=oral-text-20261122';
import {speak,quiet,audible} from './reading-audio.mjs';
import {partOfSpeech,example,norm as wordNorm} from './word-context.mjs?v=books-periods-20261106';
import {backendConfig} from './backend-config.mjs?v=oral-text-20261122';
const modeName=m=>({reading:'巩固复习 · 英译中',writing:'巩固复习 · 中译英',learning:'词汇学习 · 意思＋发音',transform:'单词变形'})[m]||m;
const norm=s=>wordNorm(s).replace(/[’‘]/g,"'");
const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
export function selectClassWords(goal,passes,size,from,to){
 const all=Array.from({length:goal.end-goal.start+1},(_,i)=>goal.start+i),done=new Set(passes.map(x=>x.index));
 if(size==='custom'){
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<goal.start||to>goal.end||to-from+1<1)return {error:'自选范围至少 1 个，且须在老师指定范围内',selected:[],pending:[]};
  const selected=all.filter(i=>i>=from&&i<=to);return {selected,pending:selected.filter(i=>!done.has(i))};
 }
 const selected=all.filter(i=>!done.has(i)).slice(0,Number(size));return {selected,pending:selected};
}
export const classroomSampleSize=n=>n<10?n:Math.ceil(n/2);
export async function classroom(api,options={}){
 if(document.querySelector('.cr-root'))return;
 if(!document.querySelector('#classroom-css')){const l=E('link');l.id='classroom-css';l.rel='stylesheet';l.href='./classroom.css?v=class-modes-20261129';document.head.append(l)}
 const root=E('div',null,'cr-root'),main=E('div',null,'cr-main');root.setAttribute('role','dialog');root.setAttribute('aria-label','课堂过关');root.setAttribute('aria-modal','true');root.append(main);document.body.append(root);
 const oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';const focused=document.activeElement;
 let catalog,teacher=false,cohort='',student='',library='',goal,detail,mode='reading',size='10',from=1,to=10,seq=0,closed=false,working=false;
 let session=null,run=null,storageKey='',audio,notice,oralWidget;
 const disposeOral=()=>{oralWidget?.dispose();oralWidget=null};
 const rpc=(action,p={})=>api('/rest/v1/rpc/rw_classroom','POST',{p_action:action,p_payload:p});
 const btn=(text,fn,cls='cr-soft')=>{const b=E('button',text,cls);b.type='button';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn()}catch(e){showError(e)}finally{if(b.isConnected)b.disabled=false}};return b};
 function showError(e){if(closed)return;if(notice?.isConnected)notice.textContent=e.message||String(e);else main.append(E('p',e.message||String(e),'cr-error'))}
 function close(){disposeOral();closed=true;seq++;quiet();root.remove();document.body.style.overflow=oldOverflow;focused?.focus?.();Promise.resolve(options.onClose?.()).catch(()=>{})}
 function top(title,back=close){const t=E('div',null,'cr-top');t.append(btn('‹ 返回',back,'cr-link'),E('strong',title));return t}
 function status(){notice=E('p',null,'cr-status');notice.setAttribute('role','status');return notice}
 function persist(){try{localStorage.setItem(storageKey,JSON.stringify(run))}catch{throw Error('本机无法保存测试进度，请释放存储空间后重试；已确认的云端过关不会丢失。')}}
 function forget(){try{localStorage.removeItem(storageKey)}catch{}run=null;session=null}
 function feedback(b,ok){b.classList.add(ok?'cr-correct':'cr-wrong');if(!ok)b.classList.add('cr-shake');else if(!muted()&&audio?.state==='running'){const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.connect(g);g.connect(audio.destination);o.frequency.value=880;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.09,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+.22);o.start();o.stop(t+.23)}}
 function chime(){try{const C=window.AudioContext||window.webkitAudioContext;if(C){audio??=new C();audio.resume().catch(()=>{})}}catch{}}
 async function init(){main.replaceChildren(top('课堂过关'),E('p','正在加载课堂数据…'));catalog=await rpc('catalog');if(closed)return;teacher=catalog.role==='teacher';storageKey='rw-classroom-v1:'+backendConfig.environment+':'+catalog.member.user_id+(options.weeklyItem?':weekly:'+options.weeklyItem:'')+(options.screeningKey?':screen:'+options.screeningKey:'');
  try{run=JSON.parse(localStorage.getItem(storageKey));if(!run?.session)run=null}catch{run=null}
  if(options.weeklyItem){if(run){await resumeRun();return}session=await api('/rest/v1/rpc/rw_weekly','POST',{p_action:'begin',p_payload:{id:crypto.randomUUID(),item:options.weeklyItem}});run={session:session.id,offset:session.next_offset,answers:[],pending:null,result:null,title:options.title||'班级任务',studentName:catalog.member.display_name};persist();drawTest();return}
  if(teacher){cohort=catalog.members.find(m=>m.cohort)?.cohort||'';student=catalog.members.find(m=>m.cohort===cohort)?.user_id||'';library=catalog.goals.find(g=>g.cohort===cohort)?.library||catalog.libraries[0]?.id||''}
  else{cohort=catalog.member.cohort;student=catalog.member.user_id;library=catalog.goals[0]?.library||''}
  await load();
 }
 async function load(){if(options.weeklyItem){close();return}const stamp=++seq;working=true;goal=catalog.goals.find(g=>g.cohort===cohort&&g.library===library);detail=null;render();
  try{if(goal&&student){const d=await rpc('detail',{goal:goal.id,student,mode});if(stamp!==seq||closed)return;detail=d;goal={...goal,...d.goal};from=Math.max(goal.start,Math.min(from,goal.end));to=Math.max(from,Math.min(to,goal.end));}}
  finally{if(stamp===seq&&!closed){working=false;render()}}
 }
 function select(label,values,value,onchange){const l=E('label',label),s=E('select');s.setAttribute('aria-label',label);values.forEach(([v,t])=>{const o=E('option',t);o.value=v;s.append(o)});s.value=value;s.onchange=()=>Promise.resolve(onchange(s.value)).catch(showError);l.append(s);return l}
 function number(label,value,oninput){const l=E('label',label),n=E('input');n.type='number';n.inputMode='numeric';n.value=value;n.setAttribute('aria-label',label);n.oninput=()=>oninput(Number(n.value));l.append(n);return l}
 function modeButtons(){const box=E('div'),types=E('div',null,'cr-modes'),kind=['reading','writing'].includes(mode)?'review':mode;
 for(const [key,title,sub] of [['review','巩固复习','中英互译 · 二选一'],['learning','词汇学习','逐词发音＋词义'],['transform','单词变形','按要求填写目标形式']]){const b=btn('',()=>{mode=key==='review'?'reading':key;return load()},kind===key?'cr-mode cr-on':'cr-mode');b.setAttribute('aria-pressed',String(kind===key));b.append(E('b',title),E('small',sub));types.append(b)}box.append(types);
 if(kind==='review'){const directions=E('div',null,'cr-pair');for(const [key,label] of [['reading','英译中'],['writing','中译英']]){const b=btn(label,()=>{mode=key;return load()},mode===key?'cr-on':'');b.setAttribute('aria-pressed',String(mode===key));directions.append(b)}box.append(directions)}
 if(kind==='learning')box.append(E('small','全部待过关词先测发音，错词听读重测，再抽查词义。'));
 if(kind==='transform')box.append(E('small','使用词形转换词书：提示需写明原词＋变化要求，填写目标形式。'));
 return box;
 }

 function render(){if(closed||session)return;main.className='cr-main';main.replaceChildren(top(teacher?'教师版 · 课堂过关':'我的课堂过关'));
  const identity=E('div',null,'cr-identity');identity.append(E('h1',teacher?'课堂过关':catalog.member.display_name),E('small',teacher?'选学生进行课堂测试或认定过关':cohort||'待分班'));main.append(identity);main.firstChild.append(btn('刷新',async()=>{catalog=await rpc('catalog');return load()},'cr-link'));
  const sources=E('section',null,'cr-panel');
  if(teacher){const pair=E('div',null,'cr-pair');pair.append(select('班级',[...new Set(catalog.members.map(m=>m.cohort).filter(Boolean))].map(x=>[x,x]),cohort,v=>{cohort=v;student=catalog.members.find(m=>m.cohort===v)?.user_id||'';return load()}),select('学生',catalog.members.filter(m=>m.cohort===cohort).map(m=>[m.user_id,m.display_name]),student,v=>{student=v;return load()}));sources.append(pair)}
  const books=teacher?catalog.libraries.map(l=>[l.id,shortBookTitle(l)]):catalog.goals.map(g=>[g.library,shortBookTitle(g)]);sources.append(select('课堂词书',books,library,v=>{library=v;return load()}));const bookInfo=E('details');bookInfo.append(E('summary','词书详情'),E('p',goal?.title||catalog.libraries.find(l=>l.id===library)?.title||''));sources.append(bookInfo);main.append(sources);
  if(!goal){main.append(E('section',teacher?'尚未发布这本词书的课堂目标。':'老师还没有给本班发布课堂过关目标。','cr-panel'));if(teacher)main.append(btn('设置课堂目标',manage,'cr-primary'));if(run){main.append(E('p',resumeLabel(),'cr-sub'),btn('继续上次测试',resumeRun,'cr-primary'),btn('清除草稿并更换目标',changeTarget,'cr-link'))}main.append(status());return}
  const stats=E('section',null,'cr-panel'),row=E('div',null,'cr-between');row.append(E('h2',teacher?'该学生过关进度':'我的过关进度'),E('small',`第 ${goal.start}–${goal.end} 个`));stats.append(row);
  const total=goal.end-goal.start+1,passed=detail?.passes.length||0,grid=E('div',null,'cr-stats');
  for(const [value,title] of [[passed,'已过关'],[total-passed,'未过关'],[Math.round(passed/total*100)+'%','词条过关率']]){const d=E('div');d.append(E('b',working?'—':String(value)),E('small',title));grid.append(d)}stats.append(grid);const bar=E('progress');bar.max=total;bar.value=passed;bar.setAttribute('aria-label','词条过关进度');stats.append(bar);
  if(teacher&&detail?.roster?.length){const r=detail.roster,complete=r.filter(x=>Number(x.passed)===total).length,rate=Math.round(r.reduce((s,x)=>s+Number(x.passed),0)/(r.length*total)*100);stats.append(btn(`本班全部过关 ${complete}/${r.length} 人 · 词条 ${rate}%`,roster,'cr-class-link'))}main.append(stats);
  const modes=E('section',null,'cr-panel cr-mode-panel');modes.append(E('h2','测试方式'),modeButtons());main.append(modes);
  const choices=E('section',null,'cr-panel'),sizes=E('div',null,'cr-sizes');choices.append(E('h2','本次过关范围'));for(const [v,label] of [['10','10 个'],['20','20 个'],['50','50 个'],['custom','自选范围']]){const b=btn(label,()=>{size=v;render()},size===v?'cr-on':'');b.setAttribute('aria-pressed',String(size===v));sizes.append(b)}choices.append(sizes);
  const summary=E('div',null,'cr-selection');summary.setAttribute('aria-live','polite');const start=btn('',begin,'cr-primary');
  function update(){if(run){start.textContent='继续上次测试';start.disabled=false;summary.textContent='上次测试仍可继续；重新抽查将按下面当前范围生成新题。';return}if(!detail){summary.textContent=working?'正在读取进度…':'进度加载失败，请刷新';start.disabled=true;start.textContent='开始测试';return}const x=selectClassWords(goal,detail.passes,size,from,to);summary.textContent=x.error||`已选 ${x.selected.length} · 已过关 ${x.selected.length-x.pending.length} · 待过关 ${x.pending.length} · 抽查 ${classroomSampleSize(x.pending.length)} 题`;start.disabled=working||!!x.error||!x.pending.length;start.textContent=x.pending.length?`开始抽查 · ${classroomSampleSize(x.pending.length)} 题`:'当前范围已过关'}
  if(size==='custom'){const pair=E('div',null,'cr-pair cr-range');pair.append(number('起始序号',from,v=>{from=v;update()}),number('结束序号',to,v=>{to=v;update()}));choices.append(pair)}choices.append(summary);update();main.append(choices);
  if(run){const saved=E('section',null,'cr-panel cr-saved-run');saved.append(E('p',resumeLabel(),'cr-sub'),start);main.insertBefore(saved,sources)}
  const actions=E('div',null,'cr-actions');if(teacher)actions.append(btn('范围 / 认定过关',manage,'cr-soft'));if(run)actions.append(btn('重新按当前范围抽查',restartCurrent,'cr-primary'));else actions.append(start);main.append(actions,E('small','不足10个全测，否则抽查50%（向上取整）· 正确率≥90%范围过关','cr-rule'),status());
 }
 function modal(title){const d=E('dialog',null,'cr-dialog'),box=E('div',null,'cr-dialog-inner'),head=E('div',null,'cr-between');head.append(E('h2',title),btn('关闭',()=>d.close(),'cr-link'));box.append(head);d.append(box);root.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return {d,box}}
 function roster(){const {box}=modal('本班过关情况 · '+modeName(mode)),list=E('div',null,'cr-list');for(const m of detail.roster){const b=btn(m.display_name+'　'+m.passed+' / '+(goal.end-goal.start+1),async()=>{student=m.user_id;box.closest('dialog').close();await load()},'cr-roster-row');list.append(b)}box.append(list)}
 function manage(){if(!teacher)return;const {d,box}=modal('范围与教师认定'),localStatus=E('p',null,'cr-status');localStatus.setAttribute('role','status');let a=goal?.start||1,b=goal?.end||Math.min(20,catalog.libraries.find(l=>l.id===library)?.count||0);
  box.append(E('p',cohort+' · '+(goal?.title||catalog.libraries.find(l=>l.id===library)?.title||''),'cr-sub'));
  const range=E('div',null,'cr-pair');range.append(number('目标起始',a,v=>a=v),number('目标结束',b,v=>b=v));box.append(range);
  box.append(btn('保存本班目标',async()=>{try{const result=await rpc('set_goal',{cohort,library,start:a,end:b,revision:goal?.revision||null});catalog=await rpc('catalog');d.close();await load();notice.textContent='课堂目标已保存'}catch(e){localStatus.textContent=e.message}},'cr-primary'));
  box.append(E('small','目标保留词书快照；调整范围不抹掉已有记录。','cr-sub'));
  if(goal&&detail){const name=catalog.members.find(m=>m.user_id===student)?.display_name||'';box.append(E('h3',name+' · '+modeName(mode)),E('p',mode==='learning'?'教师认定表示词义和发音均已核验通过。':'勾选未过关词可认定；勾选教师认定词可撤销。','cr-sub'));
   const list=E('div',null,'cr-list'),passed=new Map(detail.passes.map(x=>[x.index,x]));const inputs=[];
   for(let i=goal.start;i<=goal.end;i++){const w=goal.words[i-1],r=passed.get(i),label=E('label',null,'cr-word-row'),c=E('input'),text=E('span'),source=E('small',r?.source==='teacher'?'教师认定':r?'测试通过':'未过关');c.type='checkbox';c.value=i;c.disabled=r?.source==='test';c.dataset.source=r?.source||'';c.setAttribute('aria-label','选择第 '+i+' 个 '+w.en);text.append(E('b',i+'. '+w.en),E('small',w.zh));label.append(c,text,source);inputs.push(c);list.append(label)}
   box.append(btn('勾选全部未过关',()=>inputs.forEach(c=>c.checked=!c.dataset.source),'cr-link'),list);
   let operation=null;
   const change=async(action)=>{try{const indices=inputs.filter(c=>c.checked&&(action==='mark'?!c.dataset.source:c.dataset.source==='teacher')).map(c=>Number(c.value));if(!indices.length)throw Error(action==='mark'?'请勾选未过关词':'请勾选需要撤销的教师认定词');operation??={action,p:{id:crypto.randomUUID(),goal:goal.id,student,mode,revision:goal.revision,indices}};if(operation.action!==action)throw Error('请先重试刚才的操作');const r=await rpc(operation.action,operation.p);operation=null;d.close();await load();notice.textContent=(action==='mark'?'已认定 ':'已撤销 ')+r.changed+' 个词'}catch(e){localStatus.textContent=e.message+'；如网络中断，请重试相同操作。'}};
   const actions=E('div',null,'cr-pair');actions.append(btn('撤销教师认定',()=>change('unmark'),'cr-soft'),btn('确认选中词过关',()=>change('mark'),'cr-primary'));box.append(actions);
  }box.append(localStatus);
 }
 function resumeLabel(){return '未完成：'+(run.studentName||'我')+' · '+(run.title||'课堂测试')+' · 已答 '+((run.offset||0)+(run.answers?.length||0))+' 题'}
 async function restartCurrent(){if(working||!goal||!detail)return;const x=selectClassWords(goal,detail.passes,size,from,to);if(x.error||!x.pending.length){notice.textContent=x.error||'当前范围已过关，无需重新抽查';return}forget();await load();return begin()}
 async function begin(){if(run)return resumeRun();if(working)return;const x=selectClassWords(goal,detail.passes,size,from,to);if(x.error||!x.pending.length)return;
  const id=crypto.randomUUID();session=await rpc('begin',{id,goal:goal.id,student,mode,revision:goal.revision,policy:'sampling90',response_mode:mode==='reading'&&backendConfig.oralEnabled?'oral':'standard',size,start:from,end:to});if(closed)return;
  run={session:id,offset:session.next_offset,answers:[],pending:null,result:null,title:goal.title,selection:{size,from,to,cohort,library,student,mode},studentName:teacher?catalog.members.find(m=>m.user_id===student)?.display_name:catalog.member.display_name};try{persist()}catch(e){session=null;run=null;throw e}drawTest();
 }
 async function resumeRun(){try{session=await rpc('resume',{session:run.session});if(closed)return;if(!options.weeklyItem){const target=catalog.goals.find(g=>g.id===session.goal);if(target){cohort=target.cohort;library=target.library;student=session.student;mode=session.mode;if(run.selection){size=run.selection.size;from=run.selection.from;to=run.selection.to}else{size='custom';from=Math.min(...(session.selected_indices||session.indices));to=Math.max(...(session.selected_indices||session.indices))}}}if(session.assessment_version===2&&session.final_result){run.result=session.final_result;persist();drawTest();return}if(session.next_offset!==run.offset){run.offset=session.next_offset;run.answers=[];run.pending=null;run.result=null;persist()}drawTest()}catch(e){session=null;if(options.weeklyItem){main.replaceChildren(top('班级任务'),E('p',e.message),btn('重新进入任务',()=>{forget();return init()},'cr-primary'));return}render();notice.textContent=e.message;main.append(btn('结束此轮，保留已过关记录',()=>{forget();return load()},'cr-link'))}}
 async function changeTarget(){disposeOral();quiet();forget();if(options.weeklyItem)return close();await load();main.querySelector('select')?.focus();}
 function leaveTest(){disposeOral();quiet();session=null;return load()}
 function currentBatch(){return session.assessment_version===2?session.questions:session.questions.slice(run.offset,run.offset+5)}
 async function openSpeech(){const {weeklyPronunciation}=await import('./weekly-pronunciation.mjs?v=class-modes-20261129');await weeklyPronunciation(api,{session:session.id},()=>{run.speechReady=true;persist();drawTest()})}
 function drawTest(){if(closed||!session||!run)return;
 if(session.mode==='learning'&&!run.speechReady&&!run.result){disposeOral();quiet();main.className='cr-main';main.replaceChildren(top(run.studentName+' · 词汇学习',leaveTest),E('h2','① 发音过关 → ② 词义测试'),E('p','先逐词朗读；已通过的词不重复测，错词听示范、跟读后重测。'),btn('开始 / 继续发音过关',openSpeech,'cr-primary'),btn('更换测试目标',changeTarget,'cr-link'));return}
disposeOral();quiet();main.className='cr-main cr-test';main.replaceChildren(top(run.studentName+' · '+shortBookTitle({title:run.title}),leaveTest));
  if(!options.weeklyItem&&!run.result)main.firstChild.append(btn('更换测试目标',changeTarget,'cr-link'));
  if(run.result)return resultView();if(run.offset>=session.questions.length){main.append(E('section','本轮已全部过关','cr-panel'),btn('返回课堂',()=>{forget();return load()},'cr-primary'));return}
  if(run.answers.length>=currentBatch().length)return submit();
  const batch=currentBatch(),q=batch[run.answers.length],w=q.word,writing=['writing','transform'].includes(session.mode),panel=E('section',null,'cr-test-card');main.append(panel);
  panel.append(E('small',session.assessment_version===2?`抽查 ${run.answers.length+1}/${batch.length} 题 · 至少答对 ${Math.ceil(batch.length*.9)} 题过关`:`第 ${Math.floor(run.offset/5)+1} 组 · ${run.answers.length+1}/${batch.length} 题 · 总进度 ${run.offset+run.answers.length}/${session.questions.length}`));
  const progress=E('progress');progress.max=session.questions.length;progress.value=run.offset+run.answers.length;panel.append(progress);
  const clozePractice=!writing&&session.assessment_version!==2&&session.response_mode!=='oral'&&/完[型形]|基础突破|进阶提升|高分冲刺/.test([run.title,options.title].join(' '));
  const term=clozePractice?audible(w.en,'cr-word'):E('h1',session.mode==='transform'?(w.transform_prompt||w.zh):writing?w.zh:w.en);
  if(clozePractice)term.dataset.speak='true';
  panel.append(term,E('small',partOfSpeech(w)));
  const ex=example(w),sentence=session.mode==='transform'?null:writing?(w.test_translation||w.translation||ex?.zh):(w.test_example||w.example||ex?.en);
  if(sentence){const line=clozePractice?audible(sentence,'cr-sentence'):E('p',sentence,'cr-sentence');if(clozePractice)line.dataset.speak='true';panel.append(line)}
  if(!writing&&session.response_mode==='oral'){
   const draft=run,current=session.id;let recordingId=null,typedAttempt=null;const call=p=>api('/functions/v1/rw-oral','POST',{session:current,index:q.index,...p});
   const save=async value=>{if(closed||run!==draft||session?.id!==current)return;const previous=[...run.answers];run.answers.push(value);try{persist()}catch(e){run.answers=previous;throw e}drawTest()};
   oralWidget=oralAnswer({container:panel,transcribe:async(blob)=>{const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));const r=await call({action:'transcribe',id:crypto.randomUUID(),audio:btoa(binary)});recordingId=r.id;return r},onSubmit:async({text,input})=>{
    let payload;if(input==='typed'){if(typedAttempt?.text!==text)typedAttempt={id:crypto.randomUUID(),text};payload={action:'typed',...typedAttempt}}else{if(!recordingId)throw Error('请先录音或输入中文');payload={action:'grade',id:recordingId}}const r=await call(payload);if(r.verdict==='uncertain')throw Error('意思暂时无法确定，请重新说清楚；也可请老师认定。');if(closed||run!==draft||session?.id!==current)return;chime();feedback(panel,r.verdict==='correct');await new Promise(resolve=>setTimeout(resolve,220));await save('oral:'+r.id);
   },onSkip:()=>save('')});
   return;
  }
  const hint=E('p',null,'cr-status');hint.setAttribute('role','status');let busy=false,correction=null;
  const choose=async(value,b)=>{if(busy){if(correction===b){correction=null;quiet();if(!closed&&session)drawTest()}return}const current=session.id;busy=true;chime();quiet();const ok=[w.en,...(writing&&Array.isArray(w.alternatives)?w.alternatives:[])].some(x=>norm(x)===norm(value)&&norm(value)!=='');
   try{const previous=[...run.answers];run.answers.push(value);try{persist()}catch(e){run.answers=previous;throw e}panel.querySelectorAll('button,input').forEach(n=>n.disabled=!n.dataset.speak);feedback(b,ok);
    hint.textContent=ok?'答对！本轮结束后统一判定过关。':'正确答案：'+w.en+' · '+w.zh+'；本轮结束后查看结果。';
    if(!ok&&clozePractice){const right=[...panel.querySelectorAll('.cr-option')].find(o=>norm(o.dataset.answer)===norm(w.en));if(right){right.classList.add('cr-correct');right.disabled=false;correction=right;hint.replaceChildren(E('strong','正确答案：'+w.en+' · '+w.zh));if(ex?.zh)hint.append(E('p',ex.zh));hint.append(E('small','看清例句后，点击绿色正确选项继续'));speak([w.en]);return}}
    await new Promise(r=>setTimeout(r,ok?220:850));if(!closed&&session?.id===current)drawTest()}catch(e){busy=false;hint.textContent=e.message}
  };
  if(writing){const input=E('input');input.placeholder=session.mode==='transform'?'填写要求的单词形式':'输入英文';input.setAttribute('aria-label','英文答案');input.autocomplete='off';input.autocapitalize='none';input.spellcheck=false;input.maxLength=1000;const b=btn('确认答案',()=>{if(!input.value.trim()){hint.textContent='请输入英文，或选择想不起来';return}return choose(input.value.trim(),b)},'cr-primary');input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();b.click()}};panel.append(input,b)}
  else for(const o of q.options){const b=btn(o.zh,()=>choose(o.en,b),'cr-option');b.dataset.answer=o.en;panel.append(b)}
  const skip=btn('想不起来',()=>choose('',skip),'cr-link');panel.append(skip,hint);main.append(btn('结束本轮（保留已过关词）',()=>{forget();return load()},'cr-link'));
 }
 async function submit(){const draft=run,current=session.id;main.replaceChildren(top(session.assessment_version===2?'正在结算抽查':'正在保存本组',leaveTest),E('p','已记录答案，正在确认过关…'));try{run.pending??=crypto.randomUUID();persist();const r=await rpc('submit',{id:run.pending,session:session.id,offset:run.offset,answers:run.answers});if(run!==draft)return;run.result=r;persist();if(!closed&&session?.id===current)drawTest()}catch(e){if(closed||run!==draft||session?.id!==current)return;main.replaceChildren(top('保存尚未完成',leaveTest),E('p',e.message,'cr-error'),btn('重试保存',submit,'cr-primary'),E('p','答案已保留；网络恢复后使用相同编号重试。','cr-sub'))}}
 function resultView(){const r=run.result,card=E('section',null,'cr-test-card');
  if(session.assessment_version===2){
   card.append(E('h1',r.passed?'过关 ✓':'尚未过关'),E('p',`答对 ${r.correct} / ${r.total} 题 · 正确率 ${r.accuracy}%`),E('p',r.passed?`本次范围 ${r.scope_total} 个词已过关，云端已保存。`:`本次范围未记过关，至少答对 ${r.required_correct} 题。`));
   const wrong=r.results.filter(x=>!x.correct);if(wrong.length){const details=E('details'),sum=E('summary',`查看 ${wrong.length} 个错词`);details.append(sum);for(const x of wrong)details.append(E('p',x.word.en+' · '+x.word.zh));card.append(details)}
   card.append(btn('更换测试目标',changeTarget,'cr-primary'));
   if(!r.passed)card.append(btn('重新抽查当前范围',async()=>{forget();await load();await begin()},'cr-soft'));
   main.append(card);return;
  }
  card.append(E('h1',r.passed?'本组全部过关':'先巩固错词'),E('p',`本组答对 ${r.correct} / ${r.total}`));
  if(r.passed){card.append(E('p','云端已保存，本组词不会重复计数。'));card.append(btn(r.complete?'本轮完成，返回课堂':'测试下一组',()=>{if(r.complete){forget();return load()}run.offset=r.next_offset;session.next_offset=r.next_offset;run.answers=[];run.pending=null;run.result=null;persist();drawTest()},'cr-primary'))}
  else{card.append(E('p','本组暂未记过关。重学错词后，重新测试本组。'));card.append(btn('重学错词',()=>remedial(0),'cr-primary'))}main.append(card);
 }
 function remedial(i){if(closed||!session)return;const current=session.id;const wrong=run.result.results.filter(x=>!x.correct);if(i>=wrong.length){run.answers=[];run.pending=null;run.result=null;persist();return drawTest()}const r=wrong[i],w=r.word,q=session.questions.find(x=>x.index===r.index),context=example(w);main.replaceChildren(top('错词巩固',leaveTest));const card=E('section',null,'cr-test-card');card.append(E('small',`错词 ${i+1}/${wrong.length}`),btn(w.en,()=>speak([w.en]),'cr-word'),E('small',partOfSpeech(w)));const sentence=w.example||context?.en;if(sentence)card.append(btn(sentence,()=>speak([sentence]),'cr-sentence'));card.append(E('p',w.translation||context?.zh||''),E('p','选择正确的中文意思'));
  let opts=q.options;if(!opts?.length){const others=session.questions.filter(x=>x.word.zh!==w.zh).map(x=>({en:x.word.en,zh:x.word.zh}));opts=[{en:w.en,zh:w.zh},...others.filter((x,j)=>others.findIndex(y=>y.zh===x.zh)===j).slice(0,3)].sort(()=>Math.random()-.5)}
  let busy=false;const hint=E('p',null,'cr-status');for(const o of opts){const b=btn(o.zh,async()=>{if(busy)return;chime();const ok=norm(o.en)===norm(w.en);feedback(b,ok);if(!ok){hint.textContent=w.zh+'；请重新选择';speak([w.en,...(sentence?[sentence]:[])]);return}busy=true;await new Promise(r=>setTimeout(r,250));if(!closed&&session?.id===current)remedial(i+1)},'cr-option');card.append(b)}card.append(hint);main.append(card);speak([w.en]);
 }
 try{await init()}catch(e){main.replaceChildren(top('课堂过关'),E('p',e.message,'cr-error'),btn('重试加载',init,'cr-primary'))}
}
