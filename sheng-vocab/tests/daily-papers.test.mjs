import test from 'node:test'
import assert from 'node:assert/strict'
import {dayKey,dateLabel,versions} from '../daily-papers.mjs'
import {makeQuestions} from '../practice-sheet.mjs'
test('Shanghai 02:00 rollover',()=>{
 const midnight=Date.parse('2027-01-01T00:00:00+08:00')
 assert.equal(dateLabel(dayKey(midnight+7200000-1)),'2026-12-31')
 assert.equal(dateLabel(dayKey(midnight+7200000)),'2027-01-01')
})
const pool=Array.from({length:150},(_,i)=>({en:'word'+i,zh:'词'+i}))
for(let mode=0;mode<4;mode++)test('daily variants '+mode,()=>{
 function roll(version,day=20300,person='a'){
  const {sets}=makeQuestions(pool,150,mode,1,{version,day,person})
  assert.deepEqual(sets.map(s=>s.qs.length),[50,50,50])
  return JSON.stringify(sets.map(s=>s.qs.map(q=>[q.w.en,q.opts?.map(w=>w.en)])))
 }
 assert.equal(new Set(Array.from({length:versions},(_,i)=>roll(i+1))).size,10)
 assert.equal(roll(1),roll(1))
 assert.notEqual(roll(1),roll(1,20301))
 assert.notEqual(roll(1),roll(1,20300,'b'))
})
