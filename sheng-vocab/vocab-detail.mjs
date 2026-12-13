import {speak} from './reading-audio.mjs?v=media-volume-1213';
import {screeningPhonetic} from './screening-phonetics.mjs';
import {partOfSpeech} from './word-context.mjs';
import {attachVocabStyles} from './self-vocab.mjs?v=media-volume-1213';
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
export function vocabularyList(host,words,decisions=null){
 attachVocabStyles();
 const root=node('div',null,'vd-list'),head=node('div',null,'vd-head'),filters=node('div',null,'vd-filters'),list=node('div',null,'vd-words'),foot=node('div',null,'vd-page');
 let filter='all',page=0,showMeanings=true;
 const button=(label,fn)=>{const b=node('button',label);b.type='button';b.onclick=fn;return b};
 const toggle=button('隐藏释义',()=>{showMeanings=!showMeanings;draw()});head.append(node('h3','词汇列表'),toggle);
 const entries=words.map((word,index)=>({word,index,status:decisions?.has(index)?decisions.get(index)?'known':'unknown':'pending'}));
 const groups={all:'全部',unknown:'生词',known:'熟悉',pending:'待筛'};
 if(decisions)for(const [key,label] of Object.entries(groups)){
  const count=key==='all'?entries.length:entries.filter(e=>e.status===key).length;
  const b=button(label+' '+count,()=>{filter=key;page=0;draw()});b.dataset.filter=key;filters.append(b);
 }
 const previous=button('‹',()=>{page--;draw()}),next=button('›',()=>{page++;draw()}),pageText=node('small');previous.setAttribute('aria-label','上一页');next.setAttribute('aria-label','下一页');foot.append(previous,pageText,next);
 root.append(head,filters,list,foot);host.append(root);
 function draw(){
  const records=entries.filter(e=>filter==='all'||filter===e.status),pages=Math.max(1,Math.ceil(records.length/10));page=Math.max(0,Math.min(page,pages-1));
  list.replaceChildren();
  for(const {word,index,status} of records.slice(page*10,page*10+10)){
   const row=node('div',null,'vd-word'),body=node('div',null,'vd-term'),ipa=screeningPhonetic(word);
   body.append(node('strong',word.en));if(ipa)body.append(node('small',ipa));if(showMeanings)body.append(node('p',[partOfSpeech(word),word.zh].filter(Boolean).join(' ')));
   const sound=button('♫',()=>speak([word.en]));sound.className='vd-sound';sound.setAttribute('aria-label','朗读 '+word.en);
   row.append(node('small',String(index+1).padStart(3,'0')),body);
   if(decisions){const state=node('span',groups[status],'vd-status '+status);row.append(state)}
   row.append(sound);list.append(row);
  }
  if(!records.length)list.append(node('p','暂无词汇'));
  pageText.textContent=(page+1)+' / '+pages+' 页';previous.disabled=page===0;next.disabled=page>=pages-1;
  toggle.textContent=showMeanings?'隐藏释义':'显示释义';
  for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
 }
 draw();
}
