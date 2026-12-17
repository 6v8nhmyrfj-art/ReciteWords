import {screeningStats} from './screening-stats.mjs';
import {speak,quiet} from './reading-audio.mjs?v=media-volume-1213';
import {screeningPhonetic} from './screening-phonetics.mjs';
import {shortBookTitle} from './book-label.mjs?v=exam-pack-1213';
import {partOfSpeech} from './word-context.mjs';
export async function bookScreening({api,book,onLearn,onClose,indices,finishLabel,assessment,nextScreen,screenCall}){
 if(!document.getElementById('book-screening-css')){const l=document.createElement('link');l.id='book-screening-css';l.rel='stylesheet';l.href='./book-screening.css?v=screen-back-1209';document.head.append(l)}
 const call=screenCall||assessment?.call||((action,extra={})=>api('/rest/v1/rpc/rw_screen_book','POST',{p_action:action,p_library:book.id,...extra}));
 const writing=book.category==="writing"||book.words[0]?.screen_direction==="zh-en";
 const data=await call('list'),matches=r=>book.words[r.index]?.en===r.word&&book.words[r.index]?.zh===r.meaning;
 const scope=indices??book.words.map((_,i)=>i),allowed=new Set(scope);
 const decisions=new Map(data.rows.filter(r=>allowed.has(r.index)&&r.decided&&matches(r)).map(r=>[r.index,r.familiar]));
 const queue=scope.filter(i=>!decisions.has(i));let cursor=0,revealed=null,busy=false,closed=false,lastSpokenIndex=null;
 const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const d=E('dialog',null,'bs-dialog');d.setAttribute('aria-label',assessment?'自主词汇测试':'筛选陌生单词');document.body.append(d);
 const close=(notify=true)=>{closed=true;quiet();d.close();d.remove();if(notify)onClose?.()};d.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close()});
 const button=(label,fn,cls)=>{const b=E('button',label,cls);b.type='button';b.onclick=fn;return b};
 function render(status=''){if(closed)return;d.replaceChildren();const head=E('header',null,'bs-head');
 const exit=button('‹',()=>close(),'bs-back');exit.setAttribute('aria-label','退出筛词');
 const prior=button(revealed?'↶ 重选本词':'← 上一词',goBack,'bs-prior');
 prior.disabled=cursor===0&&!revealed;
 head.append(exit,E('h1',assessment?'自主词汇测试':writing?'中翻英筛词':'筛选陌生单词'),prior);
 const info=E('div',null,'bs-bookline');info.append(E('p',shortBookTitle(book),'bs-book'),E('small',`${cursor<queue.length?scope.indexOf(queue[cursor])+1:scope.length} / ${scope.length}`));
 d.append(head,info);
 let savedPreview=false;
 function goBack(){
  if(busy)return;
  quiet();lastSpokenIndex=null;
  if(revealed||savedPreview){revealed=null;render(savedPreview?'请重新选择本词':'已收起释义，请重新选择');return}
  if(!cursor)return;
  cursor--;
  const previous=decisions.get(queue[cursor]);
  const label=previous===undefined?'请重新选择':previous?'上次选了「认识」，可重新选择':'上次选了「不认识」，可重新选择';
  render(label);
 }
 const bar=E('progress');bar.max=scope.length;bar.value=decisions.size;d.append(bar);const known=[...decisions.values()].filter(Boolean).length;
 d.append(E('p',screeningStats(decisions.size,scope.length,known),'bs-counts'));
 const card=E('section',null,'bs-card');d.append(card);
 if(cursor>=queue.length){
  quiet();lastSpokenIndex=null;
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
  card.append(E('small','熟悉只影响学习作业，不抵扣测试。'));d.append(button(finishLabel||'开始学习',()=>{close(false);onLearn?.()},'bs-learn'),button('重新筛选本书',()=>{queue.splice(0,queue.length,...scope);cursor=0;revealed=null;lastSpokenIndex=null;render()},'bs-again'));return
 }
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
 if(writing&&revealed)flip();
 if(!writing&&lastSpokenIndex!==index){lastSpokenIndex=index;readEnglish()}
 const message=E('p',status,'bs-message');message.setAttribute('role','status');d.append(message);
 const actions=E('div',null,'bs-actions');const yes=button(revealed?'和我想的一样':writing?'我想到了':'认识',()=>answer(true),'bs-yes'),no=button(writing?(revealed?'没想对':'想不起来'):'不认识',()=>answer(false),'bs-no');if(writing)actions.append(no,yes);else actions.append(yes,no);d.append(actions,E('p',assessment?'核对词义后如实确认，本次结果单独记录。':'确认熟悉后，学习任务会跳过；测试仍会出现。','bs-foot'));
 async function answer(known){if(busy)return;busy=true;prior.disabled=yes.disabled=no.disabled=true;message.textContent='正在保存…';
 try{
  if(writing&&(!known||!revealed)){flip();readEnglish()}
  if(known&&!revealed){
   const r=await call('reveal',{p_index:index});if(closed)return;
   if(r.word!==w.en)throw Error('词书已更新，请刷新后重新进入');revealed=r;
  }else{
   await call(known?'confirm':'unknown',{p_index:index,p_token:known?revealed.token:null});
   if(closed)return;
   const changed=decisions.has(index)&&decisions.get(index)!==known;
   decisions.set(index,known);
   if(writing&&!known){
    const next=button('下一个',()=>{quiet();cursor++;revealed=null;render()},'bs-next');
    savedPreview=true;prior.textContent='↶ 重选本词';prior.disabled=false;
    actions.replaceChildren(next);message.textContent=changed?'已修改，筛选统计已更新':'已加入待学词';
    bar.value=decisions.size;
    const count=[...decisions.values()].filter(Boolean).length;
    d.querySelector('.bs-counts').textContent=screeningStats(decisions.size,scope.length,count);
    return
   }
   quiet();cursor++;revealed=null;
   render(changed?'已修改，筛选统计已更新':'');return;
  }
  render()
 }
 catch(e){message.textContent=e.message||'未保存成功，请重试';yes.disabled=no.disabled=false;prior.disabled=cursor===0&&!revealed;if(writing&&!revealed){yes.disabled=true;no.textContent='重试保存';no.onclick=()=>answer(known)}}finally{busy=false}}
 }
 d.showModal();render();
}
