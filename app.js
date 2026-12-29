{
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('zs-' + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem('zs-' + k, JSON.stringify(v)); } catch {} };

const set = Object.assign({ gender: 'm', aloud: true, ear: false, phone: IPHONE, size: 1, sharp: false, to: 'polite' }, load('settings', {}));
let feed = load('feed', []), people = load('people', []), kept = load('kept', []);
let names = nameTable(people), ready = false, view = 'live';
const woman = () => set.gender === 'f';
const keepSettings = () => save('settings', set);
const status = t => { $('status').textContent = t; };
const mb = n => Math.round(n / 1e6) + ' MB';

// ---------- both directions of translation ----------
async function toEnglish(raw) {
  const ru = punctuate(raw);
  if (knownRussian(ru)) return { ru, en: knownRussian(ru) };
  const bits = ru.match(/[^.?!]+[.?!]*\s*/g) || [ru];
  if (!bits.some(knownRussian)) return { ru, en: await Engine.translate('ru-en', prepareRussian(ru, names)) };
  const en = await Promise.all(bits.map(b => knownRussian(b) || Engine.translate('ru-en', prepareRussian(b.trim(), names))));
  return { ru, en: en.join(' ') };
}
// Names are swapped for ones the engine can decline, and what it says is fitted to the speaker and the listener.
async function natural(en) {
  const n = swapNames(en, people);
  return restoreNames(await speakRussian(n.text, { translate: t => Engine.translate('en-ru', t), to: set.to, woman: woman() }), n.used);
}
async function toRussian(said) {
  const en = ended(cleanSpeech(said));
  const known = knownEnglish(en, woman()), way = known && manner(known);
  if (known && !(way === 'polite' && set.to !== 'polite') && !(way === 'close' && set.to === 'polite')) return { en, ru: known, sure: true };
  const ru = await natural(en);
  // Translated back, so you can see what they will really understand.
  const back = ru && await Engine.translate('ru-en', prepareRussian(ru, names));
  return { en, ru, back };
}

// ---------- the running conversation ----------
const SAMPLE = [
  { who: 'me', en: 'Excuse me, where is the metro station?', ru: 'Извините, где станция метро?' },
  { who: 'them', ru: 'Прямо и направо. Пять минут пешком.', en: 'Straight ahead and to the right. Five minutes on foot.' },
  { who: 'me', en: 'Thank you very much!', ru: 'Большое спасибо!' },
];
const ART = `<svg viewBox="0 0 320 210" role="img" aria-label="Two speech bubbles, one saying Hello and one saying Привет"><path d="M30 26h152a22 22 0 0 1 22 22v44a22 22 0 0 1-22 22H86l-34 30v-30H30A22 22 0 0 1 8 92V48a22 22 0 0 1 22-22z" fill="#5a0a2b" transform="translate(6 8)"/><path d="M30 26h152a22 22 0 0 1 22 22v44a22 22 0 0 1-22 22H86l-34 30v-30H30A22 22 0 0 1 8 92V48a22 22 0 0 1 22-22z" fill="#fff"/><path d="M138 86h148a22 22 0 0 1 22 22v44a22 22 0 0 1-22 22h-20v28l-32-28h-96a22 22 0 0 1-22-22v-44a22 22 0 0 1 22-22z" fill="#5a0a2b" transform="translate(6 7)"/><path d="M138 86h148a22 22 0 0 1 22 22v44a22 22 0 0 1-22 22h-20v28l-32-28h-96a22 22 0 0 1-22-22v-44a22 22 0 0 1 22-22z" fill="#2f8038"/><g font-family="Onest,system-ui,sans-serif" font-weight="800" font-size="34" text-anchor="middle"><text x="84" y="80" fill="#7a0f3c">Hello</text><text x="212" y="142" fill="#fff">Привет</text></g></svg>`;

function act(text, fn, pressed) {
  const b = el('button', '', text);
  if (pressed != null) b.setAttribute('aria-pressed', pressed);
  b.onclick = () => fn(b);
  return b;
}
const speak = (ru, slow) => Voice.russian(ru, { slow, phone: set.phone }).then(ok => { if (!ok) status('No Russian voice yet. Finish the download in Settings, or show the screen instead.'); return ok; });
function showBig(ru, en) { $('showRu').textContent = ru; $('showEn').textContent = en; $('show').showModal(); }

