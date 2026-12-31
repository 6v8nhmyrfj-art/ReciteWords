import assert from 'node:assert/strict';
import test from 'node:test';
import {classPrintPages,classWordFiles,wordSheet,sheetFilename} from '../screening-word.mjs';

const entries=n=>Array.from({length:n},(_,i)=>({en:'go',pos:'v.',zh:'去',book:'基础突破词汇手册512',sourceNo:i+23}));
const cls={cohort:'示例班',scope:'week',week:'2026-12-14',end:'2026-12-20',
 students:[101,51,1].map((n,i)=>({id:String(i),name:'同名同学',words:entries(n)}))};
// The offline writer uses the ZIP "store" method.
async function body(file){
 const xml=(await file.text()).match(/<w:body>(.*?)<\/w:body>/s);
 assert(xml);return xml[1];
}
test('duplex boundaries and class estimate include only necessary blank backs',async()=>{
 const {blob}=await classWordFiles(cls,false);
 const xml=await body(blob);
 assert.deepEqual([1,50,51,100,101,150,151,200].map(n=>classPrintPages(entries(n))),[2,2,2,2,4,4,4,4]);
 const parts=xml.split('</w:sectPr>').slice(0,-1);
 assert.deepEqual(parts.map(p=>p.match(/r:id="(rEmpty|rFooter)"/)[1]),['rFooter','rEmpty','rFooter','rFooter','rEmpty']);
 assert.deepEqual(parts.map(p=>(p.match(/的本周生词表/g)||[]).length),[3,0,2,1,0]);
 for(const i of [1,4])assert.doesNotMatch(parts[i],/<w:tbl>|<w:drawing>|<w:t [^>]*>[^<]+/);
 assert.equal((xml.match(/w:val="oddPage"/g)||[]).length,2);
 assert.match(parts[2],/同名同学（2）/);
 assert.equal((xml.match(/w:pgNumType w:start="1"/g)||[]).length,3);
 assert.match(xml,/基础突破512/);assert.match(xml,/>023</);assert.doesNotMatch(xml,/>001</);
 const zip=await classWordFiles(cls,true);
 assert.equal(zip.blob.type,'application/zip');
 assert.match(await zip.blob.text(),/同名同学（3）的生词单/);
});
test('one pupil gets a continuous sheet across books, with source numbers and escaped labels',async()=>{
 const groups=['基础突破512','进阶提升243','高分冲刺178'].map((title,i)=>({title,words:[{n:i+13,en:'be',pos:'v.',zh:'是',phonetic:'/biː/'}]}));
 const xml=await body(wordSheet('甲&乙','全部',[],null,groups));
 assert.match(xml,/甲&amp;乙的全部生词表/);
 for(const s of ['013','014','015','was/were–been','/biː/','基础','进阶','高分'])assert.ok(xml.includes('>'+s+'<'));
 assert.doesNotMatch(xml,/rEmpty|pageBreakBefore/);
});
test('unknown source does not invent a book position or duplicate the title',async()=>{
 const xml=await body(wordSheet('小明','本周生词表',[{en:'go',zh:'去',n:1}]));
 assert.match(xml,/来源未记录/);assert.doesNotMatch(xml,/生词表生词表|>001</);
});

test('filenames use the selected roster and keep ZIP entries distinct',async()=>{
 const roster='甲乙丙丁戊己'.split('').map(name=>({name,words:entries(1)}));
 const pick=(n,wholeClass=false)=>({...cls,students:roster.slice(0,n),wholeClass});
 assert.equal(sheetFilename(pick(0)),'');
 assert.equal(sheetFilename(pick(1,true)),'甲的生词单.docx');
 assert.equal(sheetFilename(pick(2)),'甲、乙的生词单.docx');
 assert.equal(sheetFilename(pick(3,true)),'示例班全班的生词单.docx');
 assert.equal(sheetFilename(pick(5),true),'甲、乙、丙、丁、戊的生词单.zip');
 assert.equal(sheetFilename(pick(6)),'示例班（6人）的生词单.docx');
 assert.equal(sheetFilename(pick(6,true)),'示例班全班的生词单.docx');
 const zip=await classWordFiles({...pick(2),scope:'all'},true);
 assert.equal(zip.name,'甲、乙的生词单.zip');
 assert.ok((await zip.blob.text()).includes('甲的生词单.docx'));
 assert.equal(sheetFilename({students:[{name:'A/B'},{name:'A:B'}]}),'A_B、A_B（2）的生词单.docx');
 assert.ok(Buffer.byteLength(sheetFilename({students:roster.slice(0,5).map(s=>({name:s.name.repeat(60)}))}))<=255);
});

test('weekly prints keep full meanings, balanced partial pages and original positions',async()=>{
 const zh='理解；懂得；明白某人的想法；领会某句话的意思；了解情况';
 const words=entries(51);words[0].zh=zh;
 const xml=await body(wordSheet('示例','本周生词表',words));
 assert.ok(xml.includes(zh));
 assert.equal((xml.match(/<w:tr>/g)||[]).length,28);
 assert.equal((xml.match(/<w:trHeight[^>]+atLeast/g)||[]).length,28);
 assert.ok(xml.includes('>073<'));
 const long=entries(50).map(w=>({...w,zh}));
 const doc=await body(wordSheet('示例','本月生词表',long));
 assert.equal(doc.split(zh).length-1,50);
 assert.equal((doc.match(/<w:tbl>/g)||[]).length,2);
});
