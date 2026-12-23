import assert from 'node:assert/strict';
import {parseExam,analyze,grade} from '../exam-engine.mjs';
import {updateBooks} from '../exam-sheet.mjs';
import {wordSheet} from '../screening-word.mjs';
import {execFileSync} from 'node:child_process';
import {writeFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'exam95-'));
for(const n of [25,26,50,51,101]){
 const words=Array.from({length:n},(_,i)=>({en:'word'+(i+1),number:i+1,passage:1,pos:'n.',zh:'单词'}));
 const file=join(dir,n+'.docx');
 const doc=wordSheet('七年级','真题',words,null,null,false,{heading:'七年级期中',caption:'测试'});
 writeFileSync(file,new Uint8Array(await doc.arrayBuffer()));
 const xml=execFileSync('unzip',['-p',file,'word/document.xml'],{encoding:'utf8'}),tables=xml.match(/<w:tbl>.*?<\/w:tbl>/gs);
 assert.equal(tables.length,Math.ceil(n/50));
 tables.forEach((tbl,k)=>{
  const rows=tbl.match(/<w:tr>.*?<\/w:tr>/gs).slice(1);assert.equal(rows.length,25);
  rows.forEach((row,j)=>assert.deepEqual([...row.matchAll(/>word(\d+)</g)].map(m=>Number(m[1])),[1,26].map(a=>k*50+j+a).filter(x=>x<=n)))
 })
}
assert.equal(grade('初二'),'八年级');
const parsed=parseExam('一、完形填空\nTom went home. P.E. China.\n1. A. bird B. birds C. bird D. cat\n二、阅读理解\nA\nleft hand\n参考答案\nhidden','G7期末');
const mk=en=>({en,pos:'n.',zh:'释义',example:'I see a '+en+'.'});
const b={grade:'七年级',purpose:'完形',words:['go','home','china'].map(mk)};
const r=analyze(parsed,[b,{grade:'八年级',purpose:'阅读',words:['bird','cat'].map(mk)}]);
assert.equal(r.details.length,3);assert.equal(r.hits,3);assert.equal(r.end,9);
assert.equal(r.words.filter(w=>w.en==='bird').length,1);
const met=analyze(parseExam('go '.repeat(19)+'rare','G7'),[b]);assert.equal(met.words.length,1);assert.equal(met.end,19);
let stored=[];
const api=async(path,method,body)=>{
 if(path.includes('catalog'))return stored;
 assert.equal(method,'POST');stored.push({...body,id:'1',updated_at:'now'})
};
api.loadBook=async(_,b)=>b;
assert.equal(await updateBooks(api,r,()=>{}),2);
assert.equal(await updateBooks(api,r,()=>{}),0);
assert.equal(stored.length,1);
await assert.rejects(()=>updateBooks({readOnly:true},r,()=>{}));
console.log('Passed fixed layout, coverage, type separation, deduplication, permissions and repeat import')
