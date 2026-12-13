const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});try{const p=await b.newPage(),errors=[];p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message));await p.route('http://localhost/**',r=>{const f=new URL(r.request().url()).pathname.slice(1);return r.fulfill(f?{contentType:f.endsWith('css')?'text/css':'text/javascript',body:fs.readFileSync(process.cwd()+'/'+f,'utf8')}:{contentType:'text/html',body:'<main></main>'})});await p.goto('http://localhost/');await p.evaluate(async()=>{
const {teacher}=await import('/teacher.mjs'),{createDataClient}=await import('/data-client.mjs');window.libs=[];window.tasks=[];window.requests=[];
const api=createDataClient(async(path,method,body)=>{requests.push(path);
if(path.includes('rw_dashboard'))return {members:[],checked:[],answers:[],learned:[]};
if(path.includes('rw_library_catalog'))return libs.map(({words,...r})=>({...r,word_count:words.length}));
if(path.includes('rw_task_catalog'))return tasks.map(({words,...r})=>({...r,word_count:words.length}));
if(path.includes('rw_libraries')){if(method==='POST')libs.push({id:'lib',updated_at:'v1',...body});if(method==='PATCH')libs[0]={...libs[0],...body,updated_at:'v2'};return libs}
if(path.includes('rw_tasks')){if(method==='POST')tasks.push({id:'task',...body});return tasks}return [];
},'teacher');await teacher(api,()=>{},document.createElement('form'));
});
const btn=name=>p.getByRole('button',{name,exact:true});
await btn('我的词库').click();await btn('新建词库').click();await p.getByLabel('词书名称').fill('Unit 1');
await p.getByLabel('用途').selectOption('写作');await p.getByLabel('批量录入').fill('apple\tn.\t苹果\tI eat an apple.\t我吃一个苹果。');
await btn('预览导入').click();await btn('确认导入').click();await p.locator('.sl-book').filter({hasText:'Unit 1'}).click();
await btn('编辑词书').click();await p.getByLabel('词书名称').fill('Unit 2');await btn('预览修改').click();await btn('确认保存').click();
await p.locator('.sl-book').filter({hasText:'Unit 2'}).click();await btn('关闭').click();
assert.equal(await p.evaluate(()=>requests.filter(p=>p.startsWith('/rest/v1/rw_libraries?id=')).length),2);
await btn('任务管理').click();await btn('＋ 布置任务').click();await p.getByLabel('任务名称').fill('写作任务');await btn('保存').click();
assert.equal(await p.evaluate(()=>tasks[0].words[0].en),'apple');assert.equal(await p.evaluate(()=>tasks[0].category),'writing');
assert.deepEqual(errors,[]);console.log('PASS lazy teacher catalog, version invalidation after edit, original task manager');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)})