function card(item, live) {
  const c = el('div', 'line-card' + (item.who === 'me' ? ' mine' : '') + (live ? ' live' : ''));
  const ru = el('p', 'ru', item.ru), en = el('p', 'en', item.en);
  ru.lang = 'ru';
  c.append(...(item.who === 'me' ? [ru, en] : [en, ru]));
  if (live) return c;
  const m = item.who === 'me' ? manner(item.ru) : '';
  if (item.back) en.append(el('br'), 'They hear: ' + item.back);
  if (m) en.append(el('br'), m === 'polite' ? 'Polite form: right for elders and new faces.' : 'Close form: for friends and children. Elders may find it familiar.');
  if (item.unsure) c.append(el('p', 'unsure', item.who === 'me' ? 'I may have misheard you. Check the English, or use the talk box.' : 'I may have misheard this. Ask them to say it again, or use the talk box.'));
  const acts = el('div', 'acts');
  acts.append(act('Hear it', () => speak(item.ru)), act('Slowly', () => speak(item.ru, true)));
  if (item.who === 'me') acts.append(act('Show', () => showBig(item.ru, item.en)), act('Fix', () => { go('say'); $('typeIn').value = item.en; $('typeIn').focus(); }));
  if (!item.sample) acts.append(act('Keep', b => {
    const i = kept.findIndex(k => k.t === item.t);
    if (i < 0) kept.unshift(item); else kept.splice(i, 1);
    save('kept', kept); b.setAttribute('aria-pressed', i < 0); drawKept();
  }, kept.some(k => k.t === item.t)));
  c.append(acts);
  if (item.who !== 'me') for (const [label, text] of notesFor(item.ru, names)) {
    const n = el('p', 'note'); n.append(el('b', '', label), text); c.append(n);
  }
  return c;
}

let liveCard = null;
const feedBox = $('feed');
const nearEnd = () => feedBox.scrollHeight - feedBox.scrollTop - feedBox.clientHeight < 160;
const toEnd = () => { feedBox.scrollTop = feedBox.scrollHeight; };
function age() { const cs = [...feedBox.querySelectorAll('.line-card')]; cs.forEach((c, i) => c.classList.toggle('old', i < cs.length - 3)); }

function drawFeed() {
  feedBox.replaceChildren(); liveCard = null;
  if (!feed.length) {
    if (!ready) feedBox.append(welcome());
    feedBox.append(el('p', 'sample', ready ? 'An example. Your own conversation replaces it.' : 'An example of what a conversation looks like'));
    SAMPLE.forEach(s => feedBox.append(card({ ...s, sample: true })));
    if (!ready) { feedBox.scrollTop = 0; return; }
  }
  feed.slice(-120).forEach(i => feedBox.append(card(i)));
  if (ready) asks();
  age(); toEnd();
}
function addLine(item) {
  item.t = Date.now() + Math.random();
  const stick = nearEnd();
  if (!feed.length) feedBox.replaceChildren();
  feed.push(item); feed = feed.slice(-300); save('feed', feed);
  if (liveCard) { liveCard.remove(); liveCard = null; }
  feedBox.append(card(item));
  age(); if (stick) toEnd();
  drawNow();
}
function showLive(who, ru, en) {
  const stick = nearEnd();
  if (!feed.length && !liveCard) feedBox.replaceChildren();
  const c = card({ who, ru, en }, true);
  if (liveCard) liveCard.replaceWith(c); else feedBox.append(c);
  liveCard = c;
  if (stick) toEnd();
}
function dropLive() { if (liveCard) { liveCard.remove(); liveCard = null; } }

// ---------- what you could say right now ----------
function drawNow() {
  const s = suggest(feed.slice(-6).filter(i => i.who === 'them').map(i => i.ru));
  $('nowTitle').textContent = s.topic ? 'You could say, about ' + s.topic : 'You could say';
  $('nowList').replaceChildren(...s.lines.map(p => {
    const b = el('button', '', p[1]);
    b.onclick = () => { const ru = pick(p[2], woman()); addLine({ who: 'me', en: p[1], ru }); speak(ru); };
    return b;
  }));
  $('nowList').scrollLeft = 0;
}

// ---------- two short questions, asked once ----------
function asks() {
  document.querySelectorAll('.ask').forEach(x => x.remove());
  const box = (title, text, ...buttons) => { const b = el('div', 'ask'), row = el('div', 'row2'); row.append(...buttons); b.append(el('strong', '', title), el('p', '', text), row); feedBox.append(b); };
  if (IPHONE && !load('talk-tip', false)) box('New: your iPhone does the listening', 'Tap the box below, then the microphone on the keyboard, and talk. For Russian speakers, add the Russian keyboard once: iPhone Settings, General, Keyboard, Keyboards, Add New Keyboard, Russian. Then switch with the globe key before they talk.',
    act('Got it', () => { save('talk-tip', true); asks(); }));
  const want = IPHONE ? ['fluent'] : PLUS, left = needed(want);
  if (left && !getting && !load('later', false)) box('Better Russian is ready', (IPHONE ? 'More natural translations.' : 'More natural translations, and much better hearing when Russians talk.') + ' It is one download of ' + mb(left) + ', best on Wi-Fi. Until then the app works as before.',
    act('Download it', () => { go('live'); get(want); openSettings(); }), act('Not now', () => { save('later', true); asks(); }));
  if (!load('asked', false)) { const pick = g => act(g === 'f' ? 'A woman' : 'A man', () => { set.gender = g; keepSettings(); save('asked', true); $(g === 'f' ? 'gF' : 'gM').checked = true; drawPhrases(); asks(); });
    box('Who is speaking English?', 'Russian changes with the speaker: "I was tired" is "я устала" from a woman and "я устал" from a man.', pick('f'), pick('m')); }
}
document.addEventListener('mousedown', e => { if (e.target.closest('#live .to')) e.preventDefault(); });      // choosing who you talk to keeps the keyboard open
function drawTo() {
  document.querySelectorAll('.to').forEach(box => box.replaceChildren(el('span', '', 'You\'re talking to'), ...[['polite', 'Anyone, politely'], ['her', 'Her, close'], ['him', 'Him, close']].map(([k, t]) => act(t, () => { set.to = k; keepSettings(); drawTo(); }, set.to === k))));
}

