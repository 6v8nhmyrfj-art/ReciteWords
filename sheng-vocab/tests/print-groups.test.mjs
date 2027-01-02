import test from 'node:test'
import assert from 'node:assert/strict'
import {taskWords,pick,grouped} from '../sheet-selection.mjs'
import {mondayKey,dateLabel,dayKey} from '../daily-papers.mjs'
const rows=Array.from({length:150},(_,i)=>({n:i+1,week:i<50,month:true}))
test('review week and catch-up do not take the whole month',()=>{
 for(const [monday,n] of [['04',50],['11',100],['18',150],['25',17]]){
 const words=rows.map(w=>({...w,month:w.n<=n||monday==='25',week:w.n<=Math.min(n,50)}))
 assert.equal(pick(taskWords(words,'2027-01-'+monday),0).length,n)
 }
})
test('nonconsecutive and missing groups',()=>{
 const out=grouped(rows.slice(0,113),new Set([1,3]))
 assert.equal(out.length,63);assert.equal(out[50].n,101);assert.equal(out.at(-1).printEnd,113)
 assert.equal(grouped(rows.slice(0,43),new Set([3])).length,0)
})
test('practice changes on Monday at 02:00 Shanghai, grammar daily',()=>{
 const t=Date.parse('2027-01-04T02:00:00+08:00')
 assert.equal(dateLabel(mondayKey(t-1)),'2026-12-28')
 assert.equal(dateLabel(mondayKey(t)),'2027-01-04')
 assert.equal(mondayKey(t+7*86400000-1),mondayKey(t))
 assert.notEqual(dayKey(t+86400000),dayKey(t))
})
