// Local practice feedback. Keep Chinese rules in sync with rw_private.recall_zh. A match says nothing about pronunciation quality.
// Synonyms are scoped to a headword AND one of its recorded senses.
const synonyms = new Map([
  ['protect', ['保护', '保卫']],
  ['progress', ['进步', '进展']],
  ['communicate', ['交流', '沟通']],
  ['confident', ['自信的', '有信心的', '自信', '有信心']],
  ['advice', ['建议', '忠告']],
  ['improve', ['提高', '改善', '改进', '变得更好']],
  ['opportunity', ['机会', '机遇']],
  ['patient', ['耐心的', '有耐心的', '有耐心']],
  ['encourage', ['鼓励', '激励']],
  ['discover', ['发现', '发觉']],
  ['discuss', ['讨论', '商讨']],
  ['reduce', ['减少', '降低']],
  ['choose', ['选择', '挑选']],
  ['prepare', ['准备', '预备']],
  ['believe', ['相信', '信任']],
  ['beautiful', ['美丽的', '漂亮的', '好看的', '美丽', '漂亮', '好看']],
  ['difficult', ['困难的', '难的', '困难', '难']],
  ['important', ['重要的', '重要']],
  ['happy', ['高兴的', '快乐的', '开心的', '高兴', '快乐', '开心']],
  ['finish', ['完成', '结束']],
  ['quickly', ['迅速地', '快速地', '很快地', '迅速', '快速']],
  ['finally', ['终于', '最终', '最后']],
  ['arrive', ['到达', '抵达']],
  ['take part in', ['参加', '参与']],
  ['look after', ['照顾', '照料']],
  ['take care of', ['照顾', '照料']],
  ['be interested in', ['对……感兴趣', '对……有兴趣']],
]);

const pos = /^(?:(?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|det|aux|int|interj|phr)\.\s*\/?\s*)+/i;
const clean = value => typeof value === 'string'
  ? value.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '').trim()
  : '';