// ---------- listening ----------
// mode: null | 'live' (everyone talks) | 'turn' (you talk, then back to everyone) | 'them' | 'me' (face to face)
let trouble = '', mode = null, turnBack = null, busy = false, waitingPartial = null, chain = Promise.resolve(), epoch = 0;

let waking = false;
const awake = () => { waking = false; save('waking', false); };
// Someone closing or leaving the app is not a crash. Only a phone that kills the page leaves the mark behind.
document.addEventListener('visibilitychange', () => { if (waking) save('waking', !document.hidden); });
addEventListener('pagehide', () => { if (waking) save('waking', false); save('heavy', false); });
const enginePlan = () => ({ sharp: set.sharp && have('sharp'), light: set.light, fluent: have('fluent') });
// The translator only. The hearing models are loaded when somebody taps a listening button.
async function ensureMind() {
  if (!ready) { openSettings(); return false; }
  Engine.opts = enginePlan();
  if (!Engine.mind) status('Waking up');
  try { await Engine.think(Engine.opts.fluent); return true; }
  catch (e) { trouble = e.message; status('It could not start: ' + e.message); return false; }
}
async function ensureEngine() {
  if (!ready) { openSettings(); return false; }
  if (Engine.state !== 'ready') {
    status('Waking up. This takes a few seconds.');
    waking = true; save('waking', true);                 // still set at the next start? Then the phone closed us, and we go lighter.
    try { await Engine.start(Engine.opts = enginePlan()); }
    catch (e) { awake(); status('It could not start: ' + e.message); trouble = e.message; return false; }
    Engine.rest.then(() => { awake(); paintMode(); }, e => {
      awake(); trouble = e.message;
      if (set.sharp) { set.sharp = false; keepSettings(); status('This phone can\'t run the sharper hearing, so it is off.'); }
    });
  }
  return true;
}

async function setMode(next) {
  if (busy) return;
  busy = true;
  try {
    Voice.prime(); Mic.context();        // must happen inside the tap, or iPhones stay silent
    Voice.stop(); release();
    const was = mode;
    if (!next) {
      if (was) Engine.hear({ flush: true });
      Mic.close(); mode = null; epoch++; dropLive();
    } else {
      if (!ready) { openSettings(); return; }
      await Mic.open();
      if (!await ensureEngine()) { Mic.close(); mode = null; return; }
      if (next === 'turn' || next === 'me') { status('Getting your English ready'); await Engine.adding['en?']; }
      Mic.listenTo(next === 'live' ? (Engine.has.en ? 'both' : 'ru') : next === 'them' || next === 'theirs' ? 'ru' : 'en');
      mode = next; save('heavy', !!next && !!set.sharp); epoch++; waitingPartial = null; lastSound = Date.now(); dropLive();
      if (next === 'live' && !Engine.has.en) Engine.adding['en?'].then(() => { if (mode === 'live') { Mic.listenTo('both'); paintMode(); } }, () => {});
    }
  } catch (e) {
    Mic.close(); mode = null;
    status(e.name === 'NotAllowedError' ? NO_MIC : e.name === 'NotFoundError' ? 'No microphone found.' : 'The microphone did not start: ' + e.message);
    faceNote(e.name === 'NotAllowedError' ? 'Please allow the microphone for this page in the browser\'s settings.' : 'The microphone did not start.');
    return;
  } finally { busy = false; paintMode(!mode && !ready); }
}
const faceNote = t => { if (view === 'face') $('faceEn').textContent = t; };
function paintMode(keepStatus) {
  $('listen').textContent = mode === 'live' ? 'Stop listening' : 'Start listening';
  $('listen').setAttribute('aria-pressed', mode === 'live');
  $('theirs').setAttribute('aria-pressed', mode === 'theirs');
  $('theirs').textContent = mode === 'theirs' ? 'Stop' : 'Just listen';
  const was = document.body.classList.contains('hush');
  document.body.classList.toggle('hush', mode === 'theirs');      // subtitles only, on a dark screen
  if (was !== (mode === 'theirs')) toEnd();
  $('mine').textContent = mode === 'turn' ? 'Speak now' : 'Only me';
  $('mine').setAttribute('aria-pressed', mode === 'turn');
  $('faceThem').textContent = mode === 'them' ? 'Говорите… (стоп)' : 'Говорить по-русски';
  $('faceThem').setAttribute('aria-pressed', mode === 'them');
  $('faceMe').textContent = mode === 'me' ? 'Listening… (stop)' : 'Speak English';
  $('faceMe').setAttribute('aria-pressed', mode === 'me');
  if (mode === 'live') status(Engine.has.en ? 'Listening. Speak Russian or English.' : 'Listening to Russian. English joins in a few seconds.');
  else if (mode === 'theirs') status(set.ear ? 'Reading the English to you. Keep your headphones on.' : 'Listening to Russian. Silent, subtitles only.');
  else if (mode === 'turn') status('Listening to you, in English');
  else if (!mode && ready && !keepStatus && Engine.mind) status('Ready. Works with no internet.');
}
const NO_MIC = 'The microphone is blocked for this page. If you were just asked and said yes, tap again. Inside the Claude app it never works: open the page in Chrome or Safari.';
let lastSound = 0;
setInterval(() => { if (mode && !Mic.muted && Date.now() - lastSound > 6000) status('No sound is reaching the app. Check that no other app is using the microphone.'); }, 2000);
Mic.onLevel = v => {
  if (v > 0.004) { if (mode && Date.now() - lastSound > 6000) paintMode(); lastSound = Date.now(); }
  $('meter').firstElementChild.style.transform = 'scaleX(' + v.toFixed(2) + ')'; };
