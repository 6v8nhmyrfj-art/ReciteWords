export const ranges=['本周背诵','本月累计','全部生词'];
export const keys=['week','month','all'];
export function pick(words,i,extra=0){
 const key=keys[i],base=words.filter(w=>w[key]);
 if(!extra||i===2||base.length>=200)return base;
 const rest=words.filter(w=>!w[key]&&(w.extra||w.all));
 return base.concat(rest.sort((a,b)=>Number(b.extra)-Number(a.extra)).slice(0,Math.min(extra,200-base.length)))
}
