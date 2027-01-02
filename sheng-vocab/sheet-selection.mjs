export const ranges=['本周任务词汇','本月累计','全部生词'];
export const keys=['week','month','all'];
export function pick(words,i,extra=0){
 const key=keys[i],base=words.filter(w=>w[key]);
 if(!extra||i===2||base.length>=200)return base;
 const rest=words.filter(w=>!w[key]&&(w.extra||w.all));
 return base.concat(rest.sort((a,b)=>Number(b.extra)-Number(a.extra)).slice(0,Math.min(extra,200-base.length)))
}

// Snapshot dates are the Monday of the assignment, not the browser's date.
export function taskWords(words,monday){
 const day=Number(monday?.slice(8,10))
 return words.map(w=>({...w,week:!!(w.week||(day>=8&&day<=21&&w.month))}))
}
export function grouped(words,selected){
 return words.flatMap((w,i)=>{
  const group=Math.floor(i/50)+1
  return selected&&!selected.has(group)?[]:[{...w,printGroup:group,printEnd:Math.min(group*50,words.length)}]
 })
}
export function groupPicker(host,n,selected,change){
 host.replaceChildren()
 host.hidden=n<=50
 if(host.hidden)return
 host.style.cssText='margin:12px 0;color:#264769;font-size:13px'
 const line=document.createElement('div')
 line.style.cssText='display:flex;align-items:center;flex-wrap:wrap;gap:6px;max-height:145px;overflow:auto;padding:4px 0'
 host.append('打印分组 · 可多选',line)
 const ids=Array.from({length:Math.ceil(n/50)},(_,i)=>i+1)
 const add=(label,on,fn)=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn
  b.setAttribute('aria-pressed',String(on))
  b.style.cssText='width:auto;min-height:34px;padding:6px 10px;font-size:13px;border-radius:9px;border:1px solid '+(on?'#2873de;background:#eaf3ff;color:#125bb7':'#cfdded;background:white;color:#426080')
  line.append(b)
 }
 add('全部',!selected,()=>change(null))
 for(const id of ids)add('第 '+id+' 组 · '+(id*50-49)+'–'+Math.min(n,id*50),!selected||selected.has(id),()=>{
  const next=new Set(selected||ids)
  if(next.has(id))next.delete(id);else next.add(id)
  change(next.size===ids.length?null:next)
 })
}
export function askGroups(words){
 return new Promise(resolve=>{
  const d=document.createElement('dialog')
  d.style.cssText='width:min(90vw,440px);border:none;border-radius:16px;padding:20px;color:#193757'
  d.innerHTML='<strong>打印生词单</strong><div></div><button class="soft">取消</button>　<button class="primary"></button>'
  const [cancel,save]=d.querySelectorAll('button')
  let picked,result=null
  function draw(ids){
   picked=grouped(words,ids)
   groupPicker(d.querySelector('div'),words.length,ids,draw)
   save.disabled=!picked.length;save.textContent='下载 '+picked.length+' 词'
  }
  cancel.onclick=()=>d.close();save.onclick=()=>{result=picked;d.close()}
  d.onclose=()=>{d.remove();resolve(result)}
  draw(null);document.body.append(d);d.showModal()
 })
}