Mic.onLost = () => { mode = null; paintMode(); status('The microphone was taken by a call or another app. Tap to start again.'); };

// Only the newest unfinished phrase is worth translating, so older ones are skipped while the engine is busy.
let partialRunning = false;
async function runPartial() {
  if (partialRunning) return;
  partialRunning = true;
  while (waitingPartial) {
    const p = waitingPartial; waitingPartial = null;
    if (held && held.lang === p.lang) p.text = held.text + ' ' + p.text;
    const r = p.lang === 'ru' ? await toEnglish(p.text) : { en: p.text, ru: await natural(cleanSpeech(p.text)) };
    if (p.epoch !== epoch || !mode) continue;
    if (mode === 'them' || mode === 'me') { $('faceRu').textContent = r.ru; $('faceEn').textContent = r.en; }
    else showLive(p.lang === 'ru' ? 'them' : 'me', r.ru, r.en);
  }
  partialRunning = false;
}

const onTrouble = why => { trouble = why; status('Something went wrong while listening: ' + why); };
Engine.onTrouble = onTrouble;
Engine.onHeard = d => {
  if (d.partial) { if (mode) { if (held) wait(4000); waitingPartial = { text: d.partial, lang: d.lang, epoch }; runPartial(); } return; }
  if (d.final == null) return;
  if (!d.final) { release(); dropLive(); status('I heard something, but no words. Try a little closer or louder.'); return; }
  paintMode();
  epoch++; waitingPartial = null;
  // A pause in the middle of a thought ("I went to the... station"): wait a moment and translate it whole.
  if (held && held.lang !== d.lang) release();
  const text = held ? held.text.replace(/[.,]+$/, '') + ' ' + d.final[0].toLowerCase().replace(/^i$/, 'I') + d.final.slice(1) : d.final;
  const joined = held ? held.n + 1 : 0;
  clearTimeout(holding); held = null;
  if (mode && joined < 3 && hanging(text, d.lang)) { held = { text, lang: d.lang, at: mode, n: joined }; wait(2200); return; }
  translateLine({ final: text, lang: d.lang, unsure: d.unsure }, mode);
};
let held = null, holding = 0;
const wait = ms => { clearTimeout(holding); holding = setTimeout(release, ms); };
function release() { clearTimeout(holding); if (held) { const h = held; held = null; translateLine({ final: h.text, lang: h.lang }, h.at); } }
function translateLine(d, at) { chain = chain.then(() => finished(d, at)).catch(e => status('Something went wrong with that line: ' + e.message)); }

async function finished({ final, lang, unsure }, at) {
  const mine = lang === 'en';
  const r = mine ? await toRussian(final) : await toEnglish(final);
  if (!r.ru || !r.en) { dropLive(); return; }
  addLine({ who: mine ? 'me' : 'them', ...r, unsure });
  if (at === 'them' || at === 'me') { $('faceRu').textContent = r.ru; $('faceEn').textContent = mine && r.back ? r.en + ' (They hear: ' + r.back + ')' : r.en; }
  if (mine) {
    // Go back to listening first, so nothing is missed. The microphone is hushed while the phone speaks.
    if (at === 'turn' && mode === 'turn') { if (turnBack) await setMode(turnBack); else await setMode(null); }
    // In the talk box the next line must not wait for this one to be spoken, nor be spoken over.
    if (at === 'talk') { if (set.aloud && document.activeElement !== talk) speak(r.ru); }
    else if (set.aloud) await speak(r.ru);
  } else if (at === 'them') await Voice.english(r.en, true);
  else if (set.ear) Voice.english(r.en, false);
}

