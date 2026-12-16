export async function dictation(api){
 const [dashboard,libs,testing]=await Promise.all(['rw_dashboard','rw_library_catalog','rw_test_roster'].map(r=>api('/rest/v1/rpc/'+r,'POST',{})));
 if(!libs.some(b=>b.category==='writing')||!dashboard.members.length)throw Error('请先添加作文词书和班级学生');
 const frame=document.createElement('iframe');
 frame.title='课堂默写';frame.allow='fullscreen';
 frame.style.cssText='position:fixed;inset:0;z-index:99999;width:100%;height:100%;border:0;background:white';
 const old=document.body.style.overflow,focus=document.activeElement;
 function exit(){frame.remove();document.body.style.overflow=old;focus?.focus()}
 frame.onload=()=>mount(frame.contentWindow,api,dashboard.members,libs,testing.groups,exit);
 frame.srcdoc=page;document.body.style.overflow='hidden';document.body.append(frame);frame.focus();
}
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>盛老师英语 · 课堂出题</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#eff5fc;color:#193657;font:14px/1.55 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif}main,header{max-width:990px;margin:auto;padding:0 22px}header,.row,.head,.step,footer{display:flex;align-items:center;gap:10px}header{height:70px}svg{width:32px}header b{font-size:16px}small,.sub{font-size:13px;color:#6a809a}header small{margin-left:auto}h1,h2,p{margin:0}h1{font-size:29px;letter-spacing:-1px;margin:6px 0 19px}h2{font-size:17px}.grid{display:grid;grid-template-columns:1fr 1.05fr;gap:18px}section,dialog{border:1px solid #dae6f4;border-radius:20px;background:white;padding:21px;color:inherit}section{box-shadow:0 7px 24px #12386505}.step{margin:19px 0 11px;font-weight:600;font-size:16px}.step:first-child{margin-top:0}.step b{font-size:13px;color:#1966c5;background:#e6f1ff;border-radius:8px;width:25px;text-align:center;line-height:25px}.head,footer{justify-content:space-between}button,input,select{font:inherit;border:1px solid #d7e3ef;color:inherit;background:white;padding:10px 11px;border-radius:10px;min-width:0}button,select{cursor:pointer}button:disabled{opacity:.4;cursor:default}button:hover:not(:disabled){border-color:#3782e6}select,input{width:100%}.row>*{flex:1}.row input{text-align:center}.row span{flex:none}.row{margin:9px 0}.on{background:#eaf3ff;color:#155dbb;border-color:#4087e0;font-weight:600}.type{padding:9px 0}.type strong{display:block;font-size:20px}.scope{color:#1369ca;background:#edf5ff;font-size:12px;padding:3px 9px;border-radius:7px}.primary{background:#1868d0;color:white;border:none;font-weight:600;padding:13px 22px}.plain{color:#1665bf;background:none;border:none;padding:6px;font-weight:500}.progress{height:7px;border-radius:8px;display:flex;overflow:hidden;margin:13px 0}.progress i{background:#3279de}.progress i+i{background:#15ab99}.progress i+i+i{background:#9b85e9}.legend{font-size:13px;display:flex;gap:18px;margin-bottom:17px}.legend span:before{content:'';display:inline-block;background:#3279de;width:8px;height:8px;border-radius:50%;margin-right:5px}.legend span+span:before{background:#15ab99}.legend span+span+span:before{background:#9b85e9}#list{overflow:auto;height:289px}.item{border-bottom:1px solid #ebf0f6;padding:10px 3px;display:flex;align-items:center;gap:12px;min-height:48px}.item small{width:24px}.item b{flex:1;font-weight:500}.item em{font-style:normal;font-size:12px;color:#256ac4;background:#eef5ff;padding:3px 7px;border-radius:6px}.item em.a1{color:#078575;background:#e4f7f1}.item em.a2{color:#795ac0;background:#f1edff}.item input{width:17px;height:17px;accent-color:#1765cb}footer{margin-top:18px}.right{display:flex;flex-direction:column}.right footer{margin-top:auto;padding-top:15px}.sub{margin-top:12px}.num{color:#1764c0}dialog{width:min(94vw,520px);padding:24px}dialog::backdrop{background:#112d5090}dialog h1{margin:34px 0;text-align:center;letter-spacing:0}dialog input{font-size:18px;padding:14px}#msg{min-height:45px;padding:9px 0;color:#147962}.danger{color:#bd4d38!important}.link{color:#2164ac;font-size:13px}.pick{margin-top:17px;padding-top:14px;border-top:1px solid #e5edf6}#list p{padding:30px 8px}.right .head{margin-bottom:5px}.step small{margin-left:auto;font-weight:400}.footnote{text-align:center;color:#73859a;font-size:12px;margin:17px auto} @media(max-width:760px){.grid{grid-template-columns:1fr}main,header{padding:0 13px}section{padding:16px}header{height:54px}h1{font-size:24px;margin-bottom:12px}.step{margin-top:13px}#list{height:205px}.row{gap:5px}button,select{padding:10px 6px}.primary{padding:12px 14px}.right footer{position:sticky;bottom:0;padding:10px 0;background:white}.legend{gap:10px}dialog h1{font-size:22px}}
[hidden]{display:none!important}#pop{position:fixed;inset:0;z-index:80;background:#f4f8ff;display:flex;flex-direction:column;padding:clamp(12px,3vw,50px);color:#14365e;overflow:auto}.boardHead,.controls,.brand{display:flex;align-items:center;gap:12px}.brand{font:bold italic 35px Georgia;color:#175fc3}.brand span{font:700 14px Arial;letter-spacing:1px}#topic{margin-right:auto;border-left:1px solid #c6d6eb;padding-left:15px;font-size:clamp(14px,1.6vw,24px)}.boardHead button{background:none;color:#47658a}.track{height:6px;background:#e1ebfa;border-radius:7px;margin-top:18px}#bar{height:100%;border-radius:7px;background:#2672dc}#screen{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:clamp(15px,4vh,40px);padding:28px 0}#pos{font-size:clamp(18px,2.3vw,32px);font-weight:600;color:#1b63bf}#cue{font-size:clamp(38px,min(8.8vw,14vh),148px);font-weight:750;line-height:1.3;letter-spacing:.02em;text-wrap:balance}#cue.long{font-size:clamp(30px,min(5.8vw,10vh),100px)}#solution{font:600 clamp(26px,4.7vw,88px)/1.2 Arial;color:#087767;overflow-wrap:anywhere;max-width:100%}.controls{justify-content:center}.controls button{padding:14px 25px;min-width:146px;font-weight:600;font-size:17px}.keys{text-align:center;margin-top:15px;color:#647d9c;font-size:13px}body.present{overflow:hidden}body.present>main,body.present>header{display:none}
@media(max-width:700px){.brand span,.keys{display:none}.boardHead{gap:6px}.boardHead button{padding:8px 6px;font-size:12px;white-space:nowrap}#topic{padding-left:6px;font-size:12px}.controls{gap:6px;padding-bottom:env(safe-area-inset-bottom)}.controls button{flex:1;min-width:0;padding:13px 2px;font-size:14px}.brand{font-size:24px}}
#pop{padding:clamp(10px,2.4vh,32px) 3vw}#screen{min-height:0;padding:1.6vh 0 2vh;gap:1.4vh}#pos{font-size:clamp(14px,2.7vh,31px)}#cue{flex:1;width:100%;display:grid;grid-auto-flow:column;grid-template-rows:repeat(var(--rows),minmax(0,1fr));grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:1.2vh 2vw;min-height:0;letter-spacing:0;text-align:left;font-size:inherit}#cue.end{display:grid;place-items:center;font-size:6vw}#cue .pair{display:flex;align-items:center;gap:1.35vw;border-radius:1.1vw;background:white;border:1px solid #dce8f7;padding:0 1.45vw;min-height:0}#cue .serial{color:#2265c6;font:600 clamp(14px,2.1vw,44px) Arial}#cue .word{flex:1;line-height:1.21;min-width:0;overflow-wrap:anywhere;text-wrap:pretty}#cue .translation{display:block;font:600 .83em/1.18 Arial;color:#087767;margin-top:.28vh}#reveal[hidden]{display:none}.track{margin-top:1.5vh}.controls button{padding-block:1.3vh}.keys{margin-top:1vh}@media(max-height:560px){.keys{display:none}.boardHead button,.controls button{padding-block:4px}.brand{font-size:19px}.controls button{font-size:13px}}@media(max-aspect-ratio:4/5){#cue .pair{border-radius:9px;padding-inline:3vw;gap:3vw}}
#choose,#catalog button{display:flex;align-items:center;gap:10px;text-align:left;width:100%;margin-bottom:10px}
#choose{color:#1358ac;background:#eff6ff;border-color:#adcefb}#choose span,#catalog span{margin-left:auto;white-space:nowrap}#choose svg{width:23px;flex:none}
#shelf{width:min(450px,94vw)}#shelf::backdrop{background:#122b49a6}#catalog small{display:block;font-weight:400;margin-top:3px}#counts label{min-width:0;font-weight:600}#counts small{font-size:12px;margin-left:5px;font-weight:400}#counts input{margin-top:5px;font-size:20px;color:#145fc6;font-weight:600;padding:5px;border-color:#85b8ff}#counts input:read-only{border-color:transparent;background:#f2f6fb;color:#193657}
@media(min-width:800px){header{height:52px}h1{margin:0 0 10px}.step{margin:14px 0 8px}.row{margin:7px 0}select,button,input{padding:8px}}
@media(max-width:480px){#counts small{display:block;margin:0}#grades button{padding:6px 2px}}
</style><body>
<header><svg xmlns="http://www.w3.org/2000/svg" viewBox="194 196 867 678" role="img" aria-label="盛老师英语 S 标志"><path fill="#1764C0" d="M1037 220 956 368H640C558 368 518 394 518 430C518 462 542 468 600 468H778C918 468 974 508 974 593C974 734 849 850 677 850H218L317 698H666C729 698 769 676 769 639C769 609 746 606 690 606H526C402 606 323 567 323 477C323 335 461 220 626 220Z"/></svg><b>盛老师词汇训练</b><small><button class="plain" id="exit">‹ 返回教学概览</button></small></header>
<main><div class="link">教学概览　 /　 课堂出题</div><h1>课堂默写 <span class="scope">投屏版</span></h1>
<div class="grid"><section>
<div class="step"><b>1</b>选择班级与学生</div>
<div class="row"><select id="group" aria-label="班级"></select><select id="student" aria-label="学生"></select></div>
<div class="step"><b>2</b>选择作文单词书</div>
<button id="choose" aria-haspopup="dialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg><strong id="title"></strong><span>换书 ›</span></button>
<dialog id="shelf"><div class="head"><h2>选择作文单词书</h2><button class="plain" onclick="$('shelf').close()">关闭</button></div><div class="row" id="grades"></div><div id="catalog"></div><small>换书后重新生成试题</small></dialog>
<select id="book" aria-label="话题"></select>
<div class="row" id="modes"><button class="on">仅生词</button><button>全部词条</button><button>上次错题</button></div>
<div class="row"><span>第</span><input aria-label="起始序号" id="lo" type="number" value="1"><span>至</span><input aria-label="截止序号" id="hi" type="number" value="1"><span>条</span><button class="plain" onclick="allRange()">全范围</button></div>
<div class="step"><b>3</b>默写内容<button class="plain" style="margin-left:auto;font-size:14px" onclick="render(true)">↻ 重新抽题</button></div>
<div class="row" id="switch"><button class="on" onclick="format(false)">默认配比</button><button onclick="format(true)">自定义题量</button></div>
<div class="row" id="counts"><label>单词<small id="left0"></small><input type="number" min="0" step="1" inputmode="numeric" aria-label="单词数量" id="n0" onfocus="this.select()" readonly value="6"></label><label>短语<small id="left1"></small><input type="number" min="0" step="1" inputmode="numeric" aria-label="短语数量" id="n1" onfocus="this.select()" readonly value="3"></label><label>句子<small id="left2"></small><input type="number" min="0" step="1" inputmode="numeric" aria-label="句子数量" id="n2" onfocus="this.select()" readonly value="1"></label></div>
<small id="hint"></small></section>
<section class="right"><div class="head"><h2>试题预览　<span id="sum" class="num"></span></h2><button class="plain" id="show">显示英文</button></div>
<button hidden class="plain" id="retry">重新加载</button><small id="meta" role="status"></small><div class="progress" id="progress"></div><div class="legend" id="legend"></div>
<div id="list"></div><footer><small>每组最多 10 题</small><button class="primary" id="go">开始投屏展示　›</button></footer></section></div>
<p class="footnote">仅供投屏 · 学生在纸上作答，不记录成绩</p></main>
<div id="pop" hidden role="dialog" aria-modal="true" aria-label="课堂展示">
<div class="boardHead"><div class="brand">S <span>SHANE ENGLISH</span></div><span id="topic"></span><button id="full">全屏</button><button id="leave">退出展示</button></div>
<div class="track"><div id="bar"></div></div>
<div id="screen"><div id="pos"></div><div id="cue"></div><div id="solution" hidden></div></div>
<div class="controls"><button id="back">‹　上一组</button><button id="reveal">显示答案</button><button class="primary" id="next">下一组　›</button></div>
<div class="keys">← → 切换组　·　空格显示或隐藏整组答案　·　Esc 退出</div></div>
</body></html>`;
function mount(window,api,members,libs,tests,exit){
const document=window.document;

const $=id=>document.getElementById(id);

const names=['单词','短语','句子'],pop=$('pop'),defaults=[6,3,1],custom=[...defaults];
let visible=false,picked=[],set=[],index=0,showing=false,mode=1,manual=false,current,entries=[],order=[],words=[],version=0,pending='';
const gradeOf=s=>Number(s.match(/G([789])/i)?.[1])||['七','八','九'].reduce((a,n,i)=>s.includes(n+'年级')?7+i:a,0);
const grade=()=>gradeOf($('group').value);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const option=(label,value)=>new window.Option(label,value);
const library=libs.filter(b=>b.category==='writing').map(b=>({...b,g:gradeOf(b.title),name:b.title.replace(/^.*?年级[ ｜·]+/,'').replace(/^[0-9]+秋/,'').replace(/[｜·].*?词.*$/,'').trim()}));
function title(b){return (b.g?'G'+b.g+' 作文 · ':'')+(b.title.includes('作文话题')?b.title.match(/作文(话题\s*\d+)/)?.[1]||b.title:b.title.includes('｜写作｜')?'期末话题词库':b.title)}
function students(){
 const group=$('group').value,roster=members.filter(m=>(m.cohort||'待分班')===group);
 $('student').replaceChildren(option('全体学生',''),...roster.map(m=>option(m.display_name,m.user_id)),...(tests.find(t=>t.cohort===group)?.students||[]).map(m=>option('测试 · '+m.name,m.id)));
 setMode();
 const options=library.filter(b=>b.g===grade());
 choose(library.indexOf(options.sort((a,b)=>b.word_count-a.word_count)[0]||library[0]))
}
function setMode(){
 const all=!$('student').value;mode=all?1:0;
 [...$('modes').children].forEach((b,i)=>{b.classList.toggle('on',i===mode);b.textContent=(all?['全班生词','全部词条','全班错题']:['仅生词','全部词条','上次错题'])[i]})
}
function changeStudent(){setMode();choose(library.indexOf(current))}
function shelf(g){
 $('grades').innerHTML=[7,8,9,0].map((k,i)=>'<button class="'+(g===k?'on':'')+'" onclick="shelf('+k+')">'+['七年级','八年级','九年级','全部'][i]+'</button>').join('');
 $('catalog').innerHTML=library.map((b,i)=>g&&b.g!==g?'':'<button class="'+(current===b?'on':'')+'" onclick="choose('+i+')"><div>'+esc(title(b))+'<small>'+esc(b.title)+'</small></div><span>'+(current===b?'✓ 已选':'选择 ›')+'</span></button>').join('')||'<p>此年级暂无作文词书，可切换到全部。</p>'
}
$('choose').onclick=()=>{shelf(current.g);$('shelf').showModal()};
$('retry').onclick=()=>choose(library.indexOf(current));
async function choose(i){
 const stamp=++version; current=library[i];$('title').textContent=title(current);
 $('shelf').close();$('retry').hidden=true;$('book').disabled=true;$('book').replaceChildren();
 pending='正在读取词书…';words=[];entries=[];order=[];picked=[];render();
 try{
 const data=await api('/rest/v1/rpc/rw_teacher_dictation','POST',{p_library:current.id,p_cohort:$('group').value,p_student:$('student').value||null});
 if(stamp!==version)return;
 words=data.map((v,j)=>({...v,i:j+1,type:['word','phrase','sentence'].indexOf(v.kind),topics:v.topics||[]})).filter(w=>w.en&&w.zh&&w.type>=0);
 const topics=[...new Set(words.flatMap(w=>w.topics))].sort((a,b)=>a.localeCompare(b,'zh-CN',{numeric:true}));
 $('book').replaceChildren(option('整本词书',''),...topics.map(t=>option(t,t)));
 $('book').disabled=false;pending='';scopeChange()
 }catch(e){if(stamp===version){pending='读取失败，请重试或重新选择班级。';$('retry').hidden=false;render()}}
}
function scopeChange(){
 const t=$('book').value;
 entries=words.filter(x=>!t||x.topics.includes(t)).map((x,i)=>({...x,i:i+1}));
 order=entries.slice();visible=false;$('show').textContent='显示英文';allRange()
}
function format(flag){
 manual=flag;[...$('switch').children].forEach((b,i)=>b.classList.toggle('on',i===+flag));
 names.forEach((_,j)=>{const el=$('n'+j);el.readOnly=!flag;el.value=(flag?custom:defaults)[j]});render()
}
names.forEach((_,j)=>$('n'+j).oninput=e=>{custom[j]=e.target.value;render()});
function allRange(){$('lo').value=1;$('hi').value=entries.length;render()}
function render(shuffle=false){
 if(pending){draw();$('list').textContent=pending;$('hint').textContent=$('meta').textContent='';names.forEach((_,i)=>$('left'+i).textContent='');return}
 const lo=+$('lo').value,hi=+$('hi').value;
 const valid=Number.isInteger(lo)&&Number.isInteger(hi)&&lo>=1&&hi<=entries.length&&lo<=hi;
 if(shuffle)for(let i=order.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
 const pool=order.filter(x=>valid&&x.i>=lo&&x.i<=hi&&(mode===1||(mode===0?x.unknown:x.wrong)));
 const wanted=(manual?custom:defaults).map(Number),bad=wanted.some((n,i)=>!Number.isSafeInteger(n)||n<0||$('n'+i).validity.badInput),short=[];
 picked=names.flatMap((n,j)=>{let a=pool.filter(x=>x.type===j);$('left'+j).textContent='可选 '+a.length;if(wanted[j]>a.length)short.push(n+'仅 '+a.length+' 题');return bad?[]:a.slice(0,wanted[j])}).map(x=>({...x,on:true}));
 $('meta').textContent=$('student').selectedOptions[0].textContent+'　·　范围内符合条件 '+pool.length+' 条';
 $('hint').textContent=!valid?'请输入 1 至 '+entries.length+' 之间的有效范围':bad?'请填写非负整数':short.length?short.join('，')+'，按实际数量出题。':manual?'不考的填 0，可直接输入各类题量。':'默认共 10 题，可切换自定义修改数量。';
 $('hint').style.color=bad||!valid||short.length?'#b2560c':'';draw()
}
function draw(){
const a=picked.filter(x=>x.on),num=names.map((_,j)=>a.filter(x=>x.type===j).length);
$('sum').textContent=a.length+' 题 · '+Math.ceil(a.length/10)+' 组';$('go').disabled=!a.length;
$('progress').innerHTML=num.map(n=>'<i style="flex:'+n+'"></i>').join('');
$('legend').innerHTML=names.map((v,i)=>'<span>'+v+' '+num[i]+'</span>').join('');
$('list').innerHTML=picked.map((x,i)=>'<label class="item"><input type="checkbox" '+(x.on?'checked':'')+'><small>'+String(x.i).padStart(2,'0')+'</small><b>'+esc(x.zh)+(visible?'<br><small>'+esc(x.en)+'</small>':'')+'</b><em class="a'+x.type+'">'+names[x.type]+'</em></label>').join('')||'<p>暂无符合条件的词条，请调整范围或题量。</p>'}
$('group').onchange=students;$('student').onchange=changeStudent;$('book').onchange=scopeChange;['lo','hi'].forEach(k=>$(k).oninput=()=>render());
[...$('modes').children].forEach((b,i)=>b.onclick=()=>{mode=i;[...$('modes').children].forEach((v,j)=>v.classList.toggle('on',i===j));render()});
$('show').onclick=()=>{visible=!visible;$('show').textContent=visible?'隐藏英文':'显示英文';draw()};
const groupSize=10,groups=()=>Math.ceil(set.length/groupSize);
function fit(){
 const cue=$('cue');if(pop.hidden||index>=groups())return;
 const count=cue.children.length,cols=count>5&&!window.matchMedia('(max-aspect-ratio:4/5)').matches?2:1;
 cue.style.setProperty('--cols',cols);cue.style.setProperty('--rows',Math.ceil(count/cols));
 for(const cell of cue.children){
  let word=cell.lastChild,sz=Math.floor(Math.min(cell.clientHeight*(showing?.37:.55),window.innerWidth*(cols===1?.065:.034)));
  do{word.style.fontSize=sz+'px';sz--}while(sz>7&&(word.offsetHeight>cell.clientHeight-3||word.scrollWidth>word.clientWidth));
 }
}
function paint(reveal=false){
 showing=reveal;const n=groups(),start=index*groupSize,items=set.slice(start,start+groupSize),end=index>=n,cue=$('cue');
 $('pos').textContent=end?'共 '+n+' 组 · '+set.length+' 题':'第 '+(index+1)+' / '+n+' 组　·　第 '+(start+1)+'–'+(start+items.length)+' 题　/　共 '+set.length+' 题';
 cue.replaceChildren();cue.classList.toggle('end',end);
 if(end)cue.textContent='默写结束，请交卷';
 items.forEach((x,i)=>{const cell=document.createElement('div'),num=document.createElement('span'),word=document.createElement('div');
 cell.className='pair';num.className='serial';num.textContent=String(start+i+1).padStart(2,'0');word.className='word';word.textContent=x.zh;
 if(showing){const en=document.createElement('span');en.className='translation';en.textContent=x.en;word.append(en)}
 cell.append(num,word);cue.append(cell)});
 $('bar').style.width=100*Math.min(index+1,n)/n+'%';$('back').disabled=index===0;$('reveal').hidden=end;
 $('reveal').textContent=showing?'隐藏答案':'显示答案';$('next').textContent=end?'返回出题':index===n-1?'结束默写':'下一组　›';fit()
}
window.addEventListener('resize',fit);new window.ResizeObserver(fit).observe($('screen'));
$('go').onclick=()=>{set=picked.filter(x=>x.on);if(!set.length)return;index=0;
$('topic').textContent=$('group').value+' · '+$('book').selectedOptions[0].textContent;
pop.hidden=false;document.body.classList.add('present');paint();$('next').focus()};
function leave(){if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});pop.hidden=true;document.body.classList.remove('present');$('go').focus()}
$('leave').onclick=leave;$('next').onclick=()=>{if(index===groups())return leave();index++;paint()};$('back').onclick=()=>{if(index>0){index--;paint()}};
$('reveal').onclick=()=>{if(index<groups())paint(!showing)};
$('full').hidden=!document.fullscreenEnabled;$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await pop.requestFullscreen()}catch{$('full').hidden=true}};
document.onfullscreenchange=()=>{$('full').textContent=document.fullscreenElement?'退出全屏':'全屏'};
document.addEventListener('keydown',e=>{if(pop.hidden||e.altKey||e.ctrlKey||e.metaKey)return;let k={ArrowRight:'next',ArrowLeft:'back',' ':'reveal',Escape:'leave'}[e.key];if(k){e.preventDefault();if(!e.repeat)$(k).click()}});
Object.assign(window,{choose,format,shelf,allRange,render});
$('list').onchange=e=>{const i=[...$('list').querySelectorAll('input')].indexOf(e.target);if(i>=0){picked[i].on=e.target.checked;draw()}};
$('group').replaceChildren(...[...new Set(members.map(m=>m.cohort||'待分班'))].sort((a,b)=>(gradeOf(a)||10)-(gradeOf(b)||10)).map(g=>option(g,g)));
$('exit').onclick=exit;
students();
}
