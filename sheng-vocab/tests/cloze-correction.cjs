const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});try{
 const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('http://localhost/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);return r.fulfill(f?{contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(f)}:{contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><main></main>'})});
 await p.goto('http://localhost/');await p.evaluate(async()=>{
  const {studentForms}=await import('/word-form-cards.mjs');localStorage.setItem('rw-test-muted','1');window.answers=[];window.cursor=0;
  const qs=[{mode:'cloze',base:'consider',pos:'v.',phonetic:'/kənˈsɪdə/',example:'Please consider my idea.',study:true,options:['避免','考虑；认为','拒绝','建议']},{mode:'cloze',base:'avoid',study:true,options:['避免','考虑；认为','拒绝','建议']}];
  const api=async(_p,_m,{p_action,p})=>{if(p_action==='open')return {idx:cursor===2?null:cursor,first:0,total:2,question:qs[cursor]};if(p_action==='answer'){answers.push(p.answer);const correct=cursor===0?'考虑；认为':'避免';if(cursor===0){cursor++;return {ok:false,advance:true,word:correct,feedback_example:'Please consider my idea.',feedback_translation:'请考虑一下我的想法。'}}if(p.answer!==correct)return {ok:false,advance:false,word:correct};cursor++;return {ok:true,advance:true,word:correct}}};
  await studentForms(api,{id:'practice',title:'完形练习',cycle:true},()=>{});
 });
 await p.getByRole('button',{name:/A\.\s*避免/}).click();
 const right=p.locator('.wf-options .right'),wrong=p.locator('.wf-options .wrong');
 await right.waitFor();assert(await right.isEnabled());assert(await wrong.isDisabled());
 await p.getByText('请考虑一下我的想法。',{exact:true}).waitFor();await p.waitForTimeout(5600);
 assert((await p.locator('.wf-word').textContent())==='consider','wrong question auto advanced');assert.equal(await p.evaluate(()=>answers.length),1);
 for(const width of [320,390,768]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.querySelector('.wf-full').scrollWidth<=innerWidth),'horizontal overflow '+width)}
 await p.setViewportSize({width:390,height:844});await p.screenshot({path:'/tmp/rw-cloze-live-qa.png'});await right.click();await p.getByRole('button',{name:'朗读：avoid'}).waitFor();assert.equal(await p.evaluate(()=>answers.length),1,'confirmation scored again');
 await p.getByRole('button',{name:/B\.\s*考虑/}).click();await right.waitFor();assert.equal(await p.evaluate(()=>answers.length),2);await right.click();assert.equal(await p.evaluate(()=>answers.length),3,'non-advancing practice did not submit correct retry');
 assert.deepEqual(errors,[]);console.log('PASS no auto-advance on wrong, green confirmation, bilingual example, no duplicate scored answer, non-advanced retry, mobile widths');
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