$('listen').onclick = () => setMode(mode === 'live' ? null : 'live');
$('theirs').onclick = () => setMode(mode === 'theirs' ? null : 'theirs');
$('mine').onclick = () => {
  if (mode === 'turn') { Engine.hear({ flush: true }); return; }   // tap again: I've finished
  turnBack = mode === 'live' || mode === 'theirs' ? mode : null;
  setMode('turn');
};
$('faceThem').onclick = () => setMode(mode === 'them' ? null : 'them');
$('faceMe').onclick = () => setMode(mode === 'me' ? null : 'me');
document.addEventListener('visibilitychange', () => { if (document.hidden && mode) setMode(null); });

// ---------- the talk box: the phone's keyboard does the hearing ----------
// Web apps on an iPhone home screen may not use Apple's speech recognition, but the keyboard's microphone types into any box.
const talk = $('talk'), wordsOf = s => s.trim().split(/\s+/).filter(Boolean);
let used = 0, talkTimer = 0;                    // words already translated; the keyboard may still correct the ones before
const fresh = () => { const w = wordsOf(talk.value); used = Math.min(used, w.length); return w.slice(used).join(' '); };
const langOf = s => (s.match(/[а-яё]/gi) || []).length > (s.match(/[a-z]/gi) || []).length ? 'ru' : 'en';
// Dictated Russian often comes with no commas or full stops at all; bare words let punctuate() put them in.
const unmarked = s => langOf(s) === 'ru' && !/[.,?!]/.test(s) && wordsOf(s).length > 5 ? s.toLowerCase() : s;
// Subtitles while they are still talking, so a long conversation can be followed without waiting for a pause.
let previewing = false, previewed = '';
async function preview() {
  if (previewing) return;
  previewing = true;
  for (let text; (text = fresh()) && text !== previewed && Engine.mind;) {
    previewed = text;
    const was = epoch, ru = langOf(text) === 'ru', r = ru ? await toEnglish(unmarked(text)) : { en: text, ru: await natural(cleanSpeech(text)) };
    if (was === epoch && fresh()) showLive(ru ? 'them' : 'me', r.ru, r.en);
  }
  previewing = false;
}
function talked(most) {
  clearTimeout(talkTimer);
  let text = fresh();
  const all = wordsOf(text);
  if (most > 0 && all.length > most) text = all.slice(0, most).join(' ');
  if (!/[a-zа-яё]/i.test(text)) return;
  const lang = langOf(text);
  used += wordsOf(text).length; epoch++; waitingPartial = null;
  // The phone is about to speak Russian, so stop the dictation first or it would type that too.
  if (lang === 'en' && set.aloud && !(most > 0)) { talk.value = ''; used = 0; talk.blur(); }
  chain = chain.then(async () => { if (await ensureMind()) await finished({ final: unmarked(text), lang }, 'talk'); }).catch(e => status('Something went wrong with that line: ' + e.message));
}
talk.oninput = () => {
  clearTimeout(talkTimer);
  const text = fresh();
  if (!text) return;
  // People talking among themselves may never pause. Settle the older part: up to the last full stop, or all but the newest words.
  const w = wordsOf(text);
  if (langOf(text) === 'ru' && w.length > 22) {
    let cut = 0;
    w.slice(0, -4).forEach((x, i) => { if (/[.?!]$/.test(x)) cut = i + 1; });
    // No full stops? Then break where a new thought starts: "... а он", "... но", "... потому".
    if (!cut) w.slice(0, -4).forEach((x, i) => { if (i > 7 && /^(а|но|потому|поэтому|потом|ну|короче|и)$/i.test(x)) cut = i; });
    talked(cut || w.length - 6);
  }
  preview();
  talkTimer = setTimeout(() => talked(), hanging(text, langOf(text)) ? 4000 : 1700);
};
talk.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); talked(); } };
talk.onfocus = () => {
  Voice.prime(); Voice.stop();
  if (mode) setMode(null);
  try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch {}
  document.body.classList.add('typing'); fit(); ensureMind().then(ok => ok && status('Tap the microphone on the keyboard and talk. Pause, and it translates.'));
};
talk.onblur = () => { talked(); talk.value = ''; used = 0; document.body.classList.remove('typing'); fit(); if (ready) paintMode(); };
// Keep the page in the part of the screen that the keyboard leaves free.
function fit() {
  const v = window.visualViewport, on = v && document.body.classList.contains('typing');
  document.body.style.cssText = on ? `position:fixed;left:0;right:0;top:${v.offsetTop}px;height:${v.height}px` : '';
  if (view === 'live') toEnd();
}
if (window.visualViewport) for (const e of ['resize', 'scroll']) visualViewport.addEventListener(e, () => { if (document.body.classList.contains('typing')) fit(); });

