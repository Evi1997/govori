// Pure text work: no page, no engine. Tested in tests/text.test.js.

// ---------- names ----------
function nameForms(n) {
  const s = n.slice(0, -1), e = n.slice(-1);
  if (e === 'а') return [n, s + (/[гкхжшчщ]$/.test(s) ? 'и' : 'ы'), s + 'е', s + 'у', s + 'ой', s + 'ей', ...(/[жш]$/.test(s) ? [s] : [])];
  if (e === 'я') return [n, s + 'и', s + 'е', s + 'ю', s + 'ей', s + 'ёй'];
  if (e === 'й') return [n, s + 'я', s + 'ю', s + 'ем', s + 'е'];
  if (e === 'ь') return [n, s + 'я', s + 'ю', s + 'ем', s + 'е'];
  if (n === 'лев') return ['лев', 'льва', 'льву', 'львом', 'льве'];
  return [n, n + 'а', n + 'у', n + 'ом', n + 'е'];
}

const LAT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const toLatin = s => cap([...s.toLowerCase()].map(c => LAT[c] ?? c).join(''));
const CYR = [['shch', 'щ'], ['yo', 'ё'], ['zh', 'ж'], ['kh', 'х'], ['ts', 'ц'], ['ch', 'ч'], ['sh', 'ш'], ['yu', 'ю'], ['ya', 'я'], ['a', 'а'], ['b', 'б'], ['v', 'в'], ['g', 'г'], ['d', 'д'], ['e', 'е'], ['z', 'з'], ['i', 'и'], ['y', 'й'], ['k', 'к'], ['l', 'л'], ['m', 'м'], ['n', 'н'], ['o', 'о'], ['p', 'п'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['f', 'ф'], ['h', 'х'], ['c', 'к'], ['x', 'кс'], ['w', 'в'], ['j', 'дж'], ['q', 'к']];
function toCyrillic(s) {
  const low = s.toLowerCase(), known = NAMES.find(n => n[1].toLowerCase() === low);
  if (known) return cap(known[0]);
  let out = '', i = 0;
  while (i < low.length) {
    const hit = CYR.find(([l]) => low.startsWith(l, i));
    if (hit) { out += hit[1]; i += hit[0].length; } else out += low[i++];
  }
  return cap(out);
}

// people: [{ru, en}] the user's own list. Those always count as names, even if they are also words.
function nameTable(people = []) {
  const t = new Map();
  for (const [ru, en, full, word] of NAMES) for (const f of nameForms(ru)) if (!t.has(f)) t.set(f, { ru: cap(ru), en, full, word: !!word });
  for (const p of people) {
    if (!p.ru) continue;
    const ru = p.ru.toLowerCase(), known = NAMES.find(n => n[0] === ru);
    for (const f of nameForms(ru)) t.set(f, { ru: cap(ru), en: p.en || toLatin(ru), full: known ? known[2] : '', word: false, who: p.who || '' });
  }
  return t;
}

const WORD = /[а-яё]+(?:-[а-яё]+)*/gi;

// ---------- punctuation ----------
const ASK = /^(кто|кого|кому|кем|что|чего|чему|чем|чём|где|когда|куда|откуда|почему|зачем|как|какой|какая|какое|какие|какого|какую|сколько|чей|чья|чьё|чьи)$/;
const LINK = /^(что|чтобы|если|когда|который|которая|которое|которые|которого|которую|которым|где|куда|откуда|почему|зачем|сколько|а|но|зато|хотя|пока)$/;
const GLUE = /^(и|а|но|ну|вот|не|ни|да|или|потому|то|так|для|с|со|о|об|от|до|за|на|в|во|у|к|из|по|про|без|кое|мало|всё|все|только|даже|того|вообще|хоть)$/;
const PRON = /^(я|ты|он|она|оно|мы|вы|они)$/;
const PAST = /[а-яё]{2,}(л|ла|ли|ло|лся|лась|лись)$/;
const YOU = /[а-яё]{2,}(ешь|ишь|ёшь|ешься|ишься|ёшься)$/;
const YOUPL = /^(хотите|будете|знаете|любите|можете|понимаете|помните|живёте|работаете|говорите|едите|пьёте|поедете|пойдёте)$/;
const STATE = /^(голодный|голодная|голодные|устал|устала|устали|готов|готова|готовы|замёрз|замёрзла|замёрзли|уверен|уверена|серьёзно|дома|спишь)$/;

// Words the small recogniser invents, and what was almost certainly said.
const MISHEARD = { боща: 'борща', боча: 'борща', больша: 'борща', борча: 'борща' };

// Speech arrives as bare lower-case words, with ¦ where the speaker paused. Without commas and question marks
// the translator guesses badly, so put the obvious ones back.
function punctuate(raw) {
  raw = raw.replace(/[а-яё]+/g, w => MISHEARD[w] || w);
  if (/[.,?!A-Za-zА-ЯЁ]/.test(raw)) {
    const text = raw.replace(/\s*¦\s*/g, ' ').trim();
    if (!text || !/^[А-ЯЁ]/.test(text) || /[.?!…]$/.test(text)) return text;
    // The sharper recogniser writes commas but often forgets the last mark.
    const last = text.split(/[.?!]\s*/).pop();
    return text.replace(/,$/, '') + punctuate(last.toLowerCase().replace(/[^а-яё -]/g, '')).slice(-1);
  }
  const words = [], pause = [];
  for (const tok of raw.split(/\s+/)) {
    if (tok === '¦') pause[words.length] = true;
    else if (tok) words.push(tok);
  }
  if (!words.length) return '';
  const sentences = [[]];
  let verb = false;
  words.forEach((w, i) => {
    const prev = words[i - 1], next = words[i + 1];
    let cur = sentences[sentences.length - 1];
    const linked = LINK.test(w) || GLUE.test(w) || (prev && GLUE.test(prev));
    const newThought = verb && prev && PAST.test(prev) && PRON.test(w) && next && !linked
      || verb && cur.length > 2 && w === 'не' && next && YOU.test(next) && ASK.test(cur[0].w);
    const twoAsks = prev && STATE.test(prev) && /^(ты|вы)$/.test(cur[0]?.w || '') && (YOU.test(w) || YOUPL.test(w));
    const homePhrase = cur.length > 2 && HEARD_BARE.has(bare(cur.map(x => x.w).join(' ')));
    if (cur.length && (twoAsks || homePhrase && !linked || !linked && pause[i] && cur.length > 1 || newThought)) { cur = []; sentences.push(cur); verb = false; }
    let comma = false;
    if (cur.length) {
      if (LINK.test(w) && !GLUE.test(prev)) comma = true;
      else if (/^(а|но)$/.test(w) && !/^(ну|и)$/.test(prev)) comma = true;
      else if (w === 'потому' && next === 'что') comma = true;
      else if (w === prev && w.length > 2) comma = true;
      else if (w === 'пожалуйста' || prev === 'пожалуйста') comma = true;
      else if (cur.length === 1 && /^(да|нет|конечно|спасибо|слушай|слушайте|привет)$/.test(prev) && !/^(нет|вам|тебе|за|большое|огромное)$/.test(w)) comma = true;
      else if (pause[i]) comma = cur.length > 1 && !GLUE.test(prev);
    }
    if (PAST.test(w) || YOU.test(w) || /(ет|ит|ют|ят|ем|им|ется|ится)$/.test(w)) verb = true;
    cur.push({ w, comma });
  });
  return sentences.map(s => {
    const w = s.map(x => x.w), body = w.filter(x => !/^(а|и|ну|так|но|вот|слушай|скажи)$/.test(x));
    const first = body[0] || '', second = body[1] || '';
    const calm = /^(когда|что)$/.test(first) && w.length > 6 || first === 'как' && /^(хорошо|вкусно|красиво|здорово|жаль|смешно|только|раз|говорится)$/.test(second);
    const q = !calm && (ASK.test(first) || /^(во|с|со|о|об|у|к|от|из|на|в|за|до|по)$/.test(first) && ASK.test(second))
      || w.includes('ли')
      || w.length <= 9 && !w.some(x => /^(если|что|чтобы|когда|всегда|никогда)$/.test(x)) && !body.slice(1).some(x => ASK.test(x)) && w.some((x, i) => (YOU.test(x) || YOUPL.test(x)) && w[i - 1] !== 'как')
      || w.length <= 4 && /^(ты|вы)$/.test(first) && w.some(x => STATE.test(x));
    return cap(s.map((x, i) => (x.comma ? ',' : '') + (i ? ' ' : '') + x.w).join('')) + (q ? '?' : '.');
  }).join(' ');
}

// ---------- before and after the translation engine ----------
const bare = s => s.toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const HEARD_BARE = new Map(Object.entries(HEARD).map(([k, v]) => [bare(k), v]));
const QUICK_BARE = new Map(Object.entries(QUICK).map(([k, v]) => [bare(k), v]));
const pick = (s, woman) => s.replace(/\{([^|}]*)\|([^}]*)\}/g, (_, m, f) => woman ? f : m);


