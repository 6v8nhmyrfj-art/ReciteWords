const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});try{
const p=await b.newPage({viewport:{width:390,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('http://localhost/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);return r.fulfill(f?{contentType:f.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(f)}:{contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><main></main>'})});
await p.goto('http://localhost/');await p.evaluate(async()=>{const {classroom}=await import('/classroom.mjs');localStorage.setItem('rw-test-muted','1');
const words=[{en:'consider',zh:'考虑',example:'Please consider my idea.',translation:'请考虑我的想法。',pos:'v.'},{en:'avoid',zh:'避免',example:'Avoid the mistake.',translation:'避免这个错误。',pos:'v.'},{en:'agree',zh:'同意'},{en:'allow',zh:'允许'}];
const session={id:'session',student:'test-id',mode:'reading',next_offset:0,questions:words.slice(0,2).map((word,i)=>({index:i+1,word,options:words}))};
const api=async(path,method,body)=>{if(body.p_action==='catalog')return {role:'student',member:{user_id:'test-id',display_name:'测试'},goals:[],libraries:[]};if(body.p_action==='begin')return session;throw Error(body.p_action)};
await classroom(api,{weeklyItem:'task',title:'完形基础突破512'});
});
await p.getByRole('button',{name:'避免',exact:true}).click();await p.getByText('看清例句后，点击绿色正确选项继续').waitFor();await p.waitForTimeout(1200);assert((await p.locator('.cr-word').textContent())==='consider');const right=p.locator('.cr-option.cr-correct');assert(await right.isEnabled());await right.click();await p.getByRole('button',{name:'朗读：avoid',exact:true}).waitFor();assert.deepEqual(errors,[]);console.log('PASS class cloze wrong stays and correct confirmation advances');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