// ---------- say it ----------
function phraseRow(p) {
  const ru = pick(p[2], woman()), b = el('button', 'phrase'), r = el('span', 'p-ru', ru);
  r.lang = 'ru';
  b.append(el('strong', '', p[1]), r, el('span', 'p-how', pick(p[3], woman())));
  b.onclick = () => result({ en: p[1], ru, how: pick(p[3], woman()) }, true);
  return b;
}
function drawPhrases() {
  const q = bare($('typeIn').value), box = $('phrases');
  box.replaceChildren();
  const hits = q ? PHRASES.filter(p => bare(p[1]).includes(q) || bare(p[0]).includes(q)) : PHRASES;
  for (const cat of [...new Set(hits.map(p => p[0]))]) {
    const list = el('div', 'list');
    list.append(...hits.filter(p => p[0] === cat).map(phraseRow));
    box.append(el('h2', '', cat), list);
  }
}
function result(r, aloud) {
  const box = el('div', 'result'), ru = el('p', 'ru', r.ru), acts = el('div', 'acts'), m = manner(r.ru);
  ru.lang = 'ru';
  box.append(ru);
  if (r.how) box.append(el('p', '', r.how));
  box.append(el('p', '', r.en));
  if (r.back) box.append(el('p', '', 'They hear: ' + r.back));
  if (m) box.append(el('p', '', m === 'polite' ? 'Polite form.' : 'Close form, for friends and children.'));
  acts.append(act('Hear it', () => speak(r.ru)), act('Slowly', () => speak(r.ru, true)), act('Show', () => showBig(r.ru, r.en)));
  box.append(acts);
  $('typedOut').replaceChildren(box);
  $('say').scrollTop = 0;
  if (aloud) { Mic.context(); speak(r.ru); }
}
$('typeIn').oninput = drawPhrases;
$('typed').onsubmit = async e => {
  e.preventDefault();
  const text = $('typeIn').value.trim();
  if (!text) return;
  Mic.context();
  if (!knownEnglish(text, woman()) && !await ensureMind()) return;
  const r = await toRussian(text);
  if (r.ru) { addLine({ who: 'me', ...r }); result(r, set.aloud); }
};

// ---------- names ----------
$('addPerson').onsubmit = e => {
  e.preventDefault();
  const n = $('pName').value.trim(), who = $('pWho').value.trim();
  if (!n) return;
  const isRu = /[а-яё]/i.test(n), known = NAMES.find(x => x[0] === n.toLowerCase());
  people.push(isRu ? { ru: cap(n), en: known ? known[1] : toLatin(n), who } : { ru: toCyrillic(n), en: cap(n), who });
  save('people', people); e.target.reset(); $('pName').focus(); refreshPeople();
};
function refreshPeople() {
  names = nameTable(people);
  $('people').replaceChildren(...people.map((p, i) => {
    const row = el('div', 'item'), t = el('p', '', p.en + ' ');
    t.append(el('span', '', p.ru + (p.who ? ', ' + p.who : '')));
    row.append(t, act('Remove', () => { people.splice(i, 1); save('people', people); refreshPeople(); }));
    row.lastChild.className = 'line';
    return row;
  }));
}
function drawKept() {
  $('kept').replaceChildren(...kept.map((k, i) => {
    const row = el('div', 'item'), t = el('p', '', k.en), r = el('span', '', k.ru + ' · ' + new Date(k.t).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }));
    t.append(el('br'), r);
    const b = act('Remove', () => { kept.splice(i, 1); save('kept', kept); drawKept(); });
    b.className = 'line';
    row.append(t, b);
    return row;
  }));
}

// ---------- getting it onto the phone ----------
const MUST = ['ears', 'mind', 'voice', 'fluent'], PLUS = ['fluent', 'sharp'], framed = window.top !== window;
let parts = [], getting = null, note = '';
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const apple = IPHONE;
let installPrompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; drawSetup(); });

async function check() {
  try { parts = await Files.status(); } catch (e) { note = 'Could not read the file list. Open this once with internet.'; parts = []; }
  const must = parts.filter(p => !p.plus);
  ready = must.length > 0 && must.every(p => !p.left);
  $('now').hidden = $('dock').hidden = !ready;
  drawSetup();
}
const have = id => parts.some(p => p.id === id && !p.left);
const needed = (ids = MUST) => parts.filter(p => ids.includes(p.id) && p.left).reduce((s, p) => s + p.left, 0);

