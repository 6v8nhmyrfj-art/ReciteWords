import {backendConfig} from './backend-config.mjs?v=media-volume-1213';
import {playbackRoute,recordingActive} from './media-session.mjs?v=media-volume-1213';

let tokenProvider=()=>'', grant=null, grantFlight=null, grantOwner='', mediaErrorUntil=0;
let speechPlayer, chimePlayer, activeClip, speechJob, speechEpoch=0;
const engine=globalThis.speechSynthesis;
engine?.getVoices?.();
function base(){return backendConfig.speechMediaPath?new URL(backendConfig.speechMediaPath.replace(/\/$/,'')+'/',backendConfig.baseUrl):null}
export function configureSpeechMedia(provider){tokenProvider=provider;try{localStorage.removeItem('rw-test-muted')}catch{}void warmSpeechMedia()}
async function acquireGrant(force=false){
 const url=base(),owner=tokenProvider();if(!url||!owner)return null;
 if(!force&&grantOwner===owner&&grant&&grant.expires>Date.now()+30000)return grant.value;
 if(grantFlight&&grantOwner===owner)return grantFlight;
 grantOwner=owner;grant=null;
 const flight=(async()=>{try{
  const response=await fetch(new URL('grant',url),{method:'POST',headers:{Authorization:'Bearer '+owner},signal:globalThis.AbortSignal?.timeout?.(3500)});
  if(!response.ok)return null;
  const r=await response.json();if(grantOwner===owner&&r.grant){grant={value:r.grant,expires:Date.now()+Number(r.expires_in||900)*1000};return grant.value}
 }catch{}return null})().finally(()=>{if(grantFlight===flight)grantFlight=null});
 grantFlight=flight;return flight;
}
export async function warmSpeechMedia(){return acquireGrant()}
function makeTone(silent=false){
 const rate=16000,count=silent?160:Math.round(rate*.17),bytes=new Uint8Array(44+count*2),v=new DataView(bytes.buffer);
 const str=(offset,s)=>[...s].forEach((ch,i)=>v.setUint8(offset+i,ch.charCodeAt(0)));
 str(0,'RIFF');v.setUint32(4,bytes.length-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,count*2,true);
 for(let i=0;i<count;i++){const t=i/rate,a=silent?0:Math.min(1,t/.008)*Math.exp(-t*25)*.17*(Math.sin(2*Math.PI*880*t)+.2*Math.sin(2*Math.PI*1760*t));v.setInt16(44+i*2,Math.round(a*32767),true)}
 let raw='';for(const byte of bytes)raw+=String.fromCharCode(byte);return 'data:audio/wav;base64,'+btoa(raw)
}
const SILENCE=makeTone(true), TONE=makeTone();
function element(kind){
 const existing=kind==='speech'?speechPlayer:chimePlayer;if(existing)return existing;
 if(!globalThis.Audio)return null;const audio=new Audio();audio.preload='auto';audio.playsInline=true;
 if(kind==='speech')speechPlayer=audio;else chimePlayer=audio;return audio;
}
function unlock(audio){if(!audio||audio.dataset?.rwPrimed||audio.src)return;try{audio.src=SILENCE;audio.play().then(()=>{if(audio.dataset)audio.dataset.rwPrimed='1'}).catch(()=>{if(audio.src===SILENCE)audio.removeAttribute('src')})}catch{}}
function prime(){if(recordingActive())return;playbackRoute();unlock(element('speech'));unlock(element('chime'));void warmSpeechMedia()}
globalThis.addEventListener?.('pointerdown',prime,{capture:true,passive:true});
globalThis.addEventListener?.('keydown',prime,{capture:true});
export function prepareFeedbackSound(){if(playbackRoute())unlock(element('chime'))}
export function correctChime(){if(!playbackRoute())return;const audio=element('chime');if(!audio)return;try{audio.pause();if(audio.src!==TONE)audio.src=TONE;audio.currentTime=0;audio.play().catch(()=>{})}catch{}}
function stopSpeech(){
 speechEpoch++;const job=speechJob;speechJob=null;job?.cancel();speechPlayer?.pause();try{engine?.cancel()}catch{}
}
export function quiet(){stopSpeech();activeClip?.pause();activeClip=null}
function stopAll(){quiet();chimePlayer?.pause()}
globalThis.addEventListener?.('rw-audio-capture',stopAll);
globalThis.addEventListener?.('pagehide',stopAll);
function preferredVoice(lang){
 const language=lang.split('-')[0];const candidates=(engine?.getVoices?.()||[]).filter(v=>v.lang.toLowerCase().split(/[-_]/)[0]===language);
 const score=v=>/natural|neural|premium|enhanced|自然|增强|優質/.test(v.name.toLowerCase())?100:/google|samantha|daniel|aria|jenny/.test(v.name.toLowerCase())?50:v.default?20:0;
 return candidates.filter(v=>!/^(albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|hysterical|jester|junior|organ|ralph|superstar|trinoids|whisper|wobble|zarvox)($|\s*\()/i.test(v.name)).sort((a,b)=>score(b)-score(a)||Number(b.lang===lang)-Number(a.lang===lang))[0]
}
function fallbackSpeech(lines,lang,slow,job){
 if(!engine||!globalThis.SpeechSynthesisUtterance)throw Error('当前设备无法播放发音');
 const voice=preferredVoice(lang);
 return new Promise((resolve,reject)=>{
  job.cancel=()=>reject(Error('发音已停止'));
  for(const [i,text] of lines.entries()){
   const u=new SpeechSynthesisUtterance(text);if(voice)u.voice=voice;u.lang=voice?.lang||lang;u.rate=slow ? .85 : .96;
   u.onend=()=>{if(i===lines.length-1)resolve()};u.onerror=()=>reject(Error('发音播放失败，请点击单词重试'));
   engine.speak(u)
  }
 })
}
function playMedia(url,job){
 const audio=element('speech');if(!audio)throw Error('设备不支持媒体播放');
 return new Promise((resolve,reject)=>{
  let timeout;let settled=false;
  const cleanup=()=>{clearTimeout(timeout);audio.removeEventListener('ended',done);audio.removeEventListener('error',fail);audio.removeEventListener('playing',started)};
  const finish=(error)=>{if(settled)return;settled=true;cleanup();error?reject(error):resolve()};
  const done=()=>finish(),fail=()=>finish(Error('音频加载失败')),started=()=>{clearTimeout(timeout);timeout=setTimeout(()=>finish(Error('音频播放超时')),30000)};
  job.cancel=()=>finish(Error('发音已停止'));audio.pause();audio.addEventListener('ended',done);audio.addEventListener('error',fail);audio.addEventListener('playing',started);
  timeout=setTimeout(()=>{audio.pause();finish(Error('音频加载超时'))},4500);
  audio.src=url;
  try{audio.play().catch(fail)}catch{fail()}
 })
}
// One active utterance at a time; stale responses cannot speak after skip/close/mute.
export async function playSpeech(parts,{lang='en-US',slow=false}={}){
 if(!playbackRoute())throw Error('录音期间不能播放发音');
 const lines=parts.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim());if(!lines.length)return;
 stopSpeech();const stamp=speechEpoch,job={cancel:()=>{}};speechJob=job;
 const active=()=>stamp===speechEpoch&&!recordingActive();
 try{
  const text=lines.join('. ').replace(/([.!?。！？])\. /g,'$1 '),url=base();
  if(url&&text.length<=240&&Date.now()>=mediaErrorUntil){
   let g=grantOwner===tokenProvider()&&grant&&grant.expires>Date.now()+30000?grant.value:null;
   if(!g)g=await acquireGrant();if(!active())throw Error('发音已停止');
   if(g){try{const media=new URL('speak',url);media.searchParams.set('grant',g);media.searchParams.set('text',text);media.searchParams.set('lang',lang.startsWith('zh')?'zh':'en');if(slow)media.searchParams.set('slow','1');await playMedia(media.href,job);return}catch(e){if(!active())throw e;mediaErrorUntil=Date.now()+8000;speechPlayer?.pause();void acquireGrant(true)}}
  }
  if(!active())throw Error('发音已停止');playbackRoute();await fallbackSpeech(lines,lang,slow,job)
 }finally{if(speechJob===job)speechJob=null}
}
export function playClip(audio){if(!playbackRoute())return Promise.reject(Error('录音期间不能播放'));stopSpeech();if(activeClip&&activeClip!==audio)activeClip.pause();activeClip=audio;return audio.play()}
