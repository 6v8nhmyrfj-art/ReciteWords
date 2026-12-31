import test from 'node:test'
import assert from 'node:assert/strict'
import {makeQuestions,getWords} from '../practice-sheet.mjs'
const rows=Array.from({length:151},(_,i)=>({en:'sample'+String.fromCharCode(97+Math.floor(i/26),97+i%26),zh:'词'+i,week:true,month:i<100}))
for(const mode of [0,1,2,3])test('50-word sets, mode '+mode,()=>{
 for(const n of [0,1,3,19,50,51,99,100,149,150,151]){
  const pool=rows.slice(0,n)
  const {sets,qs}=makeQuestions(pool,Infinity,mode,0)
  assert.equal(qs.length,n)
  assert.equal(sets.length,Math.ceil(n/50))
  for(const [i,set] of sets.entries()){
   assert.deepEqual(new Set(set.qs.map(q=>q.w)),new Set(pool.slice(50*i,50*i+50)))
   for(const q of set.qs)if(q.opts){
    assert.equal(new Set(q.opts.map(w=>w.en)).size,4)
    assert.ok(q.opts.includes(q.w))
   }
  }
 }
 assert.deepEqual(makeQuestions(rows,135,mode,2).sets.map(s=>s.qs.length),[50,50,35])
})
test('sheet determines order and quantity even without example data',async()=>{
 const {groups}=await getWords(async f=>f.endsWith('scopes')?{students:[{words:rows}]}:{words:rows.slice(0,13)})
 assert.deepEqual(groups.map(g=>g.length),[151,100,0])
 assert.deepEqual(groups[0],rows)
})
