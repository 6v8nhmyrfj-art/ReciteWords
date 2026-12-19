import assert from 'node:assert/strict';
import test from 'node:test';
import {matchesRecall, recallPrompt, recallDictionaries,RECALL_GRADE_VERSION} from '../recall-match.mjs';

const EN = 'en-US', ZH = 'zh-CN';
const protect = Object.freeze({en:'protect',zh:'v. 保护；防护',pos:'v.'});
const expect = (word,lang,yes,no) => {
  for (const text of yes) assert.equal(matchesRecall(word,lang,text),true,`expected to accept "${text}" for ${word.en}`);
  for (const text of no) assert.equal(matchesRecall(word,lang,text),false,`expected to reject "${text}" for ${word.en}`);
};

test('shows only the cue, with no embedded part of speech or answer',()=>{
  assert.equal(recallPrompt(protect, EN),'保护');
  assert.equal(recallPrompt(protect, ZH),'protect');
  assert.equal(recallPrompt({en:'break',zh:'n./v. 休息；打破'}, EN),'休息');
  assert.equal(recallPrompt({zh:'在……之前'},EN),'在……之前');
  assert.equal(recallPrompt({en:'I’m here.'},ZH),'I’m here.');
});
test('normalizes phone punctuation, spacing and Unicode without substring or stem matches',()=>{
  expect(protect,EN,['PROTECT!',' Protect。 ','Ｐｒｏｔｅｃｔ？','protect\u200b'],['protects','protected','protector','protect destroy','pro tect','not protect','保卫','']);
  expect({en:'take care of',zh:'照顾'},EN,['Take  care   of!','take, care of'],['take care','care','take no care of','takecareof']);
  expect({en:'colour',zh:'颜色',alternatives:['color']},EN,['Color.','colour'],['colors']);
});
test('contractions must retain negation',()=>{
  expect({en:'do not give up',zh:'不要放弃'},EN,['Don’t give up!','do not give up'],['give up','do give up','dont give up','do not']);
  expect({en:"can't",zh:'不能'},EN,['can’t','cannot','can not'],['can','cant']);
  expect({en:'protect',zh:'保护'},ZH,['保护'],['不保护','并不保护','保护不了','保护，不保护','保护，破坏','保护或不保护']);
  expect({en:'disagree',zh:'不同意'},ZH,['不同意'],['同意','不','不太同意']);
});
test('each extra meaning must match a recorded sense or its approved synonyms',()=>{
  expect(protect,ZH,['保护','保 卫。','这个词的意思是：防护','保护、保卫','保护，防护','防护；保护'],['保','保卫国家','保护/破坏','意思是不保护','保卫（不保护）']);
  expect({en:'patient',zh:'n. 病人'},ZH,['病人'],['有耐心','耐心的']);
  expect({en:'patient',zh:'adj. 有耐心的'},ZH,['有耐心','耐心的'],['病人','没耐心']);
  expect({en:'fine',zh:'罚款'},ZH,['罚款'],['好的']);
  expect({en:'improve',zh:'改进/改善'},ZH,['提高','变得更好','改进，改善'],['改','提高，降低']);
  expect({en:'take part in',zh:'参加'},ZH,['参加','参与'],['参加比赛','不参加']);
});
test('patterns, clauses and qualifiers are not independent meanings',()=>{
  expect({en:'before',zh:'在……之前'},ZH,['在……之前','在...之前','之前'],['之后','在']);
  expect({en:'if',zh:'如果……，就……'},ZH,['如果……，就……'],['如果……','就……']);
  expect({en:'Stop, do not run.',zh:'停，不要跑。',kind:'sentence'},ZH,['停，不要跑。'],['停','不要跑','跑']);
  expect({en:'I',zh:'我（主格，单数）'},ZH,['我（主格，单数）'],['单数','主格']);
});
test('no pass for an invalid or empty answer',()=>{
  for (const lang of [EN,ZH]) expect(protect,lang,[],[null,{},'','\u200b','。！？',' '.repeat(501),'\n']);
  assert.equal(matchesRecall(null,EN,'protect'),false);
  assert.equal(matchesRecall({en:'protect'},EN,'protect'),false);
  assert.equal(matchesRecall(protect,'fr-FR','protect'),false);
});
test('weekly vocabulary annotations do not disclose answers or block normal dictation',()=>{
  const w={en:'difficulty',zh:'困难（复数 difficulties）'};
  assert.equal(recallPrompt(w,EN),'困难');
  expect(w,ZH,['困难'],['复数','不困难']);
  expect({en:'difficulties',zh:'困难（复数）'},ZH,['困难'],['复数']);
  expect({en:'a lot of / lots of',zh:'许多；大量'},EN,['a lot of','lots of'],['lots','lot']);
});
test('Chinese oral recall accepts notes and whole senses but rejects English echoes',()=>{
  expect({en:'be good at',zh:'擅长……'},ZH,['擅长','擅长……'],['不擅长','be good at']);
  expect({en:'mean',zh:'意思是；意味着'},ZH,['意思是','意味着','意思是；意味着。'],['mean','不是']);
  expect({en:'break into',zh:'闯入；突然开始（哭、笑等）'},ZH,['闯入；突然开始（哭、笑等）','闯入'],['哭','笑等']);
});

