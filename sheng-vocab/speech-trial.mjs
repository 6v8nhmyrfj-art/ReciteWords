import {weeklyPronunciation} from './weekly-pronunciation.mjs?v=speech-trial-1202';
export async function speechTrial(api){
 const dialog=document.createElement('dialog');dialog.className='tw-dialog';
 const title=document.createElement('h2');title.textContent='发音过关 · 10个单词';
 const label=document.createElement('label');label.textContent='选择学生';
 const select=document.createElement('select');label.append(select);
 const status=document.createElement('p');status.setAttribute('role','status');
 const start=document.createElement('button');start.textContent='开始测试';start.disabled=true;
 const close=document.createElement('button');close.textContent='关闭';close.onclick=()=>dialog.close();
 dialog.append(title,label,status,start,close);document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 const call=student=>api('/rest/v1/rpc/rw_teacher_speech_trial','POST',{p_student:student});
 try{
  for(const m of await call(null))select.add(new Option((m.test?'【测试】':'')+m.class+' · '+m.name,m.id));
  start.disabled=!select.length;status.textContent='使用本班完形词书，先逐词朗读，再练习并重测错词。';
 }catch(e){status.textContent=e.message}
 start.onclick=async()=>{start.disabled=true;select.disabled=true;status.textContent='正在准备单词…';
  try{const trialSession=await call(select.value);if(!dialog.open)return;await weeklyPronunciation(api,{trialSession},()=>{});dialog.close()}
  catch(e){status.textContent=e.message;start.disabled=false;select.disabled=false}
 };
}
