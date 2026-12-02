import {weeklyPronunciation} from './weekly-pronunciation.mjs?v=speech-trial-1202';
export async function speechTrial(api){
 const dialog=document.createElement('dialog');dialog.className='tw-dialog';
 const title=document.createElement('h2');title.textContent='发音过关 · 10个单词';
 const label=document.createElement('label');label.textContent='选择学生';
 const select=document.createElement('select');label.append(select);
 const status=document.createElement('p');status.setAttribute('role','status');
 const start=document.createElement('button');start.textContent='开始测试';start.disabled=true;
 const close=document.createElement('button');close.textContent='关闭';close.onclick=()=>dialog.close();
 const coaching=document.createElement('details'),heading=document.createElement('summary'),list=document.createElement('div');
 heading.textContent='教师带读词库';coaching.append(heading,list);
 let generation=0;
 async function showWords(word=null){
  const id=++generation,student=select.value;
  list.textContent='正在读取…';
  try{
   const rows=await api('/rest/v1/rpc/rw_speech_coaching','POST',{p_student:student,p_word:word});
   if(id!==generation||student!==select.value)return;
   list.replaceChildren();heading.textContent='教师带读词库 · '+rows.length+' 词';
   for(const row of rows){
    const line=document.createElement('p'),done=document.createElement('button');
    line.textContent=row.word+' · '+(row.meaning||'');done.textContent='带读后确认读对';
    done.onclick=()=>showWords(row.word);line.append(done);list.append(line);
   }
   if(!rows.length)list.textContent='暂无待带读单词';
  }catch(e){if(id===generation)list.textContent=e.message}
 }
 coaching.ontoggle=()=>{if(coaching.open&&select.value)showWords()};
 select.onchange=()=>{generation++;heading.textContent='教师带读词库';if(coaching.open)showWords()};
 dialog.append(title,label,status,start,coaching,close);document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
 const call=student=>api('/rest/v1/rpc/rw_teacher_speech_trial','POST',{p_student:student});
 try{
  for(const m of await call(null))select.add(new Option((m.test?'【测试】':'')+m.class+' · '+m.name,m.id));
  start.disabled=!select.length;status.textContent='使用本班完形词书，先逐词朗读，错词跟读后再测一次；两次未通过转教师带读。';
 }catch(e){status.textContent=e.message}
 start.onclick=async()=>{start.disabled=true;select.disabled=true;status.textContent='正在准备单词…';
  try{const trialSession=await call(select.value);if(!dialog.open)return;await weeklyPronunciation(api,{trialSession},()=>{});dialog.close()}
  catch(e){status.textContent=e.message;start.disabled=false;select.disabled=false}
 };
}
