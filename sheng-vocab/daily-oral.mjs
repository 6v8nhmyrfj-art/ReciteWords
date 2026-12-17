import {backendConfig} from './backend-config.mjs?v=media-volume-1213';
import {startLocalSpeech} from './recall-speech.mjs?v=desk-mic-1217';
export async function dailyOral(api,day,onClose){
 for(const [id,href] of [['classroom-css','./classroom.css?v=oral-text-20261122'],['pronunciation-css','./pronunciation.css'],['daily-oral-css','./daily-oral.css?v=oral-fix-20261127']])if(!document.getElementById(id)){const l=document.createElement('link');l.id=id;l.rel='stylesheet';l.href=href;document.head.append(l)}
 const root=document.createElement('div');root.className='cr-root do-root';root.innerHTML='<main class="cr-main cr-test"></main>';document.body.append(root);const main=root.firstChild;let state,recorder,closed=false,busy=false,recordingBusy=false;const old=document.body.style.overflow;document.body.style.overflow='hidden';
 const E=(tag,text)=>{const x=document.createElement(tag);x.textContent=text;return x};
 const close=()=>{closed=true;recorder?.dispose();root.remove();document.body.style.overflow=old;onClose?.()};
 const button=(label,fn)=>{const b=E('button',label);b.className='cr-primary';b.onclick=async()=>{if(busy||recordingBusy)return;busy=true;b.disabled=true;try{await fn()}catch(e){message.textContent=e.message}finally{busy=false;if(b.isConnected)b.disabled=false}};return b};let message=E('p','正在加载…');
 const call=(action,extra={})=>api('/rest/v1/rpc/rw_daily_oral_run','POST',{p_action:action,p_payload:{day,...extra,direction:'en-zh'}});
 const modelBase=new URL(backendConfig.localSpeechPath,backendConfig.baseUrl).href;
 let consent=false;
 function draw(){if(closed)return;recorder?.dispose();const back=button('‹ 返回班级任务',close);back.onclick=close;back.className='do-back';main.replaceChildren(back);message=E('p','');message.setAttribute('role','status');
 const card=E('section','');card.className='cr-test-card';main.append(card);
 if(state.round>=state.questions.length){card.append(E('h1','今日口头抽查已过关'),E('p',`${state.passed_rounds.length} 轮全部完成 · 云端已保存`));return}
 const questions=state.questions[state.round];
 if(state.offset_index===questions.length){const hits=state.answers.filter(a=>a.correct).length;card.append(E('h2','本轮还需巩固'),E('p',`答对 ${hits}/${questions.length} · 需答对 ${Math.ceil(questions.length*.9)} 题`));const list=E('details','');list.append(E('summary','查看错题'));state.answers.forEach((a,i)=>{if(!a.correct)list.append(E('p',questions[i].word.en+' → '+questions[i].word.zh))});card.append(list,button('重新测试本轮',async()=>{state=await call('retry');draw()}),message);return}
 const q=questions[state.offset_index],word=q.word;card.append(E('small',`第 ${state.round+1}/${state.questions.length} 轮 · ${state.offset_index+1}/${questions.length} 题 · 90%过关`),E('h1',word.en),E('p','看英文，说出中文意思'));
 const field=E('input',''),actions=E('div','');
 field.lang='zh-CN';field.maxLength=500;field.placeholder='说出或输入中文意思';field.setAttribute('aria-label','中文答案');
 actions.className='do-actions';card.append(field,actions,message);
 const submit=text=>async()=>{
  const value=text?field.value.trim():'';
  if(text&&!value){field.focus();return}
  message.textContent='正在保存答案…';
  state=await call('answer',{session:state.id,round:state.round,offset:state.offset_index,attempt:state.attempt,text:value,input:'local'});
  draw()
 };
 const send=button('提交答案',submit(true)),skip=button('想不起来',submit(false));
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();send.click()}};
 let controller,handle;
 const mic=E('button','本机录音 · 说中文');mic.className='cr-primary';
 const finish=(status,text)=>{
  if(!controller||closed)return;
  controller=null;handle=null;recordingBusy=false;mic.textContent='本机录音 · 说中文';
  send.disabled=skip.disabled=field.disabled=false;message.textContent=status;
  if(text)field.value=text
 };
 recorder={dispose(){controller?.abort();controller=null;recordingBusy=false}};
 mic.onclick=async()=>{
  if(busy||closed)return;
  if(handle){handle.stop();handle=null;mic.textContent='取消识别';return}
  if(controller){controller.abort();finish('已取消录音');return}
  if(!consent&&!window.confirm('使用本机中文识别，首次可能需要下载约 42 MB 语音包。继续吗？'))return;
  consent=true;
  const current=controller=new AbortController();
  recordingBusy=send.disabled=skip.disabled=field.disabled=true;mic.textContent='取消准备';
  try{
   const session=await startLocalSpeech({lang:'zh-CN',signal:current.signal,modelBase,
    onStatus:t=>{if(current===controller)message.textContent=t},
    onReady:t=>{if(current===controller){finish(t);mic.textContent="开始录音 · 说中文"}},
    onText:t=>{if(current===controller)finish('请核对文字后提交',t)},
    onError:t=>{if(current===controller)finish(t)}
   });
   if(current!==controller)return;
   if(!session)return finish('请使用键盘或输入法语音');
   handle=session;mic.textContent='结束录音';message.textContent='正在听，请说中文…'
  }catch{if(current===controller)finish('本机识别不可用，请用输入法语音或键盘')}
 };
 actions.append(send,mic,skip);field.focus({preventScroll:true});
 }
 main.append(message);try{state=await call('open');draw()}catch(e){main.replaceChildren(button('返回',close),E('p',e.message))}
}