// ---------- test this phone: each step on its own line, so a screenshot shows what is wrong ----------
async function testPhone() {
  const box = $('test'), took = t => ((performance.now() - t) / 1000).toFixed(1) + ' s';
  box.replaceChildren();
  const step = async (name, fn) => {
    const row = el('p', '', name + ': '), out = el('b', '', 'checking');
    row.append(out); box.append(row);
    const t = performance.now();
    try { const x = await Promise.race([fn(), new Promise((_, no) => setTimeout(() => no(new Error('no answer after 60 seconds')), 60000))]); out.textContent = 'OK, ' + (x || took(t)); return true; }
    catch (e) { out.textContent = 'FAILED, ' + (e.name && e.name !== 'Error' ? e.name + ', ' : '') + e.message; return false; }
  };
  const ios = navigator.userAgent.match(/(?:OS |Version\/)([\d_.]+)/);
  box.append(el('p', '', (IPHONE ? 'iPhone or iPad' : 'Not an iPhone') + (ios ? ', version ' + ios[1].replace(/_/g, '.') : '') + ', ' + (installed() ? 'opened from the home screen' : 'opened in a browser') + (set.light ? ', low memory mode' : '') + (trouble ? ', last problem: ' + trouble : '')));
  if (mode) await setMode(null);
  Mic.context(); Voice.prime();
  if (!await step('Files kept on this phone', async () => { await check(); if (!Files.kept) throw new Error('this window can\'t keep files'); if (!ready) throw new Error(mb(needed()) + ' still to download'); return navigator.storage && navigator.storage.persisted && await navigator.storage.persisted() ? 'protected from cleaning' : 'all there'; })) return;
  if (!await step('Waking up', async () => { if (!await ensureEngine()) throw new Error(trouble || 'could not start'); })) return;
  await step('Hearing English and Russian', async () => { await Engine.rest; });
  await step('Understanding a recorded voice', async () => {
    const pcm = new Int16Array(await (await fetch('test-voice.bin')).arrayBuffer()), x = new Float32Array(pcm.length + 20000);
    for (let i = 0; i < pcm.length; i++) x[i + 4000] = pcm[i] / 32768;
    const was = Engine.onHeard;
    try {
      const heard = await new Promise((ok, no) => {
        Engine.onHeard = d => d.final != null && ok(d.final);
        Engine.onTrouble = why => no(new Error(why));
        Engine.hear({ listen: 'both' });
        for (let i = 0; i < x.length; i += 1600) Engine.hear({ audio: x.slice(i, i + 1600) });
      });
      const r = await toEnglish(heard);
      return '"' + r.en + '"';
    } finally { Engine.onHeard = was; Engine.onTrouble = onTrouble; }
  });
  await step('Microphone (say something now)', async () => {
    let top = 0;
    const was = Mic.onLevel;
    Mic.onLevel = v => { top = Math.max(top, v); was(v); };
    try { await Mic.open(); for (let i = 0; i < 40 && top < 0.05; i++) await new Promise(r => setTimeout(r, 100)); } finally { Mic.onLevel = was; Mic.close(); }
    if (top < 0.01) throw new Error('it is on, but silent');
    return 'I can hear you';
  });
  await step('Speaking Russian', async () => { if (!await Voice.russian('Всё готово. Приятной поездки!', { phone: set.phone })) throw new Error('no Russian voice'); return 'did you hear it?'; });
}

function bar() {
  const b = el('div'), t = el('p', '', mb(getting.done) + ' of ' + mb(getting.total)), g = el('progress');
  g.max = getting.total; g.value = getting.done;
  b.style.width = '100%'; b.className = 'dl'; b.append(t, g);
  return b;
}
function paintBars() { document.querySelectorAll('.dl').forEach(b => { b.firstChild.textContent = mb(getting.done) + ' of ' + mb(getting.total); b.lastChild.max = getting.total; b.lastChild.value = getting.done; }); }
let askedMic = false;
async function get(ids) {
  if (getting) return;
  if (!askedMic) {                       // ask before the long download, not after it
    askedMic = true;
    try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach(t => t.stop()); }
    catch (e) { note = e.name === 'NotFoundError' ? 'No microphone found on this device. Tap again to download anyway.' : NO_MIC; drawSetup(); if (!feed.length) drawFeed(); return; }
  }
  getting = { done: 0, total: 1 }; note = '';
  drawSetup(); if (!feed.length) drawFeed();
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    await Files.download(ids, (done, total) => { getting.done = done; getting.total = total; paintBars(); });
    if (ids.includes('sharp')) { set.sharp = true; set.light = false; keepSettings(); }
    if (Engine.mind) { location.reload(); return; }      // start again with the better models
  } catch (e) { note = e.name === 'QuotaExceededError' ? 'The phone is out of space. Free up some room and try again.' : 'The download stopped. Try again and it carries on from here. (' + e.message + ')'; }
  getting = null;
  await check(); drawFeed();
  if (ready && Engine.state === 'off') (IPHONE ? ensureMind() : ensureEngine()).then(ok => ok && paintMode());
}
function welcome() {
  const w = el('div'); w.id = 'welcome'; w.innerHTML = ART;
  w.append(el('h2', '', 'You talk. It translates, live.'), el('p', '', 'Just talk. Russian comes out in English, and English comes out in Russian. Once downloaded, it needs no internet.'));
  if (note) w.append(el('p', '', note));
  if (getting) w.append(bar());
  else if (framed) w.append(el('p', '', 'This copy inside claude.ai is only a preview. It cannot keep the download. Use the app at its own address.'), act('Try it here anyway, ' + mb(needed()), () => get(MUST)));
  else if (apple && !installed()) {
    // The home screen app has its own storage: anything downloaded in Safari would have to be downloaded again.
    const ol = el('ol');
    ol.append(el('li', '', 'Open this page in Safari.'), el('li', '', 'Tap the Share button, then Add to Home Screen.'), el('li', '', 'Open Govori from the home screen. Download there, once.'));
    w.append(el('strong', '', 'First, put it on your home screen'), ol);
  }
  else if (parts.length) w.append(act('Download, ' + mb(needed()), () => get(MUST)));
  return w;
}
function drawSetup() {
  const s = $('setup');
  s.replaceChildren();
  s.append(el('strong', '', ready ? 'Ready, even with no internet' : 'Not downloaded yet'));
  for (const p of parts) {
    const row = el('div', 'item'), t = el('p', '', p.name);
    t.append(el('br'), el('span', '', p.left ? mb(p.left) + ' to download' + (p.optional ? '. Understands Russians much better, above all in a noisy room. Needs a recent phone. If yours can\'t run it, the app turns it off by itself.' : '') : 'On this phone'));
    row.append(t);
    if ((p.optional || p.plus && p.left && ready) && !getting) {
      const b = p.left ? act('Get', () => get([p.id])) : act(set.sharp ? 'Turn off' : 'Turn on', () => { set.sharp = !set.sharp; keepSettings(); note = 'This changes the next time you open the app.'; drawSetup(); });
      b.className = 'line'; row.append(b);
    }
    s.append(row);
  }
  if (getting) s.append(bar());
  else if (parts.length && !ready && !(apple && !installed() && !framed)) { const b = act('Download ' + mb(needed()), () => get(MUST)); b.className = 'go'; s.append(b); }
  if (note) s.append(el('p', '', note));
  if (!Files.kept) s.append(el('p', '', 'This browser window does not let the app store files, so this copy is for trying out only. It has to download again each time.'));
  const ol = el('ol');
  if (!installed()) ol.append(el('li', '', apple ? 'In Safari tap Share, then Add to Home Screen, and open it from there. Do this before downloading.' : 'Add it to your home screen from the browser menu.'));
  ol.append(el('li', '', 'Before you fly, switch on airplane mode, close the app, open it again and tap Test this phone.'));
  s.append(ol);
  if (installPrompt) { const b = act('Install on this phone', async () => { installPrompt.prompt(); installPrompt = null; drawSetup(); }); b.className = 'go'; s.append(b); }
}