function prepareRussian(shown, names) {
  let first = true;
  let s = shown.replace(WORD, (w, at) => {
    const low = w.toLowerCase(), hit = names.get(low);
    const starts = first || /[.?!]\s*$/.test(shown.slice(0, at));
    first = false;
    if (!hit) return w;
    // A name that is also a word counts only if it is written as a name in the middle of a sentence.
    if (hit.word && (starts || w[0] === w[0].toLowerCase())) return w;
    return hit.en;
  });
  s = s.replace(/[А-ЯЁа-яё]+/g, w => {
    const low = w.toLowerCase();
    let o = low;
    if (low === 'кушайте') o = 'ешьте'; else if (low === 'кушай') o = 'ешь'; else if (low === 'кушать') o = 'есть';
    else if (low === 'покушать') o = 'поесть'; else if (low === 'покушай') o = 'поешь'; else if (low === 'кушаешь') o = 'ешь';
    else if (/^борщ(а|у|ом|е)?$/.test(low)) return 'borscht';
    else if (low === 'сними') o = 'снимай'; else if (low === 'снимите') o = 'снимайте'; else if (low === 'надень') o = 'надевай'; else if (low === 'наденьте') o = 'надевайте';
    return o === low ? w : w[0] === w[0].toUpperCase() ? cap(o) : o;
  });
  return s;
}

