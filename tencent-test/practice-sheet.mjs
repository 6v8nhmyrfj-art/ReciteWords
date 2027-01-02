import {taskWords} from './sheet-selection.mjs?v=print11'
import {dailyPicker,dateLabel,mondayKey,shuffleFor,versions} from './daily-papers.mjs?v=print11'
import {contexts,partOfSpeech} from './word-context.mjs'
const template="<!doctype html><html lang=\"zh\"><meta charset=utf-8><style>\n*{box-sizing:border-box}body{margin:0;background:#eff5fd;color:#173456;font:14px/1.6 system-ui,\"PingFang SC\",sans-serif}main{max-width:1180px;margin:auto;padding:24px}header,.line,nav{display:flex;align-items:center;gap:10px;flex-wrap:wrap}header{margin-bottom:22px}header b{font:italic 900 25px Georgia;background:#1662cb;color:white;width:38px;text-align:center;border-radius:13px}header strong{font-size:20px}small,aside p{color:#647b97;font-size:12px}.push{margin-left:auto}button,select{font:inherit;color:inherit;background:white;border:1px solid #d6e2f0;padding:9px 14px;border-radius:10px;cursor:pointer}button:hover{border-color:#639eec}.primary{background:#155fc3;color:#fff;border-color:#155fc3;font-weight:600}section{display:grid;grid-template-columns:302px 1fr;gap:20px;align-items:start}aside,article{border:1px solid #dce6f2;background:white;border-radius:18px;box-shadow:0 6px 22px #24476c06}aside{padding:19px}h3{font-size:14px;margin:22px 0 10px}h3:first-child{margin:0 0 12px}nav{gap:3px;background:#edf3fa;padding:4px;border-radius:11px}nav button{font-size:13px;flex:1;padding:7px 4px;background:none;border:none;color:#536d8b;white-space:nowrap}nav .on{color:#145fc1;background:white;font-weight:bold;box-shadow:0 1px 4px #22497618}.type{display:flex;width:100%;align-items:center;gap:12px;margin:8px 0;text-align:left;padding:11px;border-radius:13px}.type small{display:block}.type i{background:#eaf3ff;font:600 17px/38px Georgia;color:#2368bd;border-radius:11px;width:38px;text-align:center}.type:nth-child(2) i{background:#e6f8f3;color:#098577}.type:nth-child(3) i{background:#fff3df;color:#9c6619}.type:nth-child(4) i{background:#f0eaff;color:#7549bb}.type.on{border-color:#2677dd;background:#f3f8ff;color:#125dbd;box-shadow:inset 0 0 0 1px #2677dd}.type.on:after{content:'✓';margin-left:auto;font-weight:700}.hint{padding:10px;background:#f5f8fc;border-radius:9px;margin-bottom:0}.toolbar{margin:0 0 12px}.toolbar nav{background:#dfeaf9}.toolbar button{padding:8px 14px}article{padding:34px 44px;min-height:600px;color:#172c45}article .brand{color:#17599d;font:bold 13px Georgia;letter-spacing:1.5px}h1{font-size:25px;text-align:center;margin:20px 0 6px}.sub{text-align:center;color:#63768c;font-size:13px;border-bottom:2px solid #1d528a;padding-bottom:18px;margin-bottom:18px}.row{display:flex;align-items:baseline;gap:10px;break-inside:avoid}.num{color:#35659d;font:600 13px system-ui}.two{display:grid;grid-template-columns:1fr 1fr;column-gap:34px}.two .row{padding:11px 0;font:600 17px Georgia}.blank{border-bottom:1px solid #95a7bd;flex:1;min-width:36px}.q{padding:12px 0;border-bottom:1px solid #e6edf6;break-inside:avoid;font-size:16px}.opts{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:6px 0 0 24px;font-size:14px}.ans{color:#047763;font-size:14px}.story{font:18px/2 Georgia;white-space:pre-line}.foot{margin-top:20px;font-size:12px;color:#627a98}#params select{width:100%;margin-top:8px}.q .blank{height:32px}#paper{min-width:0}\n@media(max-width:850px){section{grid-template-columns:1fr}main{padding:12px}#modes{display:grid;grid-template-columns:1fr 1fr;gap:6px}.type{margin:0;gap:6px;padding:8px}.type i{width:28px;font-size:13px}.type small{font-size:10px}.type.on:after{display:none}article{padding:18px}.opts{grid-template-columns:1fr 1fr}.two{grid-template-columns:1fr}header{margin-bottom:10px}.toolbar button{padding:7px 9px}aside{padding:12px}h3{margin:12px 0 6px}}\n@page{size:A4;margin:15mm}@media print{body,article{background:white}header,aside,.toolbar{display:none}main,article{padding:0;border:none;box-shadow:none}section{display:block}.two{grid-template-columns:1fr 1fr}.two .row{padding:7px 0}.opts{grid-template-columns:repeat(4,1fr)}}\n#entry{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:22px}\n#entry>div,dialog{background:white;border:1px solid #d5e4f6;border-radius:16px;padding:16px;color:#19395d}\n#entry .blue{background:linear-gradient(110deg,#155abd,#2d7be2);color:white;border:none}\n.blue small{color:#e0efff}#entry button{font-weight:600;padding:9px 13px}\n.blue button{color:#155abd}#entry .line{margin-top:9px}\ndialog{max-width:min(94vw,370px);width:100%;padding:20px}dialog::backdrop{background:#122d525c}\ndialog button.wide{width:100%;margin-top:12px;text-align:left;padding:14px}\n#sheet .q{font:17px/1.55 Georgia,serif}#sheet .opts{font:16px/1.6 Georgia,serif;gap:9px;color:#25476b}\n#sheet .opts .right{color:#06734e;font-weight:bold}\n#sheet .ans{font-family:system-ui}#sheet .num{margin-right:4px}\n@media(max-width:850px){#entry{grid-template-columns:1fr;gap:9px}#entry>div{padding:12px}#entry button{font-size:13px;padding:8px}#entry b{font-size:14px}}\n@media print{#entry,dialog{display:none!important}}\n@media print{.q{break-inside:avoid}.two .row{break-inside:avoid}} #who{max-width:100%}.paperSet+.paperSet{break-before:page;margin-top:36px;border-top:2px solid #d5e4fa;padding-top:20px}@media print{#parts{display:none}.paperSet+.paperSet{border:0;margin:0;padding:0}h3{break-after:avoid}}</style><main><header><b>S</b><strong>生词记忆练习</strong><select id=\"who\"></select><button class=\"push\" id=\"close\">关闭</button></header><section id=\"lab\"><aside><div id=\"role\" style=\"color:#145fc1;font-weight:600;margin-bottom:12px\">练习预览</div><h3>选词范围</h3><nav id=\"scope\"></nav><div class=\"line\" style=\"margin-top:12px\"><select id=\"grade\"><option>七年级</option><option selected>八年级</option><option>九年级</option></select><small class=\"push\" id=\"pool\"></small></div>\n<h3>每周题库　<small>周一 02:00 更新</small></h3><nav><select id=\"day\" aria-label=\"题库日期\"></select><select id=\"paperNo\" aria-label=\"选择套卷\"></select></nav><h3>练习方式</h3><div id=\"modes\"></div><div id=\"params\"></div><p class=\"hint\" id=\"hint\"></p></aside>\n<div id=\"paper\"><div class=\"line toolbar\"><nav id=\"version\"></nav><button class=\"push\" id=\"shuffle\">↻ 下一套</button><button class=\"primary\" id=\"printBtn\">打印学生卷</button></div><article id=\"sheet\"></article></div></section></main></html>"
const labels=['随机默写','句子翻译','四选一','完形填空'],ranges=['本周','本月','本学期']
// Original adaptations of the grade-specific autumn midterm cloze collections.
const texts=[
['In our English class we had a conversation about colours. Our teacher asked us to choose a colour for each member of our family and explain the reason. I thought of my mother at once. She loves the sea, so I drew a picture of a blue boat. My little brother wanted to sail in it. Everyone began to laugh. Before supper, I showed Mum my work. She put it on the wall and gave me a hug.','Kelly loved reading but felt nervous before every sports lesson. One day her teacher asked her to join a running competition. Kelly wanted to refuse. A friend gave her some advice. “Start slowly and practice regularly.” They ran together after school. At first Kelly had to stop every minute. After a month she could finish the whole race. She did not win the championship, but she was proud of her progress.'],
['A king once left a heavy stone on a road and hid some gold under it. He wanted to discover how people would act. A rich man stopped to complain, but left the stone where it was. A farmer came along with a bag of rice. He put it down and tried to move the stone. It took a lot of effort. Finally he found the gold and a message from the king. The money was for the person who made the road safe for others.','Ravi was on his way to a summer camp when he heard a bird cry. One wing looked terrible. He knew the bird might not survive without help. He called a rescue centre and listened carefully to the advice. Then he used a shoe box to protect the bird until a worker arrived. A week later he received a picture of the bird in a tree. His small act of kindness had given it another chance.'],
['When people hear the word hero, they often imagine a famous person. I think of a quiet clerk who works near our school. One evening a boy began to shout for help outside the shop. The clerk was the first to notice the danger. He called for help and kept the boy calm. When a reporter came to interview him, he refused to accept any praise. The experience taught me never to judge people by their jobs.','Nora had a terrible week. First she broke her favorite watch. Then she made a serious mistake in a school report. She began to doubt her ability to do anything right. Her father asked her to remember one good thing each evening. At first she could only think of the warm meal on the table. Gradually she began to appreciate the people around her. The new habit did not remove every problem, but it gave her the confidence to continue.']
]
const extra=`scare|Sudden noises can scare a small child.|突然的响声会吓到小孩子。
before|Wash your hands before you eat.|吃饭前要洗手。
career|She hopes to start a career in medicine.|她希望从事医疗工作。
put on|Please put on your coat before you go out.|出门前请穿上外套。
continue|We will continue our discussion after lunch.|午饭后我们将继续讨论。
dress up|We dress up for the school show.|我们为学校演出盛装打扮。
survive|Plants cannot survive without water.|植物没有水就无法生存。
regularly|If you exercise regularly, you will feel stronger.|如果你经常锻炼，就会觉得更有力气。
come along|Would you like to come along with us?|你想和我们一起去吗？
silent|The room was silent during the exam.|考试期间教室里很安静。
material|This material is soft enough for baby clothes.|这种材料很柔软，适合做婴儿衣服。
at least|The trip takes at least two hours.|这段路程至少需要两个小时。
appreciate|I really appreciate your help.|我非常感谢你的帮助。
praise|Our teachers praise us for working hard.|老师们表扬我们学习努力。
shoe|There is a stone in my left shoe.|我的左鞋里有一颗石子。
conversation|We had a long conversation about music.|我们就音乐聊了很久。
supper|We usually have supper at six.|我们通常六点吃晚饭。
seat|Please take a seat by the window.|请在窗边坐下。
clerk|The hotel clerk gave us a key.|酒店职员给了我们一把钥匙。
judge|Do not judge a book by its cover.|不要以貌取人。
terrible|The soup smells terrible.|这汤闻起来很糟糕。
report|She wrote a report on air pollution.|她写了一篇关于空气污染的报告。
complain|The guests began to complain about the noise.|客人们开始抱怨噪声。
hang|You can hang your coat here.|你可以把外套挂在这里。
eventually|We eventually found the lost dog.|我们最终找到了走失的狗。
suddenly|The lights suddenly went out.|灯突然灭了。
wake|Please wake me up at seven.|请七点叫醒我。
actually|The test was actually quite easy.|这次考试其实很简单。
climb|We plan to climb the hill tomorrow.|我们计划明天爬山。
serious|We need to discuss a serious problem.|我们需要讨论一个严肃的问题。
factory|My uncle works in a car factory.|我叔叔在一家汽车厂工作。
recently|I have recently started learning French.|我最近开始学法语。
nervous|I felt nervous before my first speech.|第一次演讲前我感到紧张。
meal|We enjoyed a hot meal after the walk.|散步后我们享用了一顿热饭。
competition|I won first prize in the singing competition.|我在歌唱比赛中得了一等奖。
waste|Do not waste water.|不要浪费水。
chess|My grandfather taught me to play chess.|爷爷教我下国际象棋。
focus|It is hard to focus in a noisy room.|在吵闹的房间里很难集中注意力。
earn|She works on weekends to earn some money.|她周末工作赚些钱。`
const pairs=new Map(contexts)
for(const row of extra.split('\n')){const [k,en,zh]=row.split('|');pairs.set(k,{en,zh})}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const key=w=>w.en.trim().toLowerCase()
function locate(text,w){
 const k=key(w)
 if(!/^[a-z][a-z' -]*$/.test(k))return
 const m=new RegExp("(^|[^a-z'-])"+k+"(?![a-z'-])",'i').exec(text)
 if(m&&text.length>k.length+6)return [m.index+m[1].length,m.index+m[0].length]
}
import {clues} from './practice-clues.mjs?v=set9'
import {sheetReferences} from './screening-word.mjs?v=print11'
const id=w=>JSON.stringify([key(w),w.zh.trim()])
export async function getWords(api,s){
 const args=s?{p_student:s.id}:{}
 const [data,report]=await Promise.all(['rw_practice_sheet','rw_sheet_scopes'].map(f=>api('/rest/v1/rpc/'+f,'POST',args)))
 const rows=report.students.find(r=>!s||r.id===s.id)?.words
 if(!rows)throw Error('当前无生词单')
 const index=new Map(data.words.map(w=>[id(w),w]))
 const enriched=taskWords(rows,report.week).map(w=>({...index.get(id(w)),...w}))
 return {person:report.students.find(r=>!s||r.id===s.id).id??s?.id??'',grade:data.grade,groups:[enriched.filter(w=>w.week),enriched.filter(w=>w.month),data.words.filter(w=>w.term)]}
}
function options(w,group,pool,text,mix){
 const seen=new Set([key(w)]),other=[]
 const pos=partOfSpeech(w)
 for(const src of [group,pool]){
  const choices=mix(src.filter(x=>!seen.has(key(x))&&x.zh!==w.zh&&(!text||!locate(text,x))))
  for(const same of [true,false])for(const x of choices){
   if((partOfSpeech(x)===pos)!==same||seen.has(key(x))||(!text&&[...key(x).replace(/[^a-z]/g,'')].sort().join('')===[...key(w).replace(/[^a-z]/g,'')].sort().join('')))continue
   seen.add(key(x));other.push(x)
   if(other.length===3)return mix([w,...other])
  }
 }
}
function sentence(w){
 const c=clues[key(w)]
 for(const pair of [{en:w.example,zh:w.translation},pairs.get(key(w)),c?.translation&&{en:c.example,zh:c.translation}]){
  if(pair?.en&&!/[\u4e00-\u9fff]/.test(pair.en)&&locate(pair.en,w))return pair
 }
}
function choice(w,group,pool,mix){
 const pair=sentence(w)
 const entry=Object.hasOwn(clues,key(w))?clues[key(w)]:null
 const example=pair?.en||entry?.example
 const hit=example&&locate(example,w)
 let en,kind
 if(hit&&!locate(example.slice(hit[1]),w))en=example.slice(0,hit[0])+'________'+example.slice(hit[1])
 else if(entry?.meaning){en='Which word or phrase means “'+entry.meaning+'”?';kind='definition'}
 else {
  // Keep English options when a context is missing. Exclude anagrams.
  const k=key(w)
  const letters=[...k.replace(/[^a-z]/g,'')].sort().join(' · ')
  en='Which option uses exactly these letters?  '+letters
  kind='spelling'
 }
 const opts=options(w,group,pool,kind?'':en,mix)
 return opts?{w,en,opts,kind}:{w,kind:'word'}
}
function makeSet(group,pool,mode,g,mix){
 let qs=[],passage='',source=''
 if(mode===3){
  for(const [i,text] of mix([...texts[g].entries()])){
   const chosen=[]
   for(const w of mix(group)){
    const hit=locate(text,w)
    if(!hit||key(w).length<3||chosen.some(x=>x.a<hit[1]&&x.b>hit[0]))continue
    const opts=options(w,group,pool,text,mix)
    if(opts)chosen.push({w,opts,a:hit[0],b:hit[1]})
    if(chosen.length===10)break
   }
   if(chosen.length>=2&&chosen.length>qs.length){
    qs=chosen.sort((a,b)=>a.a-b.a);passage=text;source='G'+(7+g)+' 期中完形专项 · 第 '+(i+1)+' 篇改编'
   }
  }
  for(let i=qs.length-1;i>=0;i--)passage=passage.slice(0,qs[i].a)+' ('+(i+1)+') ____ '+passage.slice(qs[i].b)
 }
 const used=new Set(qs.map(q=>q.w)),main=qs.length
 for(const w of mix(group)){
  if(used.has(w))continue
  if(!mode)qs.push({w})
  else if(mode===1){
   const x=sentence(w)
   qs.push(x?.zh&&x.zh!==w.zh?{w,en:x.en,zh:x.zh}:{w,kind:'word'})
  }else qs.push(choice(w,group,pool,mix))
 }
 const rank=q=>({definition:1,spelling:2,word:3}[q.kind]||0)
 qs=qs.slice(0,main).concat(qs.slice(main).sort((a,b)=>rank(a)-rank(b)))
 qs.forEach((q,i)=>{
  if(q.kind&&q.kind!==qs[i-1]?.kind)q.heading={definition:'英文释义选词',spelling:'拼写辨认',word:'词义翻译'}[q.kind]
  else if(mode===3&&i===main&&!q.kind)q.heading='补充练习 · 语境选词'
 })
 const counts=[['短文填空',main],['语境选词',qs.filter(q=>q.opts&&q.en&&!q.kind).length],['整句翻译',qs.filter(q=>q.zh).length],['英文释义',qs.filter(q=>q.kind==='definition').length],['拼写辨认',qs.filter(q=>q.kind==='spelling').length],['词义翻译',qs.filter(q=>q.kind==='word').length]]
 return {qs,passage,source,detail:counts.filter(x=>x[1]).map(x=>x.join(' ')).join(' · ')}
}
export function makeQuestions(pool,count,mode,g,{day=mondayKey(),version=1,person="",scope=0}={}){
 const sets=[],refs=pool.some(w=>w.sourceNo)?sheetReferences(pool):[]
 for(let i=0;i<Math.min(pool.length,count);i+=50){
  const group=pool.slice(i,Math.min(i+50,count))
  const set=makeSet(group,pool,mode,g,shuffleFor(day,version,person,scope,mode,i))
  for(const q of set.qs)q.ref=refs[i+group.indexOf(q.w)]||''
  sets.push({...set,title:'第 '+(sets.length+1)+' 组 · 生词 '+(i+1)+'–'+(i+group.length)})
 }
 return {sets,qs:sets.flatMap(x=>x.qs)}
}
export function practice(api,students,name,roster=students){
 const dlg=document.createElement('dialog'),frame=document.createElement('iframe')
 dlg.style.cssText='width:100vw;max-width:none;height:100dvh;max-height:none;margin:0;border:0;padding:0;background:white'
 frame.style.cssText='width:100%;height:100%;border:none;display:block';frame.title='生词记忆练习'
 dlg.append(frame);document.body.append(dlg);dlg.onclose=()=>dlg.remove()
 frame.onload=()=>init(frame,api,students,name,()=>dlg.close(),roster);frame.srcdoc=template;dlg.showModal()
}
function init(frame,api,students,name,close,roster){
 const doc=frame.contentDocument,$=id=>doc.getElementById(id)
function tabs(id,list,active,fn){$(id).innerHTML=list.map((x,i)=>'<button class="'+(i===active?'on':'')+'">'+x+'</button>').join('');[...$(id).children].forEach((b,i)=>b.onclick=()=>fn(i))}
 let requested=50,groups=[],scope=0,mode=2,dir=0,answer=0,qs=[],edition=0,busy=true,serial=0,who='',auto=true,sets=[],view=-1
 let person='',stamp='',selection
 const versionMenu=$('paperNo')
 for(let i=1;i<=versions;i++)versionMenu.add(new Option('第 '+String(i).padStart(2,'0')+' 套',i))
 versionMenu.onchange=()=>generate()
 dailyPicker($('day'),()=>{if(!busy)load()},true)
 const pool=()=>groups[scope]||[]
 function generate(){
  if(busy)return
  const n=$('qty').valueAsNumber
  qs=[];sets=[];view=-1;edition++
  $('printBtn').disabled=true
  $('pool').textContent=pool().length+' 个生词'
  if(!Number.isSafeInteger(n)||n<50||!pool().length){
   $('parts')?.remove()
   $('version').replaceChildren()
   $('sheet').textContent=$('hint').textContent=pool().length?'请输入至少 50 的整数。':'当前范围暂无生词，请切换范围。'
   return
  }
  requested=n
  selection={day:+$('day').value,version:+versionMenu.value,person,scope}
  stamp=dateLabel(selection.day)+' · '+versionMenu.selectedOptions[0].text
  ;({sets,qs}=makeQuestions(pool(),auto?Infinity:n,mode,$('grade').selectedIndex,selection))
  render()
 }
function settings(){
 if(auto)requested=Math.max(50,pool().length)
 tabs('scope',ranges,scope,i=>{scope=i;settings()})
 tabs('modes',labels.map((x,i)=>'<i>'+['Aa','译','A–D','文'][i]+'</i><span><strong>'+x+'</strong><small>'+['每 50 词一组，组内打乱','结合语境翻译整句','英文语境选英文词','短文填空与补充选词'][i]+'</small></span>'),mode,i=>{mode=i;dir=0;settings()})
 for(const b of $('modes').children)b.classList.add('type')
 $('params').innerHTML=(mode<2?'<h3>练习方向</h3><nav id="dir"></nav>':'')+'<h3>练习题量</h3><div class="line"><input id="qty" type="number" min="50" step="1" inputmode="numeric" aria-label="题量" value="'+requested+'" style="width:100px;border:1px solid #bdd4ed;border-radius:9px;padding:9px;font-size:16px;color:inherit">题 <small>每套 50 词</small></div><nav id="sizes" style="margin-top:8px"></nav><button id="fill" hidden style="width:100%;margin-top:10px;color:#145fc1"></button>'
 const quick=()=>tabs('sizes',[50,100,150,200,'全部'], auto?4:[50,100,150,200].indexOf($('qty').valueAsNumber),i=>{auto=i===4;$('qty').value=auto?Math.max(50,pool().length):[50,100,150,200][i];quick();generate()})
 quick()
 if(mode<2)tabs('dir',['英译中','中译英'],dir,i=>{dir=i;settings()})
 $('qty').oninput=()=>{auto=false;quick();generate()}
 answer=0;generate()
}
 function render(){
  tabs('version',['学生卷','参考答案'],answer,i=>{answer=i;render()})
  const shown=view<0?sets:[sets[view]]
  $('printBtn').disabled=!qs.length
  $('hint').textContent=sets.length+' 组 · '+qs.length+' 题'+(sets.length>1?'（'+sets.map(x=>x.qs.length).join(' + ')+'）':'')+(!auto&&requested>qs.length?' · 按实际词数出题':'')+'。仅组内随机，例句不足时附补充练习。'
  $('printBtn').textContent='打印'+(view<0?'全部':'第 '+(view+1)+' 组')+(answer?'答案':'学生卷')
  const bar=doc.createElement('nav');bar.id='parts';bar.style.cssText='margin:10px 0;flex-wrap:wrap'
  $('parts')?.remove()
  if(sets.length>1){
   $('sheet').before(bar)
   tabs('parts',['全部',...sets.map(x=>x.title)],view+1,i=>{view=i-1;render()})
  }
  $('sheet').innerHTML=shown.map(({title,source,passage,detail,qs})=>{
   let html='<div class="line"><span class="brand">S　/　SHANE ENGLISH</span><small class="push">'+esc(who)+'　·　'+stamp+'　·　'+(answer?'参考答案':'学生卷')+'</small></div><h1>'+ranges[scope]+'生词 · '+labels[mode]+'</h1><div class="sub">'+title+'　 /　 '+qs.length+' 题'+(mode<2?' · '+['英译中','中译英'][dir]:'')+'</div>'
   if(detail)html+='<p style="text-align:center;color:#456489">'+detail+'</p>'
   if(passage)html+='<small>'+source+'</small><div class="story">'+esc(passage)+'</div>'
   if(!mode)html+='<div class="two">'
   qs.forEach(({w,en,zh,opts,heading,ref},i)=>{
    const no='<span class="num">'+String(i+1).padStart(2,'0')+'</span> '
    if(heading)html+='<h3>'+heading+'</h3>'
    if(!opts){
     const pair=en?[en,zh]:[w.en,w.zh]
     html+='<div class="'+(mode?'q':'row')+'">'+no+esc(pair[dir])+'<div class="blank ans">'+(answer?esc(pair[1-dir]+ref):'')+'</div></div>'
    }else html+='<div class="q">'+no+esc(en||'')+(answer?'<span class="ans">　✓ '+ 'ABCD'[opts.indexOf(w)]+' · '+esc(w.en+ref)+'</span>':'')+'<div class="opts">'+opts.map((o,j)=>'<span class="'+(answer&&w===o?'right':'')+'">'+'ABCD'[j]+'. '+esc(o.en)+'</span>').join('')+'</div></div>'
   })
   return '<div class="paperSet">'+html+(!mode?'</div>':'')+'</div>'
  }).join('')
 }
 async function load(){
  const n=++serial
  $('parts')?.remove();$('version').replaceChildren();busy=true;groups=[];qs=[];$('printBtn').disabled=true;$('sheet').textContent='正在读取个人生词…';$('pool').textContent=''
  const s=students?.[$('who').selectedIndex]
  if(students&&!s){$('sheet').textContent='当前班级暂无学生';return}
  who=s?s.name:name||'我的'
  try{
   const data=await getWords(api,s)
   if(n!==serial||!frame.isConnected)return
   person=data.person;groups=data.groups
   $('grade').selectedIndex=/七|初一/.test(data.grade)?0:/八|初二/.test(data.grade)?1:2
   busy=false;settings()
  }catch(e){if(n===serial)$('sheet').textContent='读取生词失败，请关闭后重试。'}
 }
 if(students){
  const multi=doc.createElement('button');multi.className='primary';multi.textContent='多人下载';$('who').after(multi)
  const cache=new Map()
  multi.onclick=async()=>{
   if(busy||!$('qty')?.checkValidity()||!Number.isSafeInteger($('qty').valueAsNumber)){ $('hint').textContent='请先选择有效题量。';return }
   multi.disabled=true
   try{
    const {batchPractice}=await import('./practice-batch.mjs?v=ten1')
    const current=students[$('who').selectedIndex],grade=$('grade').selectedIndex
    cache.forEach((_,k)=>{if(!k.endsWith("/"+edition+"/"+grade))cache.delete(k)})
    const config=[scope,mode,dir,requested,edition,grade].join('/')
    const version=selection,first={qs,sets},limit=auto?Infinity:requested,kind=mode
    await batchPractice(roster,name,answer,async(s)=>{
     const k=s.id+'/'+config
     if(cache.has(k))return cache.get(k)
     let paper
     if(s.id===current.id)paper=first
     else{
      const data=await getWords(api,s)
      paper=makeQuestions(data.groups[version.scope],limit,kind,/七|初一/.test(data.grade)?0:/八|初二/.test(data.grade)?1:2,{...version,person:data.person})
     }
     cache.set(k,paper);return paper
    },{scope:ranges[scope],label:labels[mode],mode,dir,requested,auto,stamp})
   }catch{$('hint').textContent='多人下载加载失败，请刷新后重试。'}finally{multi.disabled=false}
  }
 }
 $('who').hidden=!students
 for(const s of students||[])$('who').add(new Option(s.name,s.id))
 $('role').textContent=students?name:'我的生词'
 $('who').onchange=load;$('grade').onchange=generate;$('close').onclick=close
 $('shuffle').onclick=()=>{versionMenu.selectedIndex=(versionMenu.selectedIndex+1)%versions;generate()};$('printBtn').onclick=()=>{
  if(busy||!qs.length)return
  const target=window.open('','_blank')
  if(!target){frame.contentWindow.focus();frame.contentWindow.print();return}
  target.opener=null
  const out=target.document
  out.open()
  out.write('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+doc.querySelector('style').outerHTML+'<style>@page{size:A4;margin:14mm}body{max-width:210mm;margin:auto;background:white}article{border:0;box-shadow:none;overflow-wrap:anywhere}.toolbar{position:sticky;top:0;padding:10px;background:white}@media print{.toolbar{display:none!important}article{padding:0}.opts{grid-template-columns:repeat(4,minmax(0,1fr))}}</style><div class="toolbar"><button class="primary">打印 / 保存 PDF</button>　<button>返回练习</button></div>'+ $('sheet').outerHTML)
  out.close()
  out.title=who+' · '+stamp+' · '+labels[mode]+(answer?'答案':'学生卷')
  out.querySelector('button').onclick=()=>target.print()
  out.querySelector('button:last-child').onclick=()=>target.close()
  target.focus();target.print()
 }
 load()
}
