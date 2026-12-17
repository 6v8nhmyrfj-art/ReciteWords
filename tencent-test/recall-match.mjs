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
const chinese = text => clean(text).replace(pos, '').replace(/\s+/g, '')
  .replace(/\.{3,}/g, '……').replace(/[。.!?,、;]+$/, '');

// A comma in a sentence or in a pattern such as “如果……，就……” is not
// an alternative meaning. Do not accept one clause as the whole answer.
function senses(word) {
  const text = typeof word.zh === 'string' ? word.zh.trim() : '';
  if (word.kind === 'sentence' || /[。!?？！]/.test(text)) return [text.replace(pos, '')];
  const separators = /[()（）…]/.test(text) || text.includes('...') ? /[;；\n]/ : /[;；,，、/\n]/;
  return text.split(separators).map(s => s.trim().replace(pos, '')).filter(Boolean);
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
  // Never discard unrecognized words or negation, even after a correct meaning.
  if ((chinese(text) && chinese(text)===chinese(word.zh)) || allowed.has(chinese(text)) || allowed.has(chinese(answers))) return true;
  const parts = answers.split(/[;,、/\n]+/).map(chinese);
  return parts.length > 0 && parts.length <= 8 && parts.every(s => allowed.has(s));
}