// A person wrote this translation already? Then use it.
const knownRussian = s => HEARD_BARE.get(bare(s));
function knownEnglish(s, woman) {
  const b = bare(s);
  if (QUICK_BARE.has(b)) return pick(QUICK_BARE.get(b), woman);
  const p = PHRASES.find(p => bare(p[1]) === b);
  return p && pick(p[2], woman);
}

// The engine mangles many Russian names. So "Give it to Kolya" goes in as "Give it to Misha", which it declines
// correctly, and the name is swapped back in the same grammatical case: Мише becomes Коле.
const HE = new Set('миша гоша паша лёша алёша антоша дима митя вова володя коля толя серёжа сережа витя петя ваня костя юра боря гена валера федя лёва сёма рома слава стас'.split(' '));
const STANDINS = { she: ['Masha', 'Natasha'], he: ['Misha', 'Grisha'], hard: ['Ivan', 'Anton'] };
const STAND_RU = { Masha: 'маша', Natasha: 'наташа', Misha: 'миша', Grisha: 'гриша', Ivan: 'иван', Anton: 'антон' };
function swapNames(en, people = []) {
  const all = [...people.filter(p => p.ru && p.en).map(p => [p.ru.toLowerCase(), p.en]), ...NAMES.filter(n => !n[3]).map(n => [n[0], n[1]])];
  const used = [], count = { she: 0, he: 0, hard: 0 };
  let text = en;
  for (const [ru, lat] of all) {
    if (used.some(u => u.ru === ru)) continue;
    const re = new RegExp('(?<![\\p{L}])' + lat.replace(/[^\p{L}\p{N} -]/gu, '') + '(?![\\p{L}])', 'giu');
    if (!lat.trim() || !re.test(text)) continue;
    const kind = !/[ая]$/.test(ru) ? 'hard' : HE.has(ru) ? 'he' : 'she';
    const stand = STANDINS[kind][count[kind]++];
    if (!stand) continue;
    text = text.replace(re, '\u0001' + used.length + '\u0001');
    used.push({ ru, stand });
  }
  return { text: text.replace(/\u0001(\d+)\u0001/g, (_, k) => used[k].stand), used };
}
function restoreNames(ru, used) {
  return ru.replace(WORD, w => {
    for (const u of used) {
      const at = nameForms(STAND_RU[u.stand]).indexOf(w.toLowerCase());
      if (at < 0) continue;
      const f = nameForms(u.ru);
      if (!/[ая]$/.test(u.ru)) return cap(f[at] || f[0]);
      if (at === 6) return cap(u.ru);
      return cap(at < 4 ? f[at] : /[жшцчщ]а$/.test(u.ru) ? f[5] : f[4]);
    }
    return w;
  });
}

