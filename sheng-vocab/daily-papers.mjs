// 02:00 China Standard Time = 18:00 UTC on the preceding date.
export const versions=10
const dayMs=86400000,offset=6*3600000
export const dayKey=(now=Date.now())=>Math.floor((now+offset)/dayMs)
export const dateLabel=day=>new Date(day*dayMs).toISOString().slice(0,10)
export const mondayKey=(now=Date.now())=>dayKey(now)-(dayKey(now)+3)%7
export function dailyPicker(menu,onchange,weekly=false){
 const step=weekly?7:1
 const doc=menu.ownerDocument,win=doc.defaultView
 let last,timer
 function refresh(){
  const today=weekly?mondayKey():dayKey()
  if(last!==today){
   const first=last===undefined,old=+menu.value,follow=first||old===last
   last=today;menu.replaceChildren()
   for(let i=0;i<=30;i+=step){
    const d=today-i
    menu.add(new win.Option(dateLabel(d)+(i===0?' · 当期':''),d))
   }
   menu.value=follow||old<today-30||old>today?today:old
   if(!first&&+menu.value!==old)onchange()
  }
  win.clearTimeout(timer)
  timer=win.setTimeout(refresh,Math.max(1,(today+step)*dayMs-offset-Date.now()))
 }
 refresh()
 menu.onchange=onchange
 doc.addEventListener('visibilitychange',refresh)
 win.addEventListener('pageshow',refresh)
 win.addEventListener('focus',refresh)
}
export function shuffleFor(...parts){
 let seed=2166136261
 for(const ch of JSON.stringify(parts))seed=Math.imul(seed^ch.charCodeAt(0),16777619)>>>0
 return values=>{
  const a=values.slice()
  for(let i=a.length-1;i>0;i--){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   const j=Math.floor(seed/4294967296*(i+1))
   ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
 }
}
