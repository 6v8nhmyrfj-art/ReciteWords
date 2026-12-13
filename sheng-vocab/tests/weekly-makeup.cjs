const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});try{
 const p=await b.newPage({viewport:{width:390,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('http://localhost/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);return r.fulfill(f?{contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(f)}:{contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><main></main>'})});
 await p.goto('http://localhost/');
 await p.evaluate(async()=>{const {weeklyStudent}=await import('/weekly.mjs'),app=document.querySelector('main');
 const item=(id,kind,date,done=0,target=id)=>({id,target,title:'基础突破词汇手册512',kind,date,total:10,done,start:1,end:10});
 const pack=(id,level,kind,date)=>({...item(id,'form',date),handbook_type:kind,book_level:level,cycle:true});
 const data={week:'2026-12-07',today:'2026-12-10',cohort:'七年级青云班',targets:[],items:[
 pack('study2',2,'study','2026-12-08'),pack('study1',1,'study','2026-12-08'),
 pack('review1',1,'review','2026-12-09'),item('form','form','2026-12-09'),
 item('test','test','2026-12-09'),item('done','review','2026-12-08',10),
 item('future','review','2026-12-11')],oral_dates:[]};
 const pin={id:'pin',title:'进阶提升243 · 全书生词筛选',kind:'screening',library:'lib',library_title:'进阶提升243',starts_on:'2026-12-08',done:3,total:5,complete:false};
 window.calls=[];const api=async(path,method,p)=>{calls.push({path,p});if(path.includes('rw_weekly'))return data;if(path.includes('rw_pinned'))return {tasks:[pin]};if(path.includes('rw_form_cards'))return [];if(path.includes('rw_screen_book'))return {rows:[]};throw Error(path)};
 api.loadBook=async()=>({id:'lib',title:'进阶提升243',words:[{en:'reach',zh:'到达',pos:'v.'}]});window.api=api;
 const button=(text,fn,cls)=>{const n=document.createElement('button');n.textContent=text;n.className=cls||'';n.onclick=fn;return n};
 await weeklyStudent({api,app,button,start:()=>{},active:()=>true,refresh:()=>{}});
 });
 assert.equal(await p.locator('.wk-today .wk-overdue').count(),1);await p.getByRole('button',{name:/补做任务.*5 项/}).click();
 const dialog=p.locator('.wk-makeup'),list=dialog.locator('.wk-three');await list.waitFor();
 assert.equal(await list.locator('.wk-task').count(),5);assert.equal(await list.locator('.wk-important').count(),1);assert.equal(await list.locator('.wk-important-tag').first().textContent(),'重要');
 await p.waitForFunction(()=>getComputedStyle(document.querySelector('.wk-makeup')).backgroundColor==='rgb(255, 255, 255)');
 assert.equal(await list.locator('.wk-task').nth(1).evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)');
 assert.equal(await list.locator('.wk-task').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 247, 247)');
 for(const width of [320,390,768]){await p.setViewportSize({width,height:844});assert(await list.evaluate(e=>{const rows=[...e.children];const b=e.getBoundingClientRect();return e.scrollHeight>e.clientHeight&&rows[2].getBoundingClientRect().bottom<=b.bottom+1&&rows[3].getBoundingClientRect().top>=b.bottom-1&&e.scrollWidth<=e.clientWidth+1}),'three card fit '+width)}
 await p.setViewportSize({width:390,height:844});await p.waitForFunction(()=>getComputedStyle(document.querySelector('.wk-makeup > .wk-between button')).backgroundColor==='rgb(255, 255, 255)');await p.screenshot({path:'/tmp/rw-makeup-1210.png'});
 await list.evaluate(e=>e.scrollTop=e.scrollHeight);assert(await list.locator('.wk-task').last().isVisible());
 await list.evaluate(e=>e.scrollTop=0);await list.locator('.wk-important').click();await p.locator('.bs-dialog').waitFor();assert((await p.evaluate(()=>calls)).some(x=>x.path.includes('rw_screen_book')));await p.getByRole('button',{name:'退出筛词'}).click();
 await p.evaluate(()=>api.readOnly=true);await p.getByRole('button',{name:/补做任务.*5 项/}).click();await p.locator('.wk-makeup .wk-task').first().click();await p.getByText('当前为教师只读查看。学生登录自己的账号后可以继续补做。').waitFor();
 assert.deepEqual(errors,[]);console.log('PASS 5 cards, actual pin red, three visible, scroll, 320/390/768 widths, screening route and teacher read-only');
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
