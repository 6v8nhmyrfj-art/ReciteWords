import {playSpeech,quiet} from './media-playback.mjs?v=media-volume-1213';
export {quiet};
export function speak(parts,lang='en-US'){
 void playSpeech(parts,{lang}).catch(e=>{
  if(/停止|录音期间/.test(e.message))return;
  const status=document.querySelector('body > [role="status"]');
  if(status)status.textContent='发音暂时无法播放，点击单词重试。';
 });
}
export function audible(text,cls='',lang='en-US'){
 const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;
 b.setAttribute('aria-label','朗读：'+text);b.title='点击朗读';
 b.style.cssText='display:block;margin-inline:auto;border:0;background:transparent;color:inherit;max-width:100%;overflow-wrap:anywhere;padding:5px 8px';
 b.onclick=()=>speak([text],lang);return b
}
