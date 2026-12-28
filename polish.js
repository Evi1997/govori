// The language sense around the translation engine.
// Before: spoken English is messy ("um, so I was like, how, how do I..."), so it is tidied and put plainly.
// After: Russian changes with who speaks and who is spoken to, so the grammar is made to fit both people.

// ---------- what was said, minus the stumbles ----------
function cleanSpeech(s) {
  let t = ' ' + s.replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim() + ' ';
  t = t.replace(/([,\s])(?:u+m+|u+h+|e+r+m*|h+m+|m{2,}|ah+)(?=[\s,.?!])[,.]?/gi, '$1');
  t = t.replace(/,\s*(?:like|you know|i mean|per se|basically|literally|let's say)\s*,/gi, ' ');
  t = t.replace(/\b(was|were|am|is|are|'m|'s|'re|it's|and|but|so|just|really) like,\s*/gi, '$1 ');
  t = t.replace(/^\s*(?:like|you know|i mean|okay so|ok so|well)\s*,\s*/i, ' ').replace(/,\s*(?:you know|per se|like)(?=\s*[.?!]?\s*$)/gi, '');
  // how, how do I -> how do I. But "very very" and "no, no" are meant.
  for (let i = 0; i < 2; i++) t = t.replace(/\b([a-z']+(?: [a-z']+){0,3})(?:[,.\-]* \1\b)+/gi, (m, w) => /^(very|really|no|yes|bye|so|had|that|please|come on|many|never)$/i.test(w) ? m : w);
  t = t.replace(/\s+([,.?!])/g, '$1').replace(/([,.?!])\s*,/g, '$1').replace(/^[\s,.]+/, '').replace(/\s+/g, ' ').trim();
  return t && t[0].toUpperCase() + t.slice(1);
}

const PAST_OF = { go: 'went', buy: 'bought', eat: 'ate', see: 'saw', come: 'came', do: 'did', have: 'had', make: 'made', take: 'took', get: 'got', meet: 'met', drink: 'drank', sleep: 'slept', say: 'said', tell: 'told', give: 'gave', find: 'found', forget: 'forgot', leave: 'left', lose: 'lost', think: 'thought', write: 'wrote', wake: 'woke', feel: 'felt', bring: 'brought', drive: 'drove', visit: 'visited', watch: 'watched', work: 'worked', walk: 'walked', cook: 'cooked', call: 'called', play: 'played', want: 'wanted', like: 'liked', arrive: 'arrived', travel: 'travelled', talk: 'talked', stay: 'stayed', help: 'helped', am: 'was', is: 'was', are: 'were' };
const TAGS = "isn't it|aren't you|aren't we|aren't they|don't you|don't we|doesn't he|doesn't she|doesn't it|isn't he|isn't she|didn't you|didn't he|didn't she|won't you|wasn't it|weren't you|can't you|is it|are you|do you|did you|will you|innit|huh";
const PLAIN = [
  [/\bgonna\b/gi, 'going to'], [/\bwanna\b/gi, 'want to'], [/\bgotta\b/gi, 'have to'], [/\blemme\b/gi, 'let me'], [/\bgimme\b/gi, 'give me'],
  [/\bdunno\b/gi, "don't know"], [/\b(?:'?cuz|'?cause|coz)\b/gi, 'because'], [/\by'?all\b/gi, 'you all'], [/\bkinda\b/gi, 'kind of'], [/\bsorta\b/gi, 'kind of'],
  [/^(you|we|they) (want to|going to|coming|ready|hungry|tired|okay|sure)\b(.*)\?$/i, (m, a, b, c) => (/want/i.test(b) ? 'do ' : 'are ') + a + ' ' + b + c + '?'],
  [/\b(what|where|when|how|why|are|do|did|will|can|have|if|see|thank)( are| do| did| will| can| have)? you guys\b/gi, '$1$2 you all'], [/\byou guys\b/gi, 'you all'], [/^(hi|hey|hello),? guys\b/i, '$1 everyone'],
  [/\bis it (?:ok|okay|all right|alright|fine|cool|possible) if (I|we) /gi, 'can $1 '], [/\b(?:do|would) you mind if (I|we) /gi, 'can $1 '], [/\bis it (?:ok|okay|possible) to /gi, 'can I '],
  [/^(?:so,? )?i (?:was|am|'m) (?:just )?wondering if you (?:could|can|would) (?:maybe |possibly |please )?(.*?)[.?]?$/i, 'can you please $1?'],
  [/^(?:so,? )?i (?:was|am) (?:just )?wondering if (i|we) (?:could|can) (?:maybe )?(.*?)[.?]?$/i, 'can $1 $2?'],
  [/\b(is|was|are|were|'s|'re|feel|feels|felt|am|'m) (?:kind|sort) of /gi, '$1 a little '], [/\b(?:kind|sort) of (?=(?:want|like|think|need|know|feel)\b)/gi, ''],
  [/\bi can make (?:you )?(something|food)\b/gi, 'I can cook something'], [/\bdo you want to come\?$/i, 'do you want to come with us?'], [/([,.] )you (?:want|wanna)( to)? /gi, '$1do you want$2 '],
  [/\b(?:a lot of|lots of|so much|much|heavy) traffic\b/gi, 'many traffic jams'],
  [/\bgrab (?=(?:something|some|a bite|a coffee|a drink|lunch|dinner|food)\b)/gi, 'get '], [/\ba bite to eat\b/gi, 'something to eat'],
  [/\blet me know\b/gi, 'tell me'], [/\bget it\b(?=[.,?!]|$)/gi, 'understand'], [/\b(\w+n't) really (understand|know)\b/gi, '$1 quite $2'], [/\bfigure (?:it )?out\b/gi, 'understand'],
  [/\bcan you say (?:it|that) again\b/gi, 'can you repeat that'], [/\bhang out\b/gi, 'spend time together'], [/\bpick (me|him|her|us|them) up\b/gi, 'meet $1'],
  [/\bi'?m good\b(?=[.,!]|$)/gi, "I'm fine"], [/\bno worries\b/gi, "it's okay"], [/\bmy bad\b/gi, 'sorry, my fault'], [/\bfor real\b/gi, 'really'], [/\bsuper (?=\w)/gi, 'very '],
  [/\bhelp (you|me|him|her|them) with the dishes\b/gi, 'help $1 wash the dishes'],
  [/\btake a (?:picture|photo|pic) together\b/gi, 'take a photo together'],
  // Said by people whose first language is not English.
  [/\bi have (\d+|twenty|thirty|forty|fifty|sixty)(?:[- ](\w+))? years\b(?! of)(?: old)?/gi, (m, a, b) => "I'm " + a + (b ? '-' + b : '') + ' years old'],
  [/\bi have (hungry|cold|hot|thirsty|tired|sleepy|afraid)\b/gi, "I'm $1"], [/\bexplain (me|us)\b/gi, 'explain to $1'], [/\bhow (?:do you|you) call (this|that|it)\b/gi, 'what is $1 called'], [/\bhow (?:it|this) is called\b/gi, 'what is this called'],
  [/\b(he|she|it) don't\b/gi, "$1 doesn't"], [/\bwhat means (?=\w)/gi, 'what does it mean, '], [/\bi am agree\b/gi, 'I agree'], [/\bi'?m agree\b/gi, 'I agree'],
];
function plainEnglish(s, woman) {
  let t = s.replace(/\bi(?:'m| am) married to (?!(?:a|an)\b)([a-z' ]+)/gi, woman ? '$1 is my husband' : '$1 is my wife');
  for (const [re, to] of PLAIN) t = t.replace(re, to);
  t = t.replace(new RegExp(',? (?:' + TAGS + ")\\?$", 'i'), (m, at) => m[0] === ',' || /n't/.test(m) && at > 0 ? ', right?' : m);
  if (/\b(yesterday|last (?:night|week|month|year|summer|winter|time)|\w+ (?:days?|weeks?|months?|years?|hours?|minutes?) ago)\b/i.test(t) && !/\b(did|didn't|was|were|had)\b/i.test(t)) {
    t = t.replace(/\b(i|we|they|you|he|she)( never| always| just| also| only)? ([a-z]+)\b/gi, (m, who, adv, v) => {
      const w = PAST_OF[v.toLowerCase()] || PAST_OF[v.toLowerCase().replace(/(?:es|s)$/, '')];
      return w ? who + (adv || '') + ' ' + (w === 'were' || /^(i|he|she)$/i.test(who) || w !== 'was' ? w : 'were') : m;
    }).replace(/\bI'm\b/g, 'I was');
  }
  return t && t[0].toUpperCase() + t.slice(1);
}

// ---------- who is being spoken to ----------
// The engine chooses between вы and ты by guessing. Opening with "Sir," "Mom," or "Buddy," settles it, and the opening is then taken off again.
const OPEN = { polite: ['Sir, ', 'Ladies and gentlemen, '], her: ['Mom, ', 'Masha, '], him: ['Buddy, ', 'My son, '] };
const OPENED = /^(?:сэр|господин|(?:дамы|леди) и (?:господа|джентльмены)|маша|(?:мой )?сын(?: мой|ок)?|мам(?:а|очка|уля)?|мать|приятель|дружище|дружок|друг(?: мой)?|чувак|братан|брат|парень|бадди)\s*[,!.:]\s*/i;
// Only lines spoken to somebody: with "you" in them, or orders such as "sit down".
const ABOUT = /^(?:i|i'\w+|we|we'\w+|he|he's|she|she's|they|they'\w+|it|it's|this|that|that's|there|there's|my|our|his|her|their|the|a|an|yes|no|okay|ok|oh|wow|hello|hi|hey|thanks|good|great|very|so|what a|where is|where's|where are the|what is|what's|who|when is|how much|how far|one|two|today|tomorrow|yesterday|everything|everyone|nothing|maybe)\b/i;
const toSomeone = s => /\b(you|your|yours|yourself|you're|you've|you'll|you'd|please)\b/i.test(s) || !ABOUT.test(s);
function openWith(sentence, opening) {
  const body = /^(I\b|I'|[A-Z][a-z]+ (?:is|was|and|has)\b|Masha|Natasha|Misha|Grisha|Ivan|Anton)/.test(sentence) ? sentence : sentence[0].toLowerCase() + sentence.slice(1);
  return opening + body;
}
const takeOff = ru => { const m = ru.match(OPENED); if (!m) return null; const r = ru.slice(m[0].length); return r && r[0].toUpperCase() + r.slice(1); };

// Orders: скажи to a friend, скажите to an elder.
const ORDERS = 'скажи дай возьми подожди погоди посмотри помоги волнуйся беспокойся переживай забудь забывай иди приходи звони позвони напиши пиши покажи открой закрой положи поставь попробуй послушай слушай прости извини будь давай говори повтори объясни спроси спрашивай принеси отдай оставь держи бери встань ложись отдыхай остановись проходи заходи приезжай передай поверь смотри жди поправь расскажи рассказывай научи перестань уходи надень сними выключи включи напомни купи приготовь налей присядь поторопись садись береги подойди останься помни дождись сделай делай найди выбери выбирай проверь угощайся думай кушай разбуди обещай обними знай следи поешь отпусти'.split(' ');
const TO_YOU = new Map([['сядь', 'садитесь']]), TO_THOU = new Map([['сядьте', 'садись']]);
for (const o of ORDERS) { const you = /ся$/.test(o) ? o.slice(0, -2) + 'тесь' : /сь$/.test(o) ? o.slice(0, -2) + 'тесь' : o + 'те'; TO_YOU.set(o, you); TO_THOU.set(you, o); }
TO_YOU.delete('поешь');
const closeYou = / (?:ты|тебя|тебе|тобой|твой|твоя|твоё|твое|твои|твою|твоей|твоего|твоим|твоём|твоих|(?!лишь)[а-яё]+(?:ешь|ёшь|ишь)|ешь|дашь) /, politeYou = / (?:вы|вас|вам|вами|ваш|ваша|ваше|ваши|вашу|вашей|вашего|вашим|вашем|ваших) /;
const flat = ru => ' ' + ru.toLowerCase().replace(/[^а-яё]+/g, ' ') + ' ';
const wrongYou = (ru, to) => (to === 'polite' ? closeYou : politeYou).test(flat(ru));
const YOURS = [['ваш', 'твой'], ['ваша', 'твоя'], ['ваше', 'твоё'], ['ваши', 'твои'], ['вашу', 'твою'], ['вашей', 'твоей'], ['вашего', 'твоего'], ['вашему', 'твоему'], ['вашим', 'твоим'], ['вашем', 'твоём'], ['ваших', 'твоих']];
const YOURS_THOU = new Map(YOURS), YOURS_YOU = new Map(YOURS.map(([a, b]) => [b, a]));
const orders = (ru, to) => (/ (?:вы|вас|вам|вами|ты|тебя|тебе|тобой) /.test(flat(ru)) ? ru : ru.replace(/[А-Яа-яЁё]+/g, w => { const x = (to === 'polite' ? YOURS_YOU : YOURS_THOU).get(w.toLowerCase()); return x ? keepCase(w, x) : w; })).replace(/[А-Яа-яЁё]+/g, w => { const x = (to === 'polite' ? TO_YOU : TO_THOU).get(w.toLowerCase()); return x ? keepCase(w, x) : w; });

// Set phrases a dictionary gets wrong. [to вы|to ты], {he says|she says}.
const SET = {
  "i'm full": 'Я {наелся|наелась}', "i'm so full": 'Я так {наелся|наелась}', "i'm stuffed": 'Я {объелся|объелась}', "it's up to you": '[Как хотите|Как хочешь]', 'up to you': '[Как хотите|Как хочешь]', 'as you like': '[Как хотите|Как хочешь]', 'you decide': '[Решайте вы|Решай ты]',
  'never mind': 'Ничего, неважно', "it's not a big deal": 'Ничего страшного', 'no big deal': 'Ничего страшного', "it's okay": 'Всё в порядке', "that's okay": 'Ничего страшного', 'no problem': 'Без проблем', "you're welcome": 'Пожалуйста', "don't mention it": 'Не за что',
  'help yourself': '[Угощайтесь|Угощайся]', 'take care': '[Берегите|Береги] себя', 'how are you': '[Как у вас дела|Как у тебя дела]?', "how are you doing": '[Как у вас дела|Как у тебя дела]?', "how's it going": 'Как дела?', "what's up": 'Как дела?', 'nice to meet you': 'Очень приятно познакомиться', 'nice to meet you too': 'Мне тоже очень приятно',
  'have a nice day': 'Хорошего дня', 'have a good day': 'Хорошего дня', 'have a good trip': 'Счастливого пути', 'have a safe trip': 'Счастливого пути', 'have a good night': 'Спокойной ночи', 'sleep well': 'Спокойной ночи', 'good luck': 'Удачи', 'hurry up': '[Поторопитесь|Поторопись]', 'sit down': '[Садитесь|Садись]', 'have a seat': '[Садитесь|Садись]', 'come in': '[Заходите|Заходи]',
  'i miss you': 'Я по [вам|тебе] скучаю', "i'm on my way": 'Я уже еду', 'sounds good': 'Отлично', 'me too': 'Я тоже', 'same here': 'Я тоже', 'bless you': '[Будьте здоровы|Будь здоров]', 'what do you mean': 'Что [вы имеете|ты имеешь] в виду?', "i don't care": 'Мне всё равно', "i don't mind": 'Я не против', "i can't wait": 'Жду не дождусь', 'good job': 'Молодец', 'well done': 'Молодец', "don't worry": '[Не волнуйтесь|Не волнуйся]', "don't worry about it": '[Не волнуйтесь|Не волнуйся] об этом', 'it was delicious': 'Было очень вкусно', "it's delicious": 'Очень вкусно', 'sorry, my fault': 'Извини[те|], это я {виноват|виновата}', 'i see': 'Понятно', 'got it': '{Понял|Поняла}', 'i understand': 'Я понимаю', 'thank you': 'Спасибо', 'thanks': 'Спасибо', 'yes': 'Да', 'no': 'Нет', 'okay': 'Хорошо', 'sorry': 'Извини[те|]', 'please': 'Пожалуйста', 'excuse me': 'Извини[те|]', "i'm lost": 'Я {заблудился|заблудилась}', 'cheers': 'Ну, за [вас|тебя]!',
};
const setPhrase = (s, to, woman) => { const p = SET[s.toLowerCase().replace(/[.!?,\s]+$/, '')]; return p && p.replace(/\[([^|\]]*)\|([^\]]*)\]/g, (_, a, b) => to === 'polite' ? a : b).replace(/\{([^|}]*)\|([^}]*)\}/g, (_, a, b) => woman ? b : a); };

// ---------- who is speaking ----------
const L = '[А-Яа-яЁё]';
const PAIRS = 'рад/рада сыт/сыта готов/готова голоден/голодна уверен/уверена счастлив/счастлива должен/должна занят/занята согласен/согласна болен/больна благодарен/благодарна свободен/свободна жив/жива здоров/здорова прав/права виноват/виновата знаком/знакома удивлён/удивлена удивлен/удивлена тронут/тронута влюблён/влюблена влюблен/влюблена разочарован/разочарована взволнован/взволнована впечатлён/впечатлена впечатлен/впечатлена расстроен/расстроена потрясён/потрясена потрясен/потрясена вынужден/вынуждена обязан/обязана похож/похожа замужем/замужем нужен/нужна сам/сама один/одна такой/такая самый/самая голодный/голодная уставший/уставшая первый/первая единственный/единственная полон/полна зол/зла родился/родилась пьян/пьяна трезв/трезва смущён/смущена смущен/смущена заинтересован/заинтересована приглашён/приглашена приглашен/приглашена женатый/замужняя простужен/простужена '
  + 'ел/ела шёл/шла шел/шла пошёл/пошла пошел/пошла пришёл/пришла пришел/пришла ушёл/ушла ушел/ушла нашёл/нашла нашел/нашла вышел/вышла зашёл/зашла зашел/зашла подошёл/подошла подошел/подошла дошёл/дошла дошел/дошла прошёл/прошла прошел/прошла перешёл/перешла перешел/перешла съел/съела сел/села поел/поела лёг/легла лег/легла мог/могла смог/смогла помог/помогла принёс/принесла принес/принесла нёс/несла нес/несла привёз/привезла привез/привезла вёз/везла вез/везла отвёз/отвезла отвез/отвезла привык/привыкла замёрз/замёрзла замерз/замерзла промок/промокла проник/проникла сжёг/сожгла сжег/сожгла испёк/испекла испек/испекла умер/умерла запер/заперла спас/спасла вырос/выросла рос/росла заблудился/заблудилась';
const TO_F = new Map(), TO_M = new Map();
for (const p of PAIRS.split(/\s+/)) { const [m, f] = p.split('/'); if (!TO_F.has(m)) TO_F.set(m, f); if (!TO_M.has(f)) TO_M.set(f, m); }
// Words that end like past verbs but are not.
const NOT_VERB = new Set('стол пол угол был-бы футбол зал мол школа сила скала смола акула кукла пчела стрела игла мыла мила тела дела села похвала начала сначала было мало только мел отдел раздел предел орёл осёл узел козёл посёл котёл журнал канал материал финал сигнал вокзал персонал потенциал процентов бокал металл капитал идеал общала щёл пепел канала вокзала зала стола пола отдела металла бокала журнала'.split(' '));
const keepCase = (from, to) => from[0] !== from[0].toLowerCase() ? to[0].toUpperCase() + to.slice(1) : to;
function flip(word, woman) {
  const w = word.toLowerCase();
  if (woman) {
    if (TO_F.has(w)) return keepCase(word, TO_F.get(w));
    if (TO_M.has(w) || NOT_VERB.has(w)) return word;
    if (/[аяеёиоуы]л$/.test(w) && w.length > 2) return word + 'а';
    if (/[аяеёиоуы]лся$/.test(w)) return word.slice(0, -2) + 'ась';
    return word;
  }
  if (TO_M.has(w)) return keepCase(word, TO_M.get(w));
  if (TO_F.has(w) || NOT_VERB.has(w)) return word;
  if (/[аяеёиоуы]ла$/.test(w) && w.length > 3) return word.slice(0, -1);
  if (/[аяеёиоуы]лась$/.test(w)) return word.slice(0, -3) + 'ся';
  return word;
}
const CHANGES = w => { const l = w.toLowerCase(); return flip(l, true) !== l || flip(l, false) !== l; };
const OTHERS = /^(?:ты|он|она|оно|мы|вы|они|кто|никто|кто-то|что-то|ничто|всё|все|это|который|которая|которое|которые|каждый)$/i;
const CARRY = /^(?:и|а|но|поэтому|потом|затем|так|что|или|тоже|также|даже|сразу|просто|не|ни|уже|ещё|очень|рано|поздно|немного|наконец|потому|только|чуть|опять|снова|вчера|сегодня|бы)$/i;
const ADJ_INSTR = [[/ым$/, 'ой'], [/им$/, 'ей']];

// Makes everything "я" does agree with the speaker: я устал / я устала. Leaves everybody else alone.
function fitSpeaker(ru, woman) {
  return ru.replace(/[^.?!]+[.?!]*/g, sentence => {
    let mine = false;                          // are we inside something that "я" does?
    return sentence.split(/([,;:—]\s*|\s+-\s+)/).map((clause, i) => {
      if (i % 2) return clause;
      const words = clause.match(new RegExp(L + '+(?:-' + L + '+)*|[^А-Яа-яЁё]+', 'g')) || [];
      const real = words.filter(w => /[А-Яа-яЁё]/.test(w));
      const hasI = real.some(w => /^я$/i.test(w)), other = real.some(w => OTHERS.test(w) && !/^(всё|все|это|что-то)$/i.test(w));
      if (!hasI && /^(?:извини|прости)(?:те)?$/i.test(real[0] || '')) { mine = true; return clause; }   // Извините, что опоздала
      if (!hasI) {
        // "Я устал, поэтому лёг спать": still me, if the clause goes straight to its verb.
        const first = real.find(w => !CARRY.test(w));
        if (!mine || other || !first || /^(который|когда|если|как|пока|где)/i.test(real[0]) || !CHANGES(first)) { if (other || first && CHANGES(first)) mine = false; return clause; }
      }
      let on = !hasI || !other, near = 0;
      const out = words.map(w => {
        if (!/[А-Яа-яЁё]/.test(w)) return w;
        if (/^я$/i.test(w)) { on = true; near = 0; return w; }
        if (OTHERS.test(w) && !/^(всё|все|это|что-то)$/i.test(w)) { on = false; return w; }
        if (!on) return w;
        const f = flip(w, woman);
        if (f !== w) return f;
        return w;
      });
      // "был маленьким" -> "была маленькой"
      const text = out.join('');
      mine = true;
      return text.replace(woman ? /(была|буду|чувствую себя|чувствовала себя|быть)( очень| такой| немного| совсем)? ([а-яё]+?)(ым|им)(?=$|[^а-яё])/gi : /(был|чувствовал себя)( очень| немного| совсем)? ([а-яё]+?)(ой|ей)(?=$|[^а-яё])/gi,
        (m, a, b, c, e) => woman ? a + (b || '') + ' ' + c + (e === 'ым' ? 'ой' : /(к|г|х|ш|ж)$/.test(c) && !/(вш|ущ|ющ|ащ|ящ|ш)$/.test(c) ? 'ой' : 'ей')
          : /^(мо|тво|сво|домо|сем|эт|сво)$/.test(c) ? m : a + (b || '') + ' ' + c + (e === 'ой' && !/(к|г|х)$/.test(c) ? 'ым' : 'им'));
    }).join('');
  }).replace(woman ? /(^|[^А-Яа-яЁё])(я )?женат на (?:тво(?:ей|ём)|ваш(?:ей|ем)) двоюродн(?:ой|ом) (?:сестре|брате)/gi : /(?!)/g, (m, a, b) => a + (b || '') + 'замужем за ' + (/ваш/i.test(m) ? 'вашим' : 'твоим') + ' двоюродным братом')
    .replace(woman ? /([Яя]) женат(?=[^а-яё]|$)(?! на)/g : /(?!)/g, '$1 замужем');
}

// Turns of phrase that are correct in a book and odd at home.
function homely(ru) {
  return ru.replace(/^[-–—]\s*/, '').replace(/([.?!])\s+[-–—]\s+/g, '$1 ')
    .replace(/, (?:не так ли|верно|правильно|не правда ли)\?/gi, ', да?').replace(/^Это нормально, если я /i, 'Ничего, если я ')
    .replace(/^Можно (?:ли )?я ([а-яё]+(?:ть|ти|чь|ться|тись))(?=[^а-яё])/i, 'Можно мне $1').replace(/^(?:Я могу|Могу (?:ли )?я) ([а-яё]+(?:ть|ти|чь|ться|тись)(?![а-яё])[^,.!]*\?)$/i, 'Можно мне $1')
    .replace(/встречи с (вами|тобой) снова/gi, 'новой встречи с $1').replace(/Мистер\.\s*/g, '').replace(/\s+([,.?!])/g, '$1').trim();
}

const sentencesOf = s => (s.match(/[^.?!]+[.?!]*\s*/g) || [s]).map(x => x.trim()).filter(Boolean);
const ASKS = /^(?:so,? |and |but |okay,? |ok,? )?(who|whose|what|where|when|why|how|which|can|could|may|do|does|did|is|are|am|was|were|will|would|shall|should|have|has|don't|didn't|isn't|aren't|can't)\b/i;
const ended = s => /[.?!]$/.test(s) ? s : s.replace(/[,;:\s-]+$/, '') + (ASKS.test(s) ? '?' : '.');

// Speech stopped in the middle of a thought? Then what follows belongs to it.
const HANGING_EN = /(?:^|\s)(and|but|so|because|or|if|when|that|which|who|to|the|a|an|of|for|with|in|on|at|from|my|your|his|her|our|their|is|are|was|were|am|i|we|you|he|she|they|it|very|really|can|could|would|will|want|need|like|than|as|about|not|don't|i'm|it's)[,.]?$|,$/i;
const HANGING_RU = /(?:^|\s)(и|а|но|или|что|чтобы|если|когда|потому|как|в|во|на|с|со|к|у|о|об|от|до|из|за|для|по|под|при|про|без|не|очень|мой|моя|моё|мои|твой|твоя|наш|наша|ваш|ваша|который|которая|которые|я|мы|он|она|они|это)[,.]?$|,$/i;
const hanging = (s, lang) => (lang === 'en' ? HANGING_EN : HANGING_RU).test(s.trim());

// translate(text) is the engine. Returns Russian that fits the speaker and the listener.
async function speakRussian(text, { translate, to = 'polite', woman = false }) {
  const out = [];
  for (const s of sentencesOf(plainEnglish(text, woman))) {
    const line = ended(s), whole = setPhrase(line, to, woman);
    if (whole) { out.push(/[.?!]$/.test(whole) ? whole : whole + (line.endsWith('!') ? '!' : '.')); continue; }
    // "I'm full, thank you, it was lovely": the set phrases in front, the engine for the rest.
    let rest = line, front = [];
    for (let m; (m = rest.match(/^([^,]+),\s+(.+)$/)) && setPhrase(m[1], to, woman);) { front.push(setPhrase(m[1], to, woman).replace(/[.?!]$/, '')); rest = m[2]; }
    const last = front.length && setPhrase(rest, to, woman);
    let ru = last ? last + '.' : '';
    if (!ru) {
      const you = /\b(you all|you two|all of you|both of you|everyone|everybody)\b/i.test(rest) ? 'polite' : to;
      if (toSomeone(rest)) for (const o of OPEN[you]) { const got = takeOff(homely(await translate(openWith(rest, o)) || '')); if (got && !wrongYou(got, you)) { ru = got; break; } }
      ru = orders(fitSpeaker(homely(ru || await translate(rest[0].toUpperCase() + rest.slice(1)) || ''), woman), you);
    }
    out.push(front.length ? [front[0], ...front.slice(1).map(lower), lower(ru)].join(', ') : ru);
  }
  return out.filter(Boolean).join(' ');
}
const lower = s => /^[А-ЯЁ][а-яё]*(?:ша|ня|ван|тон)(?![а-яё])/.test(s) ? s : s[0].toLowerCase() + s.slice(1);

if (typeof module === 'object') module.exports = { cleanSpeech, plainEnglish, fitSpeaker, homely, speakRussian, hanging, ended, takeOff, toSomeone };
