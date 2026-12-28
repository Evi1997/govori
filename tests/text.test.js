// node tests/text.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const m = { exports: {} };
new Function('module', ['data.js', 'text.js'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n'))(m);
const T = m.exports, names = T.nameTable(), mine = T.nameTable([{ ru: 'Света', en: 'Sveta', who: 'sister' }]);
let bad = 0;
const eq = (a, b) => { if (a !== b) { bad++; console.log('want', b, '\n got', a); } };
eq(T.punctuate('садись за стол ужин уже готов'), 'Садись за стол. Ужин уже готов.');
eq(T.punctuate('садись за стол ¦ ужин уже готов'), 'Садись за стол. Ужин уже готов.');
eq(T.punctuate('ты голодный хочешь ещё борща'), 'Ты голодный? Хочешь ещё борща?');
eq(T.punctuate('ты голодный ¦ хочешь ещё борща'), 'Ты голодный? Хочешь ещё борща?');
eq(T.punctuate('завтра мы поедем на дачу если погода будет хорошая'), 'Завтра мы поедем на дачу, если погода будет хорошая.');
eq(T.punctuate('саша опять опоздал он всегда так делает'), 'Саша опять опоздал. Он всегда так делает.');
eq(T.punctuate('я тебе говорила что надо было купить хлеб'), 'Я тебе говорила, что надо было купить хлеб.');
eq(T.punctuate('как тебе у нас нравится не скучаешь по дому'), 'Как тебе у нас нравится? Не скучаешь по дому?');
eq(T.punctuate('расскажи нам где ты работаешь и чем занимаешься'), 'Расскажи нам, где ты работаешь и чем занимаешься.');
eq(T.punctuate('когда вы поженитесь'), 'Когда вы поженитесь?');
eq(T.punctuate('во сколько выходим'), 'Во сколько выходим?');
eq(T.punctuate('как вкусно'), 'Как вкусно.');
eq(T.punctuate('кушай кушай не стесняйся'), 'Кушай, кушай не стесняйся.');
eq(T.punctuate('потому что я устал'), 'Потому что я устал.');
eq(T.punctuate('Саша опять опоздал. Он всегда'), 'Саша опять опоздал. Он всегда.');
eq(T.punctuate('Как тебе у нас нравится? Не скучаешь по дому'), 'Как тебе у нас нравится? Не скучаешь по дому?');
eq(T.punctuate(''), '');
eq(T.punctuate('я ¦ тебе говорила'), 'Я тебе говорила.');
eq(T.prepareRussian('Позвони Маше.', names), 'Позвони Masha.');
eq(T.prepareRussian('Света опять опоздала.', names), 'Света опять опоздала.');
eq(T.prepareRussian('Света опять опоздала.', mine), 'Sveta опять опоздала.');
eq(T.prepareRussian('Скажи свете, что ужин готов.', mine), 'Скажи Sveta, что ужин готов.');
eq(T.prepareRussian('Кушай, пока горячее.', names), 'Ешь, пока горячее.');
eq(T.knownRussian('Кушай, кушай!'), 'Eat, eat!');
eq(T.knownRussian('Пойдём.'), "Let's go.");
eq(T.knownEnglish("thank you, i'm full", true), 'Спасибо, я наелась.');
eq(T.knownEnglish("thank you, i'm full", false), 'Спасибо, я наелся.');
const me = [{ ru: 'Света', en: 'Sveta' }];
eq(T.swapNames('Where is Sveta?', me).text, 'Where is Masha?');
eq(T.swapNames('Kolya and Sveta are here', me).text, 'Misha and Masha are here');
const back = (en, ru) => T.restoreNames(ru, T.swapNames(en, me).used);
eq(back('Give it to Kolya', 'Дай это Мише.'), 'Дай это Коле.'); eq(back('with Sveta', 'с Машей'), 'с Светой'); eq(back('with Sasha', 'с Машей'), 'с Сашей'); eq(back('for Igor', 'для Ивана'), 'для Игоря'); eq(back('hello', 'Маша тут'), 'Маша тут');
eq(T.knownEnglish("I'm full.", true), 'Я наелась.'); eq(T.punctuate('хочешь ещё больша'), 'Хочешь ещё борща?');
eq(T.manner('Могу я вам помочь?'), 'polite'); eq(T.manner('Ты хочешь пойти?'), 'close'); eq(T.manner('Очень вкусно!'), '');
eq(T.toCyrillic('Olya'), 'Оля');
eq(T.suggest(['давайте выпьем за встречу']).topic, 'toasts');
eq(T.suggest([]).lines.length, T.ALWAYS.length);
assert(T.notesFor('Поедем на дачу с Сашей', names).length === 2);
for (const [, , l] of T.TOPICS) for (const x of l) if (!T.PHRASES.some(p => p[1] === x)) { bad++; console.log('no phrase:', x); }
for (const x of T.ALWAYS) if (!T.PHRASES.some(p => p[1] === x)) { bad++; console.log('no phrase:', x); }
for (const p of T.PHRASES) for (const s of [p[2], p[3]]) if ((s.match(/\{/g) || []).length !== (s.match(/\{[^|{}]*\|[^{}]*\}/g) || []).length) { bad++; console.log('bad form:', s); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