// ---------- moving around ----------
function go(v) {
  if (v === view) return;
  if (mode) setMode(null);
  view = v;
  document.querySelectorAll('.view').forEach(s => { s.hidden = s.id !== v; });
  document.querySelectorAll('#tabs button').forEach(b => b.dataset.go === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if (v === 'live') toEnd();
}
document.querySelectorAll('#tabs button').forEach(b => { b.onclick = () => go(b.dataset.go); });
function openSettings() { drawSetup(); if (!$('settings').open) $('settings').showModal(); }
$('gear').onclick = openSettings;
$('testBtn').onclick = async e => { const b = e.currentTarget; b.disabled = true; try { await testPhone(); } finally { b.disabled = false; } };
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
$(set.gender === 'f' ? 'gF' : 'gM').checked = true;
for (const id of ['gM', 'gF']) $(id).onchange = e => { set.gender = e.target.value; keepSettings(); drawPhrases(); };
for (const [id, k] of [['oAloud', 'aloud'], ['oEar', 'ear'], ['oPhone', 'phone']]) { $(id).checked = set[k]; $(id).onchange = e => { set[k] = e.target.checked; keepSettings(); }; }
$('oSize').value = set.size;
$('oSize').oninput = e => { set.size = +e.target.value; document.documentElement.style.setProperty('--size', set.size); keepSettings(); };
document.documentElement.style.setProperty('--size', set.size);
document.documentElement.classList.toggle('iphone', IPHONE);
let sure = 0;
$('wipe').onclick = e => {
  if (Date.now() - sure > 4000) { sure = Date.now(); e.target.textContent = 'Tap again to clear it for good'; setTimeout(() => { e.target.textContent = 'Clear the conversation'; }, 4000); return; }
  sure = 0; feed = []; save('feed', feed); drawFeed(); drawNow(); e.target.textContent = 'Cleared';
};

// The same mark while listening with the big hearing model, in case the phone gives up later on.
const crashed = load('waking', false) || load('heavy', false);
save('heavy', false);
if (crashed) { save('waking', false); note = (load('settings', {}).sharp ? 'The sharper Russian hearing was too heavy for this phone, so it is off.' : 'The phone closed the app, so it now uses less memory.') + ' Tap Start listening.'; if (set.sharp) set.sharp = false; else set.light = true; keepSettings(); setTimeout(() => status(note), 1500); }
if (navigator.serviceWorker && !framed) try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
drawTo(); drawPhrases(); refreshPeople(); drawKept(); drawNow();
check().then(() => { drawFeed(); paintMode(true); if (ready && (IPHONE || !crashed)) (IPHONE ? ensureMind() : ensureEngine()).then(ok => ok && !crashed && paintMode()); });
}
