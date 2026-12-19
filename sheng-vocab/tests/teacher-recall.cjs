// Run against a locally built static site; no credentials or student data needed.
// Set RECALL_AUDIO to a folder with en.wav, zh.wav, vosk.js, en.tar.gz and zh.tar.gz
// to exercise the real browser engine with synthetic "protect" and "保护" audio.
const { chromium } = require('playwright');
const assert=require('node:assert/strict');
const base=process.env.RECALL_URL||'http://127.0.0.1:8953/';
const audio=process.env.RECALL_AUDIO;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 for(const [width,height] of [[390,810],[768,1024],[1280,720],[375,380]]){
  const p=await browser.newPage({viewport:{width,height},isMobile:width<900,hasTouch:width<900});
  const errors=[],writes=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.method()==='POST')writes.push(r.url())});
  p.setDefaultTimeout(5000);
  await p.goto(base+'teacher.css?v=recall-1216');
  await p.evaluate(async()=>{
   document.body.replaceChildren();
   const meta=document.createElement('meta');meta.name='viewport';meta.content='width=device-width,initial-scale=1';document.head.append(meta);
   const {teacher}=await import('./teacher.mjs?v=recall-1216');
   const api=async(path,method,body)=>{
    const action=path.split('/').pop();
    if(action==='rw_dashboard')return {members:[{user_id:'1',display_name:'示例同学',cohort:'七年级青云班'}],answers:[],checked:[]};
    if(action==='rw_test_roster')return {groups:[{cohort:'七年级青云班',students:[{id:'2',name:'七青'}]}]};
    if(action==='rw_recall_source'&&body.p_mode==='catalog'&&window.delayOld&&body.p_student==='2'){
     await new Promise(resolve=>{window.resumeOld=resolve});
    }
    if(action==='rw_recall_source'&&body.p_mode==='catalog')return [
     {id:'a',title:'基础突破',word_count:25,done:24,unknown:12},
     {id:'b',title:'进阶提升',word_count:25,done:0,unknown:0}
    ];
    if(action==='rw_recall_source'&&body.p_mode==='book')return {title:body.p_library==='a'?'基础突破':'进阶提升',words:Array.from({length:25},(_,i)=>({n:i+1,en:i?'environment':'protect',zh:i?'环境':'保护',familiar:body.p_student==='2'&&body.p_library==='a'&&i<24?i%2===1:null}))};
    if(action==='rw_recall_source'&&body.p_mode==='week')return {week:'2026-12-14',extra:0,words:body.p_student==='2'?
      Array.from({length:23},(_,i)=>({en:i?'environment':'protect',zh:i?'环境':'保护',pos:i?'n.':'v.'})):[]};
    return []
   };
   window.fixture=api;await teacher(api)
  });
  const click=sel=>width<900?p.tap(sel):p.click(sel);
  await click('.to-title');await click('.to-recall');
  const ui=p.locator('#teacher-recall'),q=sel=>ui.locator('#'+sel);
  const tap=id=>width<900?q(id).tap():q(id).click();
  const focus=async()=>assert(await q('input').evaluate(e=>e===e.getRootNode().activeElement));
  await q('start').waitFor();
  assert.equal(await ui.getAttribute('data-grading-version'),'meaning-1219-v2');
  if(process.env.SHOTS)await p.screenshot({path:'/tmp/rw-setup'+width+'.png'});
  await q('studentSelect').selectOption('1');assert(await q('start').isDisabled());
  await q('studentSelect').selectOption('2');
  await tap('start');await focus();
  if(process.env.SHOTS)await p.screenshot({path:'/tmp/rw-trial'+width+'.png'});
  assert.equal(await q('word').innerText(),'保护');
  assert.equal(await q('bars').locator('i').count(),10);
  assert(await ui.evaluate(e=>e.scrollWidth<=e.clientWidth));
  if(audio&&width===390){
   // Use browser WebAssembly, serving the exact same packaged assets over mocked GETs.
   await p.route('**/media/rw-oral-v1/*',route=>{
    const name=route.request().url().split('/').pop();
    return route.fulfill({path:audio+'/'+name,contentType:name.endsWith('js')?'application/javascript':'application/octet-stream',headers:{'Access-Control-Allow-Origin':'*'}})
   });
   await p.evaluate(()=>{
    Object.defineProperty(window,'SpeechRecognition',{value:undefined});
    Object.defineProperty(window,'webkitSpeechRecognition',{value:undefined});
   });
   for(const [lang,word] of [['en','protect'],['zh','保护']]){
    if(lang==='zh')await tap('en');
    await p.evaluate(data=>{
      navigator.mediaDevices.getUserMedia=async()=>{
       const ctx=new AudioContext(),device=ctx.createMediaStreamDestination();
       const raw=Uint8Array.from(atob(data),s=>s.charCodeAt(0));
       const src=ctx.createBufferSource();src.buffer=await ctx.decodeAudioData(raw.buffer);
       src.connect(device);src.start(ctx.currentTime+0.35);window.syntheticStream=device.stream;return device.stream
      }
    },require('fs').readFileSync(audio+'/'+lang+'.wav').toString('base64'));
    await tap('mic');await tap('enable');
    await ui.locator('#mic[data-mode="idle"]').waitFor({timeout:45000});
    assert.match(await q('mic').innerText(),/开始录音/);
    await tap('mic');
    await ui.locator('#mic[data-mode="listening"]').waitFor({timeout:45000});
    await p.waitForTimeout(1400);
    if(await q('mic').getAttribute('data-mode')==='listening')await tap('mic');
    await ui.locator('#mic[data-mode="idle"]').waitFor({timeout:8000});
    console.log(lang,await q('input').inputValue(),await q('hint').innerText());
    assert.equal(await q('input').inputValue(),word);
    assert(await p.evaluate(()=>window.syntheticStream.getTracks().every(t=>t.readyState==='ended')));
    await tap('send')
   }
   await tap('cn');await q('input').focus();
  }else{
   await p.keyboard.type('protect');await tap('send');await focus();
   await tap('en');await focus();await p.keyboard.insertText('嗯，意思是：保，， 卫！！');await p.keyboard.press('Enter');await focus();
   await tap('cn')
  }
  assert.equal(await q('word').innerText(),'环境');
  await tap('skip');assert(await q('result').isVisible());await tap('advance');
  await tap('choose');await ui.locator('#groups button').last().click();
  assert.equal(await q('bars').locator('i').count(),3);
  for(let i=0;i<3;i++){await tap('skip');await tap('advance')}
  await tap('retry');assert(await q('entry').isVisible());
    await tap('leave');await tap('bookTab');await q('pick').waitFor();
  assert.match(await q('numbers').innerText(),/12 词/);
  if(process.env.SHOTS)await p.screenshot({path:'/tmp/rw-books'+width+'.png'});
  await tap('peek');assert.equal(await q('wordlist').locator('.row').count(),12);
  await q('details').locator('button').click();
  await q('lo').fill('2');await q('hi').fill('10');
  assert.match(await q('numbers').innerText(),/4 词/);
  await tap('all');assert.match(await q('numbers').innerText(),/9 词/);
  await q('lo').fill('11');assert(await q('start').isDisabled());
  await tap('whole');await tap('mine');await tap('start');await focus();
  await q('input').fill('protect');await tap('send');assert.match(await q('count').innerText(),/2 \/ 10/);
  await tap('leave');await tap('all');await tap('start');assert.match(await q('count').innerText(),/1 \/ 10/);
  await tap('leave');await tap('mine');await tap('start');assert.match(await q('count').innerText(),/2 \/ 10/);
  await tap('leave');await tap('pick');await q('search').fill('进阶');await q('catalog').locator('button').click();
  await q('pick').waitFor();assert(await q('start').isDisabled());
  await tap('all');assert.match(await q('numbers').innerText(),/25 词/);
  await q('studentSelect').selectOption('1');await q('pick').waitFor();
  assert(await q('start').isDisabled());
  await p.evaluate(()=>{window.delayOld=true});
  await q('studentSelect').selectOption('2');
  await p.waitForFunction(()=>!!window.resumeOld);
  await q('studentSelect').selectOption('1');await q('pick').waitFor();
  await p.evaluate(async()=>{window.resumeOld();window.delayOld=false;await new Promise(requestAnimationFrame)});
  assert(await q('start').isDisabled());
  assert.match(await q('numbers').innerText(),/没有已标记/);
  await tap('leave');await ui.waitFor({state:'detached'});
  await p.evaluate(async()=>{
   const {shelf}=await import('./student-shelf.mjs');
   document.body.innerHTML='<main></main>';
   const E=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text||'';n.className=cls||'';return n};
   const button=(text,fn,cls)=>{const b=E('button',text,cls);b.onclick=fn;return b};
   await shelf({api:async(path,method,body)=>{
    if(path.endsWith('rw_recall_source')){
     if(body.p_student!==null)throw Error('Unexpected student selection');
     return window.fixture(path,method,{...body,p_student:'2'});
    }
    return [];
   },app:document.querySelector('main'),E,button,row:()=>E('div'),active:()=>true,basic:{words:[],title:'基础词汇'},due:[]})
  });
  await click('.sh-banner button');await q('start').waitFor();assert(await q('roster').isHidden());
  await tap('start');await focus();assert.equal(await q('word').innerText(),'protect');
  assert(await q('cn').isHidden());assert.equal(await q('input').getAttribute('lang'),'zh-CN');
  if(audio&&width===390){
    await p.evaluate(()=>{
      window.realMic=navigator.mediaDevices.getUserMedia;
      navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')};
    });
    await tap('mic');await tap('enable');
    await ui.locator('#mic[data-mode="idle"]').waitFor();
    assert.match(await q('hint').innerText(),/权限/);
    assert(await q('input').isEnabled());
    await p.evaluate(()=>{navigator.mediaDevices.getUserMedia=window.realMic});
    await tap('mic');await ui.locator('#mic[data-mode="listening"]').waitFor();
    await p.waitForTimeout(1450);
    if(await q('mic').getAttribute('data-mode')==='listening')await tap('mic');
    await ui.locator('#mic[data-mode="idle"]').waitFor({timeout:8000});
    assert.equal(await q('input').inputValue(),'保护');
    await tap('send');assert.equal(await q('word').innerText(),'environment');
    console.log('PASS cached student microphone, denied, retry, recognition, submit');
  }
  await tap('leave');
  await tap('bookTab');await q('pick').waitFor();
  if(process.env.SHOTS)await p.screenshot({path:'/tmp/rw-student-books'+width+'.png'});
  await q('hi').fill('1');await tap('start');await focus();assert.match(await q('group').innerText(),/1 \/ 1/);
  assert.equal(await q('word').innerText(),'protect');assert.match(await q('mic').innerText(),/说中文/);
  await tap('skip');await tap('advance');await tap('retry');await q('input').fill('  保！ ，，卫。  ');await tap('send');
  assert.match(await q('headline').innerText(),/全部答对/);
  await tap('leave');await tap('leave');await ui.waitFor({state:'detached'});
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log('PASS',width,height);
  await p.close()
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
