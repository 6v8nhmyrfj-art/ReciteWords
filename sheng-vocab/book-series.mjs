// Group display rows only. Never change the catalog, progress keys or assignment targets.
function series(b){
 const title=String(b.title||'').trim(),raw=String(b.book||'').trim()
 const volume=title.match(/^(.+?)[\s·｜|:：_-]*第\s*(\d+)\s*[册卷本部]/)
 const path=raw.split('｜').map(x=>x.trim())
 const pack=/^(?:[七八九]年级|通用类)$/.test(path[0])&&/^(完[型形](填空)?|阅读(理解)?|写作|作文|语法)$/.test(path[1])?path.slice(2).join('｜'):raw
 if(/雅思\s*5100|IELTS\s*5100/i.test(title+' '+raw))return '雅思 5100'
 if(/^(基础突破|进阶提升|高分冲刺)词汇手册/.test(title))return '完形填空 · 核心系列'
 if(volume)return volume[1].trim()
 const label=b.sub??pack
 return /^(?:通用类?|[七八九]年级|完[形型](填空)?|阅读(理解)?|写作|作文)$/.test(label)?'':label
}
function order(b){
 const vol=b.title?.match(/第\s*(\d+)\s*[册卷本部]/)
 if(vol)return Number(vol[1])
 return ['基础突破','进阶提升','高分冲刺'].findIndex(x=>b.title?.startsWith(x))
}
export function seriesRows(items){
 const buckets=new Map(),rows=[]
 for(const b of items){
  const name=series(b)
  if(!name){
   if(rows.at(-1)?.name==='')rows.at(-1).items.push(b)
   else rows.push({name:'',items:[b]})
   continue
  }
  if(!buckets.has(name)){
   const row={name,items:[]};buckets.set(name,row);rows.push(row)
  }
  buckets.get(name).items.push(b)
 }
 for(const row of rows)if(row.name&&row.items.length>=3)row.items.sort((a,b)=>order(a)-order(b))
 return rows
}
export function seriesPanel(parent,name,count,state,key){
 if(!document.getElementById('series-style')){
  const style=document.createElement('link')
  style.rel='stylesheet';style.id='series-style';style.href=new URL('./book-series.css?v=fold1',import.meta.url)
  document.head.append(style)
 }
 const details=document.createElement('details'),summary=document.createElement('summary')
 details.className='rw-series'
 const title=document.createElement('strong'),qty=document.createElement('span')
 title.textContent=name;qty.textContent=count+' 本'
 summary.append(title,qty)
 const body=document.createElement('div')
 details.append(summary,body)
 const open=state.openSeries??=new Set()
 details.open=open.has(key)
 details.ontoggle=()=>{if(details.isConnected)details.open?open.add(key):open.delete(key)}
 parent.append(details)
 return body
}
export function studentSeries(host,items,state,render){
 let plain=[]
 function flush(){if(plain.length){render(plain,host);plain=[]}}
 for(const row of seriesRows(items)){
  if(!row.name||row.items.length<3){plain.push(...row.items);continue}
  flush()
  const body=seriesPanel(host,row.name,row.items.length,state,JSON.stringify([state.grade,state.purpose,row.name]))
  body.className='bf-list'
  render(row.items,body)
 }
 flush()
}
