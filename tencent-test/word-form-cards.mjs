import {screeningPhonetic} from './screening-phonetics.mjs';
import {audible,speak,quiet} from './reading-audio.mjs';
import {contexts} from './word-context.mjs';
import {muted} from './test-sound.mjs';
let feedbackAudio;
function prepareFeedbackSound(){if(muted())return;try{const AC=window.AudioContext||window.webkitAudioContext;if(AC){feedbackAudio??=new AC();if(feedbackAudio.state==='suspended')feedbackAudio.resume().catch(()=>{})}}catch{}}
function correctChime(){if(muted()||feedbackAudio?.state!=='running')return;try{const o=feedbackAudio.createOscillator(),g=feedbackAudio.createGain(),t=feedbackAudio.currentTime;o.connect(g);g.connect(feedbackAudio.destination);o.frequency.value=880;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.07,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.22);o.start();o.stop(t+.23)}catch{}}
const bank=[
 ['stress','stressful','形容词','令人有压力的','Exam week can be _____.','stress'],
 ['happy','happiness','名词','幸福','The good news brought us _____.',''],
 ['care','careful','形容词','小心的','Be _____ when you cross the road.','care'],
 ['decide','decision','名词','决定','We made a _____ yesterday.',''],
 ['help','helpful','形容词','有帮助的','Your advice was very _____.','help'],
 ['easy','easily','副词','容易地','She solved the problem _____.','']
].map(([base,target,pos,meaning,sentence,stem])=>({base,target,pos,meaning,sentence,stem}));
function el(tag,text){const n=document.createElement(tag);if(text!=null)n.textContent=text;return n}
function button(text,fn){const b=el('button',text);b.type='button';b.onclick=fn;return b}
function dialog(label,full=false){
 if(!document.querySelector('#form-style')){const css=el('link');css.id='form-style';css.rel='stylesheet';css.href='./word-form-cards.css?v=correction-1213';document.head.append(css)}
 const d=el('dialog');d.className=full?'wf wf-full':'wf';d.setAttribute('aria-label',label);document.body.append(d);d.onclose=()=>d.remove();d.showModal();return d
}
const rpc=(api,action,p={})=>api('/rest/v1/rpc/rw_form_cards','POST',{p_action:action,p});
export async function studentForms(api,item,refresh,following=[]){
 const label=item.cycle?item.title:item.title?.startsWith('作文默写 ·')?'作文默写':'词形考查';
 const queue=[...following];
 const d=dialog(label,true),header=el('header'),counter=el('small'),bar=el('progress'),card=el('article'),form=el('form'),msg=el('p'),send=el('button','检查答案');
 const taskName=el('strong',label);header.append(button('‹ 班级任务',()=>d.close()),taskName,counter);form.append(header,bar,card,msg,send);d.append(form);msg.setAttribute('role','status');d.addEventListener('close',()=>{quiet();refresh()},{once:true});
 let current,input,passed=false,pending,busy=false;
 async function load(){
  current=null;card.classList.remove('wf-cloze');send.hidden=false;send.disabled=true;taskName.textContent=item.cycle?item.title:label;
  try{current=await rpc(api,'open',{task:item.id,entry:'guided'});passed=false;pending=null;msg.textContent='';msg.className='';card.replaceChildren();if(current.blocked){
    counter.textContent='待解锁';card.append(el('h2','先完成本书的学习任务'),el('p','还有 '+current.remaining+' 项未完成。完成后即可进入周测。'));send.textContent='去完成：'+current.next.title;return
   }
   if(current.screen){
    counter.textContent='筛选';send.textContent=current.screen_title?'继续筛选 '+current.screen_title:current.whole_book?'继续全书筛选':'筛选本日范围';card.append(el('h2',current.screen_title?'先筛选 '+current.screen_title:'先筛出不熟悉的词'),el('p',(current.whole_book?'全书还有 ':'本日范围还有 ')+current.screen.length+' 项需要判断。'));return
   }
   if(current.idx==null&&queue.length){item=queue.shift();return await load()}
   const {question:q,idx,total,first}=current;bar.max=total;bar.value=idx??total;
   counter.textContent=idx==null?'已完成':(idx+1)+' / '+total;
   if(idx==null){card.append(el('h2',current.exam?(first===total?'100 分 · 本书已达标':'本轮完成 · 下周继续'):'✓ 全部完成'),el('p',total?'首次答对 '+first+' / '+(current.original??total)+' 题':'本日没有需要重学的词'));send.textContent='返回班级任务'}
   else if(q.mode==='cloze'){
    const context=contexts.get(q.base.toLowerCase()),line=q.example||context?.en;
    card.classList.add('wf-cloze');
    card.append(el('small',[q.phase,q.pos].filter(Boolean).join(' · ')||'完形复习'),audible(q.base,'wf-word'));
    const ipa=screeningPhonetic({en:q.base,phonetic:q.phonetic});if(ipa)card.append(el('small',ipa));
    if(q.study&&d.open)speak([q.base]);
    if(line)card.append(audible(line,'wf-example'));
    const options=el('div');options.className='wf-options';send.hidden=true;
    const feedback=el('div');feedback.className='wf-feedback';feedback.setAttribute('role','status');card.append(options,feedback);
    let request,confirmation=null;
    const mark=(b,cls,sign)=>{b.classList.add(cls);b.querySelector('.wf-mark').textContent=sign};
    async function next(){quiet();if(d.open)await load()}
    const choose=async(b,value)=>{
     if(busy||!d.open)return;
     // An acknowledged correction is not a second scored answer if the server already advanced.
     if(confirmation){
      if(b!==confirmation.button)return;
      const advanced=confirmation.advance;confirmation=null;
      if(advanced){busy=true;try{b.disabled=true;await next()}finally{busy=false}return}
     }
     busy=true;prepareFeedbackSound();
     request??={task:item.id,idx,id:crypto.randomUUID(),answer:value};
     for(const option of options.children)option.disabled=true;
     try{
      const result=await rpc(api,'answer',request);request=null;if(!d.open)return;msg.textContent='';
      if(result.ok){
       mark(b,'right','✓');feedback.replaceChildren(el('strong','✓ 正确'));feedback.className='wf-feedback wf-ok';
       correctChime();await new Promise(resolve=>setTimeout(resolve,400));await next();return
      }
      mark(b,'wrong','×');const right=[...options.children].find(o=>o.dataset.value===result.word);
      if(!right)throw Error('正确答案未匹配，请重新进入任务');
      mark(right,'right','✓');right.disabled=false;
      const correct=el('strong','正确答案：'+result.word);correct.className='wf-ok';
      feedback.className='wf-feedback';feedback.replaceChildren(correct);
      const translation=result.feedback_example===line?result.feedback_translation:(context?.en===line?context?.zh:null);
      if(translation)feedback.append(el('p',translation));
      if(result.feedback_example&&result.feedback_example!==line){feedback.append(audible(result.feedback_example,'wf-feedback-example'));if(result.feedback_translation)feedback.append(el('p',result.feedback_translation))}
      const hint=el('small','看清例句后，点击绿色正确选项继续');hint.className='wf-correction-hint';feedback.append(hint);
      confirmation={button:right,advance:result.advance===true};speak([q.base]);
     }catch(error){msg.textContent=request?'保存失败，点刚才的选项重试':error.message;if(request)b.disabled=false;else{send.hidden=false;send.textContent='重新进入任务';passed=true}}
     finally{busy=false}
    };
    for(const [i,value] of q.options.entries()){const b=button('',()=>choose(b,value));b.dataset.value=value;const letter=el('span','ABCD'[i]+'.'),meaning=el('span',value),mark=el('span');letter.className='wf-letter';mark.className='wf-mark';b.append(letter,meaning,mark);options.append(b)}
   }else{input=el('input');input.autocomplete='off';input.autocapitalize='none';input.spellcheck=false;input.maxLength=128;input.placeholder=q.mode==='dictation'?'请输入'+q.pos:q.stem?'补全后缀':'填写完整单词';input.setAttribute('aria-label',input.placeholder);
    const field=el('label');field.append(el('b',q.stem),input);if(q.mode==='dictation')card.append(el('small','看中文，写'+q.pos),el('h1',q.meaning),field);else card.append(el('small','原词'),el('h1',q.base),el('strong','写出表示“'+q.meaning+'”的'+q.pos+'。'),el('p',q.sentence),field);send.textContent='检查答案'}
  }catch(e){msg.textContent=e.message;send.textContent='重试读取'}finally{send.disabled=false}
 }
 form.onsubmit=async e=>{e.preventDefault();if(busy||send.hidden)return;if(!current||passed){await load();return}if(current.blocked){queue.unshift(item);item=current.next;await load();return}if(current.screen){busy=true;try{const book=await api.loadBook('library',{id:current.library});const {bookScreening}=await import('./book-screening.mjs');await bookScreening({api,book,indices:current.screen,onLearn:load,onClose:load})}catch(e){msg.textContent=e.message}finally{busy=false}return}
 if(current.idx==null){d.close();return}
 const answer=input.value.trim();if(!answer)return input.focus();busy=true;send.disabled=input.disabled=true;
 try{pending??={task:item.id,idx:current.idx,id:crypto.randomUUID(),answer};const r=await rpc(api,'answer',pending);pending=null;passed=r.ok||r.advance;msg.textContent=r.ok?'✓ 正确　'+r.word:r.advance?'本题未通过 · 正确答案：'+r.word:item.cycle&&r.word?'参考答案：'+r.word+'，请再写一次。':current.question.mode==='dictation'?'再试一次，检查拼写和空格。':'再试一次，注意目标词性和拼写。';msg.className=r.ok?'wf-ok':'wf-error';send.textContent=passed?(current.idx+1===current.total?'查看结果':'下一题'):'重新提交';if(!passed){input.disabled=false;input.select?.()}}
 catch(e){msg.textContent=e.message;send.textContent='重试保存'}finally{busy=false;send.disabled=false}};
 await load()
}
export async function teacherForms(api,groups,onPublished){
 const d=dialog('词形考查'),head=el('header'),group=el('select'),area=el('div'),msg=el('p');head.append(el('h2','词形考查'),button('关闭',()=>d.close()));for(const g of groups)group.add(new Option(g,g));group.setAttribute('aria-label','班级');d.append(head,group,button('＋ 布置词形任务',publish),msg,area);let version=0;
 async function overview(id){const token=++version;area.replaceChildren();msg.textContent='正在读取…';try{const data=await rpc(api,'overview',{cohort:group.value});if(token!==version)return;msg.textContent='';if(!data.tasks.length){area.textContent='本班暂无词形任务';return}
 const select=el('select'),body=el('div');select.setAttribute('aria-label','任务');data.tasks.forEach(t=>select.add(new Option(t.title+' · '+t.day,t.id)));if(id)select.value=id;area.append(select,body);
 function draw(){body.replaceChildren();const t=data.tasks.find(t=>t.id===select.value),rows=data.attempts.filter(a=>a.task===t.id);let completed=0,first=0,answered=0;const misses=new Map(),list=el('details');list.append(el('summary','学生完成情况'));
 for(const s of data.students){const logs=rows.filter(a=>a.student===s.id),detail=el('details');let done=0;for(const [i,q] of t.questions.entries()){const tries=logs.filter(a=>a.idx===i);if(tries.length){answered++;if(tries[0].ok)first++;else misses.set(i,(misses.get(i)||0)+1)}if(tries.some(a=>a.ok))done++;detail.append(el('p',q.base+' → '+q.target+'　'+(tries.map(a=>a.answer+(a.ok?' ✓':' ×')).join(' → ')||'未作答')))}
 if(done===t.questions.length)completed++;detail.prepend(el('summary',s.name+'　'+done+'/'+t.questions.length));list.append(detail)}
 const wrong=el('details');wrong.append(el('summary','易错词形 · '+misses.size+' 项'));for(const [i,n] of [...misses].sort((a,b)=>b[1]-a[1]))wrong.append(el('p',t.questions[i].base+' → '+t.questions[i].target+' · '+n+' 人首次填错'));body.append(el('p','完成 '+completed+'/'+data.students.length+' 人　·　首次答对率 '+(answered?Math.round(first*100/answered)+'%':'—')),wrong,list)}
 select.onchange=draw;draw()}catch(e){if(token===version)msg.textContent=e.message}}
 function publish(){version++;msg.textContent='';area.replaceChildren();const form=el('form'),name=el('input'),date=el('input');name.required=true;name.maxLength=80;name.value='词形专项练习';date.type='date';date.required=true;date.value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());for(const [caption,input] of [['任务名称',name],['任务日期',date]]){const label=el('label',caption);label.append(input);form.append(label)}
 const checks=bank.map((q,i)=>{const l=el('label'),c=el('input');c.type='checkbox';c.checked=i<2;l.append(c,q.base+' → '+q.target+'（'+q.pos+'）');form.append(l);return c});const save=el('button','发布到本班');form.append(save,button('取消',()=>overview()));area.append(form);const id=crypto.randomUUID();
 form.onsubmit=async e=>{e.preventDefault();const questions=bank.filter((_,i)=>checks[i].checked);if(!questions.length){msg.textContent='请至少选择一题';return}save.disabled=group.disabled=true;try{await rpc(api,'publish',{id,title:name.value.trim(),cohort:group.value,day:date.value,questions});onPublished?.();await overview(id)}catch(e){msg.textContent=e.message}finally{save.disabled=group.disabled=false}}}
 group.onchange=()=>overview();await overview()
}
