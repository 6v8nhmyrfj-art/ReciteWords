const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:320,height:568}});
  await page.goto((process.env.RECALL_URL||'http://127.0.0.1:18966/')+'teacher.css');
  await page.evaluate(async()=>{
   document.head.innerHTML='<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="./style.css">';
   document.body.innerHTML='<main></main>';
   const s={id:'x',round:0,offset_index:0,attempt:1,questions:[[{word:{en:'apple',zh:'苹果'}}],[{word:{en:'book',zh:'书'}}],[{word:{en:'cat',zh:'猫'}}]],answers:[],passed_rounds:[]};
   const api=async(path,method,p)=>{
    if(!path.endsWith('/rw_daily_oral_run')||p.p_payload.direction!=='en-zh')throw Error('unexpected request');
    if(p.p_action==='answer'){
     if(p.p_payload.text!==s.questions[s.round][0].word.zh)throw Error('wrong answer');
     s.passed_rounds.push({round:s.round+1});s.round++;
    }
    return structuredClone(s)
   };
   const {dailyOral}=await import('./daily-oral.mjs');await dailyOral(api,'2026-11-24');
  });
  for(const [width,en,zh] of [[320,'apple','苹果'],[375,'book','书'],[430,'cat','猫']]){
   await page.setViewportSize({width,height:667});
   assert.equal(await page.locator('h1').innerText(),en);
   assert.equal(await page.locator('input').getAttribute('lang'),'zh-CN');
   assert(await page.getByText('本机录音 · 说中文').isVisible());
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.locator('input').fill(zh);await page.getByText('提交答案').click()
  }
  await page.getByText('今日口头抽查已过关').waitFor();
  console.log('PASS daily oral, English cues, Mandarin input, three rounds, mobile widths')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
