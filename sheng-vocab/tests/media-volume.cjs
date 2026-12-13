const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});try{
 const p=await b.newPage({viewport:{width:390,height:844}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('http://localhost/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);return r.fulfill({contentType:f?'text/javascript':'text/html',body:f?fs.readFileSync(f,'utf8'):'<meta name="viewport" content="width=device-width,initial-scale=1"><main id="app"></main>'})});
 await p.goto('http://localhost/');
 await p.evaluate(async()=>{
  window.played=[];window.paused=0;window.speech=[];window.grants=0;Object.defineProperty(navigator,'audioSession',{value:{type:'auto'},configurable:true});
  class FakeAudio extends EventTarget{constructor(){super();this.src='';this.dataset={};this.currentTime=0;this._volume=1;}set volume(v){throw Error('Must not set media volume')}get volume(){return this._volume}pause(){paused++;this.playing=false;clearTimeout(this.timer)}removeAttribute(){this.src=''}play(){played.push({src:this.src,route:navigator.audioSession.type});this.playing=true;this.dispatchEvent(new Event('playing'));this.timer=setTimeout(()=>{this.playing=false;this.dispatchEvent(new Event('ended'))},30);return Promise.resolve()}}
  window.Audio=FakeAudio;Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],cancel(){},speak(u){speech.push(u.text);setTimeout(()=>u.onend?.(),10)}},configurable:true});window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
  const originalFetch=window.fetch;window.fetch=(url,opts)=>{if(String(url).includes('/media/rw-speech/grant')){grants++;assertAuth(opts.headers.Authorization);return Promise.resolve({ok:true,json:async()=>({grant:'testing',expires_in:900})})}return originalFetch(url,opts)};
  function assertAuth(value){if(value!=='Bearer qa-token')throw Error('grant request unauthenticated')}
  window.m=await import('/media-playback.mjs?v=media-volume-1213');window.s=await import('/media-session.mjs?v=media-volume-1213');
  localStorage.setItem('rw-test-muted','1');m.configureSpeechMedia(()=> 'qa-token');await m.warmSpeechMedia();
  if(localStorage.getItem('rw-test-muted')!==null)throw Error('legacy mute not cleared');
  m.prepareFeedbackSound();m.correctChime();await m.playSpeech(['apple']);await m.playSpeech(['我们到了'],{lang:'zh-CN'});await m.playSpeech(['careful'],{slow:true});
  const release=s.beginMicrophone();if(navigator.audioSession.type!=='play-and-record')throw Error('record route');try{await m.playSpeech(['blocked']);throw Error('played during capture')}catch(e){if(!e.message.includes('录音期间'))throw e}release();if(navigator.audioSession.type!=='playback')throw Error('did not restore playback');await m.playClip(new Audio());
  let release2=s.beginMicrophone();m.correctChime();release2();
  const current=m.playSpeech(['old']);m.quiet();await current.catch(()=>{});await m.playSpeech(['new']);
 });
 const observed=await p.evaluate(()=>({played,paused,speech,grants,route:navigator.audioSession.type}));assert(observed.played.some(x=>x.src.includes('lang=en')&&x.src.includes('apple')));assert(observed.played.some(x=>x.src.includes('lang=zh')));assert(observed.played.some(x=>x.src.includes('slow=1')));assert(observed.played.some(x=>x.src.startsWith('data:audio/wav')));assert(observed.played.every(x=>x.route==='playback'));assert.equal(observed.speech.length,0);assert.equal(observed.grants,1);assert.equal(observed.route,'playback');assert.deepEqual(errors,[]);assert(!fs.readFileSync('app.html','utf8').includes('installSoundSwitch'));console.log('PASS media channel English/Chinese/chime/recording clip, no volume override, microphone route restore, stale cancellation, no speaker switch');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