const english = text => clean(text).toLowerCase().replace(/[’‘]/g, "'")
  .replace(/[‐‑]/g, '-').replace(/[,.!?。]+$/, '').replace(/([a-z]),/g, '$1 ')
  .replace(/\b(can't|cannot)\b/g, 'can not').replace(/\bwon't\b/g, 'will not')
  .replace(/\b(do|does|did|would|could|should|must|might|is|are|was|were|have|has|had|need)n't\b/g, '$1 not')
  .trim().replace(/\s+/g, ' ');
const chinese = text => clean(text).toLowerCase().replace(pos, '').replace(/\s+/g, '')
  .replace(/\.{3,}/g, '……').replace(/[。.!?,、;]+$/, '');

// A comma in a sentence or in a pattern such as “如果……，就……” is not
// an alternative meaning. Do not accept one clause as the whole answer.
function senses(word) {
  const text = typeof word.zh === 'string' ? word.zh.trim() : '';
  if (word.kind === 'sentence' || /[。!?？！]/.test(text)) return [text.replace(pos, '')];
  const separators = /[()（）…]/.test(text) || text.includes('...') ? /[;；\n]/ : /[;；,，、/\n]/;
  return text.split(separators).map(s => s.trim().replace(pos, '')).filter(Boolean);
}

// Keep the exact same, non-transitive sense groups in the Tencent function.
const senseGroups = [["悲伤","难过","伤心","悲哀"],
  ["生气","发怒","愤怒","恼火"],
  ["惊讶","吃惊","惊奇","诧异"],
  ["害怕","恐惧","惧怕","害怕的"],
  ["担心","担忧","忧虑"],
  ["激动","兴奋"],
  ["累","疲倦","疲劳","疲惫"],
  ["漂亮","好看","美丽","漂亮的"],
  ["友好","友善"],
  ["善良","心地善良"],
  ["聪明","聪慧","机灵"],
  ["勇敢","有勇气"],
  ["有趣","有意思"],
  ["简单","容易","简易"],
  ["有名","著名","出名"],
  ["不同","不一样"],
  ["相同","一样"],
  ["快速","迅速","飞快","很快"],
  ["慢","慢慢","缓慢"],
  ["便宜","价钱低","价格低"],
  ["昂贵","贵","价格高"],
  ["干净","洁净"],
  ["自信","有信心"],
  ["糟糕","很糟"],
  ["礼貌","有礼貌"],
  ["幸运","走运"],
  ["巨大","庞大"],
  ["微小","很小"],
  ["相似","类似"],
  ["特别","特殊"],
  ["美味","好吃","可口"],
  ["贫穷","穷"],
  ["富有","富裕","有钱"],
  ["生病","有病"],
  ["无聊","乏味"],
  ["感谢","谢谢","感激"],
  ["喜爱","喜欢"],
  ["厌恶","讨厌"],
  ["保护","保卫","防护"],
  ["帮助","帮忙","协助"],
  ["结束","终结"],
  ["到达","抵达"],
  ["离开","离去"],
  ["获得","得到","取得"],
  ["购买","买"],
  ["选择","挑选","选取"],
  ["参加","参与"],
  ["照顾","照料","照看"],
  ["沟通","交流"],
  ["发觉","发现"],
  ["寻找","寻觅"],
  ["准备","预备"],
  ["解释","说明"],
  ["提高","提升"],
  ["记住","记得"],
  ["忘记","遗忘","忘掉"],
  ["告诉","告知"],
  ["回答","答复","回复"],
  ["建造","修建","建设"],
  ["减少","减低"],
  ["增加","增多"],
  ["明白","理解","懂得"],
  ["学习","学"],
  ["尝试","试一试","试试"],
  ["期待","盼望","期盼"],
  ["鼓舞","鼓励","激励"],
  ["相信","信任"],
  ["解决","处理好"],
  ["展示","展现"],
  ["机会","机遇"],
  ["方法","办法","方式"],
  ["原因","缘由"],
  ["孩子","儿童","小孩"],
  ["朋友","友人"],
  ["教师","老师"],
  ["父母","爸爸妈妈","双亲"],
  ["礼物","礼品"],
  ["假期","假日"],
  ["影片","电影"],
  ["旅行","旅游"],
  ["信息","讯息"],
  ["比赛","竞赛"],
  ["技能","技巧"],
  ["许多","很多","大量","好多"],
  ["马上","立刻","立即"],
  ["最后","最终"],
  ["经常","常常","时常"],
  ["有时","有时候"],
  ["通常","一般来说"],
  ["大约","大概","约"],
  ["突然","忽然"],
  ["因为","由于"],
  ["虽然","尽管"],
  ["但是","可是","然而"],
  ["因此","所以","因而"],
  ["此外","另外"],
  ["例如","比如"],
  ["擅长","善于"],
  ["放弃","舍弃"],
  ["意识到","认识到"],
  ["对感兴趣","对有兴趣"],
  ["准时","按时"],
  ["照相","拍照"],
  ["关心","在意"],
  ["缺少","缺乏"],
  ["小心","谨慎"],
  ["有耐心","耐心的"],
  ["认真","仔细"],
  ["高兴","开心","快乐","愉快","喜悦","欢喜","快活","感到高兴","感到开心","感到快乐","感到愉快"],
  ["紧张","紧张的"],
  ["健康","健康的"],
  ["安全","安全的"],
  ["重要","重要的"],
  ["有益","有好处"],
  ["兴旺","繁荣"],
  ["有价值","有价值的"],
  ["困难","困难的","难的","艰难","难"],
  ["安静","安静的","宁静"],
  ["努力","尽力"],
  ["出现","显现"],
  ["到处","处处"],
  ["同意","赞同"],
  ["反对","不同意"],
  ["不能","不可以"],
  ["必须","一定要"],
  ["回家","回到家"],
  ["出发","动身"],
  ["照顾好","照料好"],
  ["花费时间","花时间"]];
const aliases = new Map();
for (const group of senseGroups) for (const term of group) {
  if (!aliases.has(term)) aliases.set(term, new Set());
  for (const variant of group) aliases.get(term).add(variant);
}
function addSpokenForms(allowed, word) {
  if(word.kind==='sentence'||/[。!?？！]/.test(word.zh))return;
  const adjective=/\b(?:adj|adv)\./i.test(word.pos||'')||/^(?:adj|adv)\./i.test(word.zh);
  const base=[...allowed];
  for(const s of base) {
    // 地 can be part of a noun (出生地). Only strip it for adverbs.
    const modifier=adjective||s.endsWith('的')&&!s.endsWith('目的');
    const plain=modifier?s.replace(/[的地]$/,''):s;
    if(modifier && plain.length>=2)allowed.add(plain);
    const variants=aliases.get(s)||aliases.get(plain);
    if(!variants)continue;
    for(const v of variants){
      allowed.add(v);
      if(modifier&&!/[的地]$/.test(v))allowed.add(v+(s.endsWith('地')?'地':'的'));
    }
  }
}
// Preserve every content character and its order. Only optional spoken particles
// may differ, with at least 80% coverage of the longer expression.
const core=s=>s.replace(/了$/,'').replace(/^([一-龥]{2,}?)[的地]/,'$1');
function matchesSense(s,allowed,word){
  if(!s)return false;
  if(allowed.has(s))return true;
  if(word.kind==='sentence'||/[。!?？！]/.test(word.zh))return false;
  const spoken=s.replace(/^(?:非常|特别|很)(?=.{2,}$)/,'');
  if(spoken!==s && (/(?:adj|adv)\./i.test(word.pos||'')||/[的地]$/.test(word.zh)||/^(?:高兴|开心|快乐|愉快|难过|伤心|悲伤|生气|害怕|兴奋|喜欢)$/.test(spoken)) && allowed.has(spoken))return true;
  if(!/^[一-龥]{4,}$/.test(s))return false;
  for(const v of allowed){
    if(!/^[一-龥]{4,}$/.test(v)||/目的|土地|了解|地方|地点|地区|地球|当地|基地|场地|目的地/.test(v+'|'+s))continue;
    if(core(s)===core(v)&&core(s).length*5>=Math.max(v.length,s.length)*4)return true;
  }
  return false;
}

export function recallPrompt(word, lang) {
  if (!word) return '';
  if (lang === 'zh-CN') return typeof word.en === 'string' ? word.en.trim() : '';
  if (lang === 'en-US') {
    const cue = senses(word)[0] || '';
    // Dictionary annotations can include the spelling being tested.
    return cue.replace(/[（(][^（）()]*[a-zA-Z][^（）()]*[）)]/g, '').trim() || cue;
  }
  return '';
}

export function matchesRecall(word, lang, text) {
  if (!word || !clean(word.en) || !clean(word.zh) || typeof text !== 'string' || text.length > 500) return false;
  const key = english(word.en);
  if (lang === 'en-US') {
    const answer = english(text);
    if (!answer) return false;
    return key === answer || key.split(/\s+\/\s+/).includes(answer) || (Array.isArray(word.alternatives) &&
      word.alternatives.some(variant => english(variant) === answer));
  }
  if (lang !== 'zh-CN') return false;
  const answers = clean(text).replace(/^(?:这个词的意思是|意思是|意思为)\s*:?\s*/, '');
  const allowed = new Set(senses(word).map(chinese).filter(Boolean));
  // A pupil need not dictate editorial notes about inflection or usage.
  for (const sense of [...allowed]) {
    const plain = sense.replace(/\((?:复数|过去式|现在分词|过去分词|宾格|主格|人名|姓氏|不定冠词|长度单位|称谓|常用|英式动词|需结合上下文|[a-zA-Z])[^()]*\)$/, '');
    if (plain) allowed.add(plain);
    // Spoken answers omit dictionary placeholders, never either side of a clause.
    const spoken=plain.replace(/…+/g,'');
    if (spoken) allowed.add(spoken);
  }
  const group = synonyms.get(key);
  if (group?.some(s => allowed.has(s))) group.forEach(s => allowed.add(s));
  addSpokenForms(allowed,word);
  // Never discard unrecognized words or negation, even after a correct meaning.
  if ((chinese(text) && chinese(text)===chinese(word.zh)) || matchesSense(chinese(text),allowed,word) || matchesSense(chinese(answers),allowed,word)) return true;
  const parts = answers.split(/[;,、/\n]+/).map(chinese);
  return parts.length > 0 && parts.length <= 8 && parts.every(s => matchesSense(s,allowed,word));
}
