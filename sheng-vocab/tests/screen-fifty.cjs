// Run against a built site with synthetic students and no writes to production.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
 const page=await browser.newPage({viewport:{width:390,height:780},hasTouch:true,isMobile:true})
 page.setDefaultTimeout(3800)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/class-ui.mjs*',r=>r.fulfill({contentType:'text/javascript',body:''}))
 await page.route('**/reading-audio.mjs*',r=>r.fulfill({contentType:'text/javascript',body:'export function speak(){};export function quiet(){}'}))
 await page.goto(process.env.RECALL_URL||'http://127.0.0.1:18973/')
 await page.evaluate(async()=>{
  const {bookScreening}=await import('./book-screening.mjs?v=screen50-1222b')
  const {createDataClient}=await import('./data-client.mjs?v=screen50-1222')
  const book={id:'demo',title:'基础突破词汇手册512',category:'reading',words:Array.from({length:512},(_,i)=>({en:'word'+(i+1),zh:'词义'+(i+1),phonetic:'/wɜːd/',pos:'n.'}))}
  window.checked=0
  window.rows=new Map()
  window.seed=n=>{rows.clear();for(let i=0;i<n;i++)rows.set(i,true)}
  window.openTest=async(opts={})=>{
   const call=async(a,p)=>{
    if(a==='list')return {rows:[...rows].map(([index,familiar])=>({index,familiar,decided:true,word:book.words[index].en,meaning:book.words[index].zh}))}
    if(window.fail){window.fail=false;throw Error('网络重试')}
    const w=book.words[p.p_index]
    if(a==='reveal')return {word:w.en,meaning:w.zh,token:'test'}
    if(a==='confirm'&&p.p_token!=='test')throw Error('no confirm token')
    rows.set(p.p_index,a==='confirm');return {ok:true}
   }
   const api=createDataClient(async(_,m,p)=>call(p.p_action,p),opts.user||'test')
   await bookScreening({api,book:{...book,category:opts.writing?'writing':'reading'},indices:opts.indices,
    screenCall:opts.indices?call:undefined,taskKey:opts.indices?'sub':undefined,
    assessment:opts.exam?{call,finish:()=>({}),onResult:()=>{}}:undefined,
    nextScreen:opts.exam?undefined:async()=>{checked++;return null}})
  }
  seed(48);await openTest()
 })
 const at=s=>page.locator('.bs-dialog '+s),click=s=>at(s).click(),txt=s=>at(s).innerText()
 const check=async n=>assert.equal(await txt('.bs-word'),'word'+n)
 const fit=async()=>{const dims=await page.locator('.bs-dialog').evaluate(d=>[d.scrollWidth-d.clientWidth,d.scrollHeight-d.clientHeight]);assert(dims.every(x=>x<=1),'overflow '+dims)}
 const next=async n=>page.evaluate(async num=>{
  for(let i=0;i<num;i++){
   const b=document.querySelector('.bs-no');if(!b||b.disabled)throw Error('unexpected stop '+i)
   b.click();await new Promise(r=>setTimeout(r,0))
  }
 },n)
 await check(49);assert(await page.evaluate(()=>!!document.getElementById('book-screening-css').sheet));assert.equal(await txt('.bs-book'),'基础突破 512')
 if(process.env.CRM_SCREEN)await page.screenshot({path:'/tmp/rw-zhgrade/first50.png'})
 await click('.bs-yes');await click('.bs-yes');await check(50)
 await page.evaluate(()=>window.fail=true);await click('.bs-no');assert.equal(await txt('.bs-message'),'网络重试');await check(50)
 await click('.bs-no');assert.match(await txt('.bs-card'),/第 1 组已完成/)
 if(process.env.CRM_SCREEN)await page.screenshot({path:'/tmp/rw-zhgrade/next50.png'})
 assert.equal(await page.evaluate(()=>checked),0)
 await click('.bs-prior');await check(50);await click('.bs-yes');await click('.bs-yes')
 assert.match(await txt('.bs-counts'),/熟悉 50/)
 await click('.bs-custom')
 for(const [width,height] of [[320,568],[390,780],[768,900],[1280,850]]){
  await page.setViewportSize({width,height})
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  await fit()
 }
 await at('input').fill('463');await click('.bs-actions .bs-learn');assert(await at('input').isVisible())
 await at('input').fill('3');await click('.bs-actions .bs-learn');await check(51)
 await click('.bs-no');await click('.bs-pause');await click('.bs-actions .bs-rest')
 await page.evaluate(()=>openTest());await check(52)
 await next(2);assert.match(await txt('.bs-card'),/本轮已完成/)
 await click('.bs-actions .bs-rest');await click('.bs-actions .bs-learn');await check(54)
 await click('.bs-pause');await click('.bs-pause');await check(54)
 await next(47);assert.match(await txt('.bs-card'),/第 2 组已完成/)
 await click('.bs-actions .bs-learn');await check(101);await next(50)
 assert.match(await txt('.bs-card'),/第 3 组已完成/)
 await click('.bs-back')
 await page.evaluate(async()=>{seed(499);await openTest()})
 await click('.bs-no');assert.equal(await txt('.bs-actions .bs-learn'),'再筛 12 个')
 await click('.bs-actions .bs-learn');assert.match(await txt('.bs-tag'),/11 \/ 11.*1 \/ 12/)
 await next(12);assert.equal(await page.evaluate(()=>checked),1);assert.equal(await page.evaluate(()=>rows.size),512)
 await click('.bs-back')
 await page.evaluate(async()=>{seed(0);await openTest({indices:Array.from({length:51},(_,i)=>i+30),writing:true})})
 await click('.bs-no');await click('.bs-pause');await click('.bs-pause')
 assert.equal(await txt('.bs-word'),'词义32')
 await click('.bs-back')
 await page.evaluate(async()=>{seed(49);await openTest({exam:true})})
 await click('.bs-no');await check(51);assert.equal(await at('.bs-pause').count(),0)
 await click('.bs-back')
 await page.evaluate(async()=>{seed(0);await openTest({user:'new'})})
 await page.setViewportSize({width:320,height:568});await fit()
 await click('.bs-yes');await fit()
 await click('.bs-prior');await next(50);await fit()
 await click('.bs-back')
 await page.evaluate(async()=>{
  const {pinnedStudent}=await import('./pinned-tasks.mjs?v=screen50-1222b')
  const host=document.createElement('div');document.body.append(host)
  const words=Array.from({length:512},(_,i)=>({en:'task'+i,zh:'词'+i}))
  const api=async(_,m,p)=>p.p_action==='list'?{rows:words.slice(0,49).map((w,index)=>({word:w.en,meaning:w.zh,index,decided:true,familiar:true}))}:{ok:true}
  api.loadBook=async()=>({words,id:'sample',title:'基础突破词汇手册512'})
  window.refreshes=0
  await pinnedStudent({api,host,active:()=>true,onRefresh:()=>window.refreshes++,data:{tasks:[{title:'基础突破512',kind:'screening',library:'sample',recipient:'test',done:49,total:512}]}})
  host.querySelector('summary').click();host.querySelector('button').click()
 })
 await at('.bs-word').waitFor();await click('.bs-no')
 assert.match(await txt('.bs-card'),/第 1 组已完成/)
 await click('.bs-actions .bs-rest');await click('.bs-actions .bs-rest')
 assert.equal(await page.evaluate(()=>refreshes),1)
 assert.deepEqual(errors,[])
 console.log('PASS 50-word screens, saving and retry, correction, custom goal after reopening, pause, full groups, tail, scope, translation, separate assessment, responsive layouts')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
