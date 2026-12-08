export function screeningStats(done,total,familiar){
 const count=Number(done)||0,known=Number(familiar)||0,unknown=Math.max(0,count-known);
 return '已筛选 '+count+' / '+total+' · 熟悉 '+known+' · 不熟悉 '+unknown+' · 生词率 '+(count?Number((100*unknown/count).toFixed(1))+'%':'—');
}
