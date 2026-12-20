// Run against an independently built static site. Simulated tasks only.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.RECALL_URL||'http://127.0.0.1:18963/';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const [width,height] of [[390,844],[768,1024],[1280,720],[375,380]]){
   const p=await browser.newPage({viewport:{width,height},isMobile:width<900,hasTouch:width<900});
   p.setDefaultTimeout(5000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base+'teacher.css');
   await p.evaluate(async()=>{
    document.head.innerHTML='<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="./style.css">';
    document.body.innerHTML='<main></main>';
    const {weeklyStudent}=await import('./weekly.mjs'),{studentWeek}=await import('./teacher-weekly.mjs');
    const data={week:'2026-12-21',today:'2026-12-23',cohort:'模拟班级',targets:[],items:[]};
    const items=[1,2,3].map(n=>({date:'2026-12-'+(21+n),id:String(n),kind:'form',title:'生词口答 · 第 '+n+' 天',cycle:true,recall:true,part:n,total:n===2?11:1,done:0,complete:false,upcoming:n===3}));
    items.push({id:'review',pool:true,kind:'form',title:'生词复习',total:1,done:1,complete:true,date:data.today});
    const status={},seen={};window.attempts=[];window.progress=()=>studentWeek({items,oral:[]},data.today).percent;
    const api=async(path,method,body)=>{
     if(path.endsWith('/rw_weekly'))return data;
     if(path.endsWith('/rw_pinned'))return {tasks:[]};
     if(path.endsWith('/rw_form_cards'))return [...items,{book_goal:true,week_summary:true,pool_info:{required:13,total:13,reviewed:1,remaining:0,extra:0,chosen:0}}];
     if(!path.endsWith('/rw_recall_task'))throw Error(path);
     const {task,idx,id,answer}=body.p,row=items.find(i=>i.id===task),words=status[task]??=Array.from({length:row.total},(_,i)=>({en:'protect'+i,zh:'保护',pos:'v.',passed:null}));
     if(body.p.direction!=='en-zh')throw Error('direction missing');
     if(body.p_action==='open')return {direction:'en-zh',words:structuredClone(words)};
     attempts.push(id);
     if(seen[id])return seen[id];
     const ok=answer==='保护';seen[id]={ok};words[idx].passed=ok;
     if(ok){row.done++;row.complete=row.done===row.total}
     if(attempts.length===1)throw Error('网络超时');
     return {ok};
    };
    const button=(text,fn,cls)=>{const n=document.createElement('button');n.textContent=text;n.className=cls||'';n.onclick=fn;return n};
    const refresh=()=>weeklyStudent({api,app:document.querySelector('main'),button,active:()=>true,refresh});
    await refresh();
   });
   const ui=p.locator('#teacher-recall'),q=id=>ui.locator('#'+id);
   const answer=async()=>{await q('input').fill('保护');await q('send').click()};
   assert.equal(await p.evaluate(()=>progress()),25);
   await p.locator('.wk-advance summary').click();
   await p.locator('.wk-advance .wk-task').filter({hasText:'第 3 天'}).click();
   await q('input').waitFor();await q('leave').click();
   await p.locator('.pr-top').click();
   assert(await p.locator('.pr-sheet .pr-line').filter({hasText:'第 3 天'}).isEnabled());
   await p.locator('.pr-sheet .pr-line').filter({hasText:'第 2 天'}).click();
   await q('input').waitFor();assert(await q('input').evaluate(e=>e.getRootNode().activeElement===e));
   assert.equal(await q('bars').locator('i').count(),10);assert(await ui.evaluate(e=>e.scrollWidth<=e.clientWidth));
   assert.equal(await q('word').innerText(),'protect0');assert.equal(await q('input').getAttribute('lang'),'zh-CN');
   assert(await q('cn').isHidden());assert.match(await q('mic').innerText(),/说中文/);
   await answer();assert.equal(await q('send').innerText(),'重试');await q('send').click();
   assert(await p.evaluate(()=>attempts.length===2&&attempts[0]===attempts[1]));
   await q('skip').click();await q('advance').click();await q('leave').click();
   await p.locator('.wk-task').filter({hasText:'继续口答'}).click();
   assert.equal(await q('word').innerText(),'protect2');
   for(let i=2;i<10;i++)await answer();
   assert(await q('next').isHidden());await q('retry').click();
   assert.equal(await q('word').innerText(),'protect1');await answer();await q('next').click();
   assert.equal(await q('bars').locator('i').count(),1);await answer();await q('next').click();
   assert.equal(await p.evaluate(()=>progress()),50);
   await p.locator('.wk-overdue').click();await p.locator('.wk-makeup .wk-task').click();await answer();await q('next').click();
   assert.equal(await p.evaluate(()=>progress()),75);await p.locator('.wk-overdue').waitFor({state:'detached'});
   assert.match(await p.locator('.pr-top').innerText(),/3 \/ 4/);assert.deepEqual(errors,[]);
   console.log('PASS weekly oral',width,height);await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
