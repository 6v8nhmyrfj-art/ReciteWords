import {screeningStats} from './screening-stats.mjs';
import {speak,quiet} from './reading-audio.mjs';
import {screeningPhonetic} from './screening-phonetics.mjs';
import {shortBookTitle} from './book-label.mjs?v=compact-labels-20261129';
import {partOfSpeech} from './word-context.mjs';
export async function bookScreening({api,book,onLearn,onClose,indices,finishLabel}){
 if(!document.getElementById('book-screening-css')){const l=document.createElement('link');l.id='book-screening-css';l.rel='stylesheet';l.href='./book-screening.css?v=screen-next-1202';document.head.append(l)}
 const call=(action,extra={})=>api('/rest/v1/rpc/rw_screen_book','POST',{p_action:action,p_library:book.id,...extra});
 const writing=book.words[0]?.screen_direction==="zh-en";
 const data=await call('list'),matches=r=>book.words[r.index]?.en===r.word&&book.words[r.index]?.zh===r.meaning;
 const scope=indices??book.words.map((_,i)=>i),allowed=new Set(scope);
 const decisions=new Map(data.rows.filter(r=>allowed.has(r.index)&&r.decided&&matches(r)).map(r=>[r.index,r.familiar]));
 const queue=scope.filter(i=>!decisions.has(i));let cursor=0,revealed=null,busy=false,closed=false;
 const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const d=E('dialog',null,'bs-dialog');d.setAttribute('aria-label','筛选陌生单词');document.body.append(d);
 const close=(notify=true)=>{closed=true;if(writing)quiet();d.close();d.remove();if(notify)onClose?.()};d.addEventListener('cancel',e=>{e.preventDefault();close()});
 const button=(label,fn,cls)=>{const b=E('button',label,cls);b.type='button';b.onclick=fn;return b};
 function render(){if(closed)return;d.replaceChildren();const head=E('header',null,'bs-head');head.append(button('‹',()=>close(),'bs-back'),E('h1',writing?'中翻英筛词':'筛选陌生单词'),E('small',`${Math.min(decisions.size+1,scope.length)} / ${scope.length}`));d.append(head,E('p',shortBookTitle(book),'bs-book'));
 const bar=E('progress');bar.max=scope.length;bar.value=decisions.size;d.append(bar);const known=[...decisions.values()].filter(Boolean).length;
 d.append(E('p',screeningStats(decisions.size,scope.length,known),'bs-counts'));
 const card=E('section',null,'bs-card');d.append(card);
 if(cursor>=queue.length){card.append(E('h2','本轮筛选完成'),E('p',`熟悉 ${known} 个，待学 ${scope.length-known} 个`),E('small','熟悉只影响学习作业，不抵扣测试。'));d.append(button(finishLabel||'开始学习',()=>{close(false);onLearn?.()},'bs-learn'),button('重新筛选本书',()=>{queue.splice(0,queue.length,...scope);cursor=0;revealed=null;render()},'bs-again'));return}
 const index=queue[cursor],w=book.words[index];card.append(E('h2',writing?w.zh:w.en,'bs-word'));const pos=partOfSpeech(w);if(pos)card.append(E('small',pos,'bs-pos'));
 if(revealed){const meaning=E('div',null,'bs-meaning');meaning.append(E('strong',writing?w.en:revealed.meaning),E('small',writing?'和你想的英文一样吗？':'和你刚才想的意思一样吗？'));card.append(meaning)}else card.append(E('p',writing?'先在心里想出英文':'先在心里想一想它的意思','bs-hint'));
 function readEnglish(){speak([w.en.replace(/\bsb\./gi,'somebody').replace(/\bsth\./gi,'something')])}
 function flip(){
  const word=button(w.en,readEnglish,'bs-spoken bs-word');
  word.setAttribute('aria-label','朗读：'+w.en);
  card.replaceChildren(word);
  const phonetic=screeningPhonetic(w);
  if(phonetic)card.append(E('small',phonetic,'bs-pos'));
  card.append(E('p',[pos,w.zh].filter(Boolean).join('　')));
 }
 if(writing&&revealed)flip();
 const message=E('p',null,'bs-message');message.setAttribute('role','status');d.append(message);
 const actions=E('div',null,'bs-actions');const yes=button(revealed?'和我想的一样':writing?'我想到了':'认识',()=>answer(true),'bs-yes'),no=button(writing?(revealed?'没想对':'想不起来'):'不认识',()=>answer(false),'bs-no');if(writing)actions.append(no,yes);else actions.append(yes,no);d.append(actions,E('p','确认熟悉后，学习任务会跳过；测试仍会出现。','bs-foot'));
 async function answer(known){if(busy)return;busy=true;yes.disabled=no.disabled=true;message.textContent='正在保存…';
 try{
  if(writing&&(!known||!revealed)){flip();readEnglish()}
  if(known&&!revealed){
   const r=await call('reveal',{p_index:index});if(closed)return;
   if(r.word!==w.en)throw Error('词书已更新，请刷新后重新进入');revealed=r;
  }else{
   await call(known?'confirm':'unknown',{p_index:index,p_token:known?revealed.token:null});
   if(closed)return;
   decisions.set(index,known);
   if(writing&&!known){
    const next=button('下一个',()=>{quiet();cursor++;revealed=null;render()},'bs-next');
    actions.replaceChildren(next);message.textContent='已加入待学词';
    bar.value=decisions.size;
    const count=[...decisions.values()].filter(Boolean).length;
    d.querySelector('.bs-counts').textContent=screeningStats(decisions.size,scope.length,count);
    return
   }
   if(writing)quiet();cursor++;revealed=null;
  }
  render()
 }
 catch(e){message.textContent=e.message||'未保存成功，请重试';yes.disabled=no.disabled=false;if(writing&&!revealed){yes.disabled=true;no.textContent='重试保存';no.onclick=()=>answer(known)}}finally{busy=false}}
 }
 render();d.showModal();
}
