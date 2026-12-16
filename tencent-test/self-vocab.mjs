import {bookScreening} from './book-screening.mjs?v=screen-audio-1213';
import {shortBookTitle} from './book-label.mjs?v=exam-pack-1213';
export const selfVocab=(api,action,extra={})=>api('/rest/v1/rpc/rw_self_vocab','POST',{p_action:action,...extra});
export const bookName=b=>shortBookTitle(b).replace('词汇手册','');
export const percentage=(correct,total)=>total?Math.round(100*correct/total)+'%':'—';
export const testCount=b=>b.unknown+Math.ceil(b.known*.2);
export const dateLabel=at=>new Date(at).toLocaleDateString('zh-CN',{timeZone:'Asia/Shanghai'});
export function attachVocabStyles(){
 if(document.getElementById('vocab-detail-css'))return;
 const l=document.createElement('link');l.id='vocab-detail-css';l.rel='stylesheet';l.href='./vocab-detail.css?v=recall-range-1216';document.head.append(l);
}
export async function startSelfVocab(api,book,onResult,onClose){
 const session=await selfVocab(api,'begin',{p_library:book.id});
 const sample={...book,words:session.words,title:session.title};
 const call=(action,extra={})=>{
  if(action==='list')return Promise.resolve({rows:Object.entries(session.answers).map(([index,familiar])=>{
   const w=sample.words[Number(index)];
   return {index:Number(index),word:w.en,meaning:w.zh,decided:true,familiar};
  })});
  return selfVocab(api,action,{p_test:session.id,...extra});
 };
 return bookScreening({api,book:sample,onClose,assessment:{call,finish:()=>selfVocab(api,'finish',{p_test:session.id}),onResult}});
}