// ---------- help around a line ----------
function notesFor(ru, names) {
  const low = ru.toLowerCase(), out = [];
  for (const [re, label, text] of NOTES) if (re.test(low)) out.push([label, text]);
  const seen = new Set();
  let first = true;
  for (const m of ru.matchAll(WORD)) {
    const hit = names.get(m[0].toLowerCase());
    if (hit && !seen.has(hit.ru) && !(hit.word && (first || m[0][0] === m[0][0].toLowerCase()))) {
      seen.add(hit.ru);
      const bits = [hit.who, hit.full && 'short for ' + hit.full].filter(Boolean).join(', ');
      if (bits) out.push([hit.en, cap(bits) + '.']);
    }
    first = false;
  }
  return out.slice(0, 3);
}

function suggest(recent) {
  const text = recent.join(' ').toLowerCase();
  const hits = TOPICS.map(([re, name, list]) => {
    let at = -1;
    for (const m of text.matchAll(new RegExp(re.source, 'g'))) at = m.index;
    return { name, list, at };
  }).filter(x => x.at >= 0).sort((a, b) => b.at - a.at);
  const lines = [...new Set([...hits.slice(0, 2).flatMap(h => h.list.slice(0, 4)), ...ALWAYS])].slice(0, 9);
  return { topic: hits[0] ? hits[0].name : '', lines: lines.map(l => PHRASES.find(p => p[1] === l)).filter(Boolean) };
}

// Russian has a polite "you" and a close "you". Say which one came out.
function manner(ru) {
  const w = ' ' + ru.toLowerCase().replace(/[^а-яё]+/g, ' ') + ' ';
  if (/ (вы|вас|вам|вами|ваш|ваша|ваше|ваши|вашу|вашей|вашего) |(те|тесь) /.test(w) && !/ (дете|свете) /.test(w)) return 'polite';
  if (/ (ты|тебя|тебе|тобой|твой|твоя|твоё|твои|твою|твоей|твоего) |(ешь|ишь|ёшь) /.test(w)) return 'close';
  return '';
}

if (typeof module === 'object') module.exports = { punctuate, prepareRussian, knownRussian, knownEnglish, swapNames, restoreNames, notesFor, suggest, manner, nameTable, nameForms, toCyrillic, toLatin, pick, bare, PHRASES, TOPICS, ALWAYS };
