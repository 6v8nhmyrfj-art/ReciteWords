import {screeningStats} from './screening-stats.mjs';
import {speak,quiet} from './reading-audio.mjs?v=media-volume-1213';
import {screeningPhonetic} from './screening-phonetics.mjs';
import {shortBookTitle} from './book-label.mjs?v=exam-pack-1213';
import {partOfSpeech} from './word-context.mjs';
export async function bookScreening({api,book,onLearn,onClose,indices,finishLabel,assessment,nextScreen,screenCall,taskKey}){
 const href='./book-screening.css?v=screen50-1222';
 const existing=document.getElementById('book-screening-css');
 let ready;
 if(existing?.getAttribute('href')!==href){
  const css=document.createElement('link');
  css.id='book-screening-css';css.rel='stylesheet';
  ready=css.screenReady=new Promise((resolve,reject)=>{
   css.onload=()=>resolve();
   css.onerror=()=>{css.remove();reject(Error('筛词页面加载失败，请重试'))};
  });
  css.href=href;
  if(existing)existing.replaceWith(css);else document.head.append(css);
 }else ready=existing.screenReady;
 const call=screenCall||assessment?.call||((action,extra={})=>api('/rest/v1/rpc/rw_screen_book','POST',{p_action:action,p_library:book.id,...extra}));
 const writing=book.category==="writing"||book.words[0]?.screen_direction==="zh-en";
 const [data]=await Promise.all([call('list'),ready]),matches=r=>book.words[r.index]?.en===r.word&&book.words[r.index]?.zh===r.meaning;
 const scope=indices??book.words.map((_,i)=>i),allowed=new Set(scope);
 const decisions=new Map(data.rows.filter(r=>allowed.has(r.index)&&r.decided&&matches(r)).map(r=>[r.index,r.familiar]));
 const queue=scope.filter(i=>!decisions.has(i));let cursor=0,revealed=null,busy=false,closed=false,lastSpokenIndex=null;
 // Group positions are relative to the assigned range, never to the book's raw indices.
 const grouped=!assessment,total=scope.length,groupSize=50;
 const goalKey=[book.id,book.updated_at||'',taskKey||indices?.join(',')||'book',total].join(':');
 let offset=decisions.size,paused=false,custom=false,replay=false;
 const position=()=>offset+cursor;
 const boundary=()=>Math.min(total,position()+groupSize-position()%groupSize);
 const stored=grouped&&offset?api.screenGoal?.(goalKey):null;
 let stop=Number.isInteger(stored)&&stored>offset&&stored<=total?stored:boundary();
 function rememberGoal(){
  if(grouped&&!replay&&!api.readOnly)api.screenGoal?.(goalKey,stop>position()&&stop!==boundary()?stop:null);
 }
 const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const d=E('dialog',null,'bs-dialog');d.setAttribute('aria-label',assessment?'自主词汇测试':'筛选陌生单词');document.body.append(d);
 const close=(notify=true)=>{if(closed)return;closed=true;quiet();d.close();d.remove();if(notify)onClose?.()};d.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close()});
 const button=(label,fn,cls)=>{const b=E('button',label,cls);b.type='button';b.onclick=fn;return b};
 d.classList.toggle('bs-grouped',grouped);
 function render(status=''){if(closed)return;d.replaceChildren();d.scrollTop=0;const head=E('header',null,'bs-head');
 const exit=button('‹',()=>{if(!busy)close()},'bs-back');exit.setAttribute('aria-label','退出筛词');
 const pause=button(paused?'继续':'Ⅱ 暂停',togglePause,'bs-pause');
 const prior=button(revealed?'↶ 重选本词':'← 上一词',goBack,'bs-prior');
 prior.disabled=cursor===0&&!revealed;
 const label=E('h1',assessment?'自主词汇测试':writing?'中翻英筛词':'筛选陌生单词');
 if(grouped){exit.textContent='×';head.append(exit,prior,label);if(cursor<queue.length)head.append(pause)}
 else head.append(exit,label,prior);
 const title=shortBookTitle(book);
 const info=E('div',null,'bs-bookline');info.append(E('p',grouped?title.replace(/词汇手册(\d+)$/,' $1'):title,'bs-book'),E('small',`${cursor<queue.length?scope.indexOf(queue[cursor])+1:scope.length} / ${scope.length}`));
 d.append(head,info);
 let savedPreview=false;
 function togglePause(){
  if(busy||closed)return;
  quiet();lastSpokenIndex=null;revealed=null;custom=false;
  if(savedPreview)cursor++;
  paused=!paused&&cursor<queue.length;
  if(!paused&&position()>=stop)stop=boundary();
  rememberGoal();render();
 }
 function goBack(){
  if(busy)return;
  quiet();lastSpokenIndex=null;paused=custom=false;
  if(revealed||savedPreview){revealed=null;render(savedPreview?'请重新选择本词':'已收起释义，请重新选择');return}
  if(!cursor)return;
  cursor--;
  const previous=decisions.get(queue[cursor]);
  const label=previous===undefined?'请重新选择':previous?'上次选了「认识」，可重新选择':'上次选了「不认识」，可重新选择';
  render(label);
 }
 const bar=E('progress');bar.max=total||1;bar.value=decisions.size;
 bar.setAttribute('aria-label','已筛词数');d.append(bar);
 const known=[...decisions.values()].filter(Boolean).length;
 const counts=E('p',null,'bs-counts');
 const steps=E('div',null,'bs-steps');
 if(grouped){
  bar.hidden=true;steps.setAttribute('aria-hidden','true');steps.style.gap=Math.ceil(total/groupSize)>40?'1px':'';
  for(let i=0;i<total;i+=groupSize){const step=E('i');step.append(E('span'));steps.append(step)}
  d.append(steps);
 }else d.append(counts);
 function updateProgress(){
  const n=decisions.size,k=[...decisions.values()].filter(Boolean).length;
  bar.value=n;counts.textContent=screeningStats(n,total,k);
  if(!grouped)return;
  const done=replay?cursor+Number(savedPreview):n;
  info.lastChild.textContent=(replay?'重筛 ':'已筛 ')+done+' / '+total;
  Array.from(steps.children).forEach((step,i)=>{
   const fraction=(done-i*groupSize)/Math.min(groupSize,total-i*groupSize);
   step.firstChild.style.width=Math.max(0,Math.min(1,fraction))*100+'%';
  });
  counts.replaceChildren(E('span','熟悉 '+k),E('span','生词 '+(n-k)));
 }
 updateProgress();
 const card=E('section',null,'bs-card');d.append(card);
 if(grouped&&data.week_full&&queue.length&&!api.readOnly){
  pause.disabled=prior.disabled=true;
  card.append(E('h2','月度生词储备已达标'),E('p','已保存当前位置，按每周 50 词的计划学习。'),button('返回班级任务',()=>close(),'bs-learn'));return
 }
 if(grouped&&cursor>=queue.length)d.append(counts);
 if(grouped&&cursor<queue.length&&(paused||position()>=stop)){
  quiet();lastSpokenIndex=null;
  const remaining=total-position();
  const add=num=>{
   stop=position()+Math.min(remaining,num);custom=paused=false;rememberGoal();render();
  };
  const actions=E('div',null,'bs-actions');d.append(actions);
  card.setAttribute('role','status');
  const at='下次从第 '+(scope.indexOf(queue[cursor])+1)+' 个词继续';
  if(paused){
   card.append(E('span','进度已保存','bs-tag'),E('b','Ⅱ','bs-mark'),E('h2','休息一下'),E('p',at));
   actions.append(button('保存退出',()=>close(),'bs-rest'),button('继续筛词',togglePause,'bs-learn'));
  }else if(custom){
   const options=E('div',null,'bs-options'),field=E('input'),line=E('label','自选 ');
   field.type='number';field.inputMode='numeric';field.required=true;field.min=1;field.max=remaining;field.step=1;
   field.value=Math.min(10,remaining);line.append(field,' 个');
   for(const n of [10,20,50])if(n<=remaining)options.append(button(n+' 个',()=>add(n),'bs-rest'));
   const submit=()=>{if(field.reportValidity())add(field.valueAsNumber)};
   field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit()}};
   card.append(E('span','还剩 '+remaining+' 个词','bs-tag'),E('h2','这次再筛多少？'),options,line);
   actions.append(button('返回',()=>{custom=false;render()},'bs-rest'),button('开始筛词',submit,'bs-learn'));
  }else{
   card.append(E('span','已保存 · 剩余 '+remaining+' 词','bs-tag'),E('b','✓','bs-mark'),
    E('h2',position()%groupSize?'本轮已完成':'第 '+position()/groupSize+' 组已完成'),E('p',at),
    button('自选加量 ›',()=>{custom=true;render()},'bs-custom'));
   const n=Math.min(groupSize,remaining);
   actions.append(button('先休息',togglePause,'bs-rest'),button('再筛 '+n+' 个',()=>add(n),'bs-learn'));
  }
  d.append(counts);return;
 }
 if(cursor>=queue.length){
  quiet();lastSpokenIndex=null;
  rememberGoal();
  card.append(E('h2',assessment?'本轮测试完成':'本轮筛选完成'),E('p',`熟悉 ${known} 个，待学 ${scope.length-known} 个`));
  if(assessment){
   const message=E('p',null,'bs-message'),finish=button('保存并查看结果',async()=>{
    if(busy)return;busy=true;finish.disabled=prior.disabled=true;
    try{const result=await assessment.finish();close(false);assessment.onResult(result)}
    catch(error){message.textContent=error.message||'保存失败，请重试';finish.disabled=false;prior.disabled=cursor===0}
    finally{busy=false}
   },'bs-learn');d.append(message,finish);return;
  }
  if(nextScreen){
   const note=E('p','正在核对下一项任务…','bs-message');
   note.setAttribute('role','status');card.append(note);
   const home=button('返回班级任务',()=>{close(false);onLearn?.()},'bs-learn');
   d.append(home);
   const valid=()=>!closed&&d.contains(note);
   async function check(){
    try{
     const next=await nextScreen();
     if(!valid())return;
     if(!next){note.textContent='筛词已保存，请按班级任务中的日期复习生词。';return}
     note.textContent='已保存，下一项筛词任务已就绪。';
     const go=button('继续筛选 · '+next.title,async()=>{
      if(busy||!valid())return;
      busy=true;go.disabled=home.disabled=prior.disabled=exit.disabled=true;
      try{await next.open();if(valid())close(false)}
      catch{note.textContent='暂时无法打开，请重试或返回班级任务。'}
      finally{busy=false;go.disabled=home.disabled=exit.disabled=false;prior.disabled=cursor===0}
     },'bs-learn');
     home.className='bs-again';home.before(go);
    }catch{if(valid())note.textContent='已保存，返回班级任务查看最新安排。'}
   }
   check();return
  }
  card.append(E('small','熟悉只影响学习作业，不抵扣测试。'));d.append(button(finishLabel||'开始学习',()=>{close(false);onLearn?.()},'bs-learn'));
  if(!screenCall)d.append(button(indices?'重新筛选本范围':'重新筛选本书',()=>{queue.splice(0,queue.length,...scope);cursor=offset=0;replay=true;stop=boundary();revealed=null;lastSpokenIndex=null;render()},'bs-again'));return
 }
 const start=Math.floor(position()/groupSize)*groupSize;
 const tag=E('span','第 '+(start/groupSize+1)+' / '+Math.ceil(total/groupSize)+' 组　·　'+(position()-start+1)+' / '+Math.min(groupSize,total-start),'bs-tag');
 if(grouped)card.append(tag);
 const index=queue[cursor],w=book.words[index];card.append(writing?E('h2',w.zh,'bs-word'):spokenWord());const pos=partOfSpeech(w);if(pos)card.append(E('small',pos,'bs-pos'));
 if(revealed){const meaning=E('div',null,'bs-meaning');meaning.append(E('strong',writing?w.en:revealed.meaning),E('small',writing?'和你想的英文一样吗？':'和你刚才想的意思一样吗？'));card.append(meaning)}else card.append(E('p',writing?'先在心里想出英文':'先在心里想一想它的意思','bs-hint'));
 function readEnglish(){speak([w.en.replace(/\bsb\./gi,'somebody').replace(/\bsth\./gi,'something')])}
 function spokenWord(){const word=button(w.en,readEnglish,'bs-spoken bs-word');word.setAttribute('aria-label','朗读：'+w.en);return word}
 function flip(){
  card.replaceChildren(spokenWord());
  const phonetic=screeningPhonetic(w);
  if(phonetic)card.append(E('small',phonetic,'bs-pos'));
  card.append(E('p',[pos,w.zh].filter(Boolean).join('　')));
 }
 if(grouped&&!writing){
  const phonetic=screeningPhonetic(w);
  if(phonetic)card.querySelector('.bs-word').after(E('small',phonetic,'bs-ipa'));
 }
 if(writing&&revealed)flip();
 if(grouped){
  if(!tag.isConnected)card.prepend(tag);
  const hint=card.querySelector('.bs-hint');
  if(hint)hint.textContent='本轮还剩 '+(stop-position())+' 个';
 }
 if(!writing&&lastSpokenIndex!==index){lastSpokenIndex=index;readEnglish()}
 const message=E('p',status,'bs-message');message.setAttribute('role','status');d.append(message);
 const actions=E('div',null,'bs-actions');const yes=button(revealed?'和我想的一样':writing?'我想到了':'认识',()=>answer(true),'bs-yes'),no=button(writing?(revealed?'没想对':'想不起来'):'不认识',()=>answer(false),'bs-no');if(writing)actions.append(no,yes);else actions.append(yes,no);d.append(actions,grouped?counts:E('p','核对词义后如实确认，本次结果单独记录。','bs-foot'));

 async function answer(known){if(busy||closed||!d.contains(actions))return;busy=true;exit.disabled=pause.disabled=prior.disabled=yes.disabled=no.disabled=true;message.textContent='正在保存…';
 try{
  if(writing&&(!known||!revealed)){flip();readEnglish()}
  if(known&&!revealed){
   const r=await call('reveal',{p_index:index});if(closed)return;
   if(r.word!==w.en)throw Error('词书已更新，请刷新后重新进入');revealed=r;
  }else{
   const saved=await call(known?'confirm':'unknown',{p_index:index,p_token:known?revealed.token:null});
   if(closed)return;
   const changed=decisions.has(index)&&decisions.get(index)!==known;
   decisions.set(index,known);
   if(saved?.week_full&&!assessment){data.week_full=true;quiet();message.textContent='已备齐月度 150 个生词，筛选位置已保存。';updateProgress();actions.replaceChildren(button('返回班级任务',()=>close(),'bs-learn'));return}
   if(writing&&!known){
    const next=button('下一个',()=>{quiet();cursor++;revealed=null;render()},'bs-next');
    savedPreview=true;prior.textContent='↶ 重选本词';prior.disabled=false;
    actions.replaceChildren(next);message.textContent=changed?'已修改，筛选统计已更新':'已加入待学词';
    updateProgress();if(grouped)card.prepend(tag);
    return
   }
   quiet();cursor++;revealed=null;
   render(changed?'已修改，筛选统计已更新':'');return;
  }
  render()
 }
 catch(e){message.textContent=e.message||'未保存成功，请重试';yes.disabled=no.disabled=false;prior.disabled=cursor===0&&!revealed;if(writing&&!revealed){yes.disabled=true;no.textContent='重试保存';no.onclick=()=>answer(known)}}finally{busy=false;exit.disabled=pause.disabled=false}}
 }
 d.showModal();render();
}