test('oral practice accepts equivalent Chinese senses across books; no opposite or mixed guesses',()=>{
  expect({en:'GLAD',zh:'高兴的',pos:'adj.'},ZH,['开心','快乐的','非常开心','意思是：很高兴','开心、高兴'],['不开心','很不开心','开心或不开心','高','开心，悲伤','GLAD']);
  expect({en:'joy',zh:'快乐'},ZH,['高兴','开心','愉快'],['不高兴','难过']);
  expect({en:'sad',zh:'难过的'},ZH,['伤心','悲伤的'],['高兴','不伤心']);
  expect({en:'kind',zh:'种类'},ZH,['种类'],['善良','友善']);
  expect({en:'use AI',zh:'使用AI'},ZH,['使用ai','使用ＡＩ'],['不使用AI']);
  expect({en:'work hard',zh:'认真地学习',kind:'phrase'},ZH,['认真学习'],['认真','认真地工作','不认真地学习']);
  expect({en:'agree',zh:'完全同意这个意见'},ZH,['完全同意这个意见'],['完全不同意这个意见']);
});

test('noun endings remain meaningful',()=>{
  expect({en:'birthplace',zh:'出生地',pos:'n.'},ZH,['出生地'],['出生']);
  expect({en:'quickly',zh:'迅速地',pos:'adv.'},ZH,['快速'],['慢慢']);
});

test('practice and scheduled oral recall share one sense dictionary',async()=>{
  const {readFileSync}=await import('node:fs');
  const sql=readFileSync(new URL('../deploy/tencent/migrations/recall-meaning-20261219.sql',import.meta.url),'utf8');
  assert.ok(sql.includes(RECALL_GRADE_VERSION));
  for(const [k,v] of Object.entries(recallDictionaries())){
    assert.deepEqual(JSON.parse(sql.split('$'+k+'$')[1]),v,k);
  }
});

test('spoken particles and nonessential annotations preserve the main sense',()=>{
  expect({en:'happy',zh:'快乐的',pos:'adj.'},ZH,
    ['开心','…开！ ，， 心！','【愉、悦】','嗯，意思是非常开心啊','很高兴呢','开心，，！！高兴。快乐','快\u200b乐'],
    ['很不开心','开心，不开心','不，，高兴','开心但很难过','。…','happy']);
  expect({en:'neighbor',zh:'邻居（英式 neighbour）'},ZH,['邻人','邻 居'],['英式','neighbour']);
  expect({en:'spend',zh:'花费（时间或金钱）'},ZH,['花钱','耗费','花费'],['不花钱','金钱']);
  expect({en:'set',zh:'设置；做好准备（Ready, set, go!）'},ZH,['设置','准备好','做好准备'],['ready','go']);
  expect({en:'dirty',zh:'脏的',pos:'adj.'},ZH,['脏','肮脏','不干净'],['干净']);
  expect({en:'flower',zh:'花',pos:'n.'},ZH,['花'],['花费','耗费']);
  expect({en:'province',zh:'省',pos:'n.'},ZH,['省'],['节约','节省']);
  expect({en:'agree',zh:'同意'},ZH,['赞同','赞成','认同'],['不…赞同','没有同意','同 意或不 同 意']);
  expect({en:'disagree',zh:'不同意'},ZH,['不，赞 成','反对'],['同意','赞同']);
});
test('compositional Chinese paraphrases preserve essential meaning',()=>{
  expect({en:'have a deeper understanding of',zh:'加深对……的理解'},ZH,['加深理解','有更深的了解','加深对……理解'],['误解','没有更深的了解']);
  expect({en:'look after children',zh:'照顾小孩'},ZH,['照看孩子们','照料儿童'],['小孩','照料父母','不照顾小孩']);
  expect({en:'get enough sleep',zh:'保证充足睡眠'},ZH,['保证充足的睡眠','保证充足睡眠','睡够'],['睡眠不足']);
  expect({en:'left happily',zh:'高兴地离开'},ZH,['高兴离开','开心地离开','快乐地离开'],['没有离开','难过地离开']);
  expect({en:'manage time wisely',zh:'合理管理时间'},ZH,['合理地管理时间','合理安排时间'],['管理','浪费时间']);
  expect({en:'the tree is like our parents',zh:'树如同我们的父母'},ZH,['树如同我们父母'],['树如同他们的父母']);
  expect({en:'change address',zh:'改变地址'},ZH,['改变地址'],['改变址']);
});
test('every synonym entry and headword variant tolerates inserted punctuation',()=>{
  const {vocab,heads}=recallDictionaries();
  let count=0;
  for(const [key,groups] of [['fixture',Object.entries(vocab)],...Object.entries(heads).map(([k,v])=>[k,v.map(s=>[s.split('|')[0],s])])]){
   for(const [zh,senses] of groups){
    for(const a of senses.split('|')){
     expect({en:key,zh},ZH,[a,'【！'+[...a].join('  ，，？  ')+'。】'],[]); count++;
    }
   }
  }
  assert.ok(count>4000);console.log('Tested '+count+' meaning pairs, plain and noisy');
});
