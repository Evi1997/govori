// All speech work, on the device, in one worker: hearing Russian, hearing English, and speaking Russian.
// One copy of sherpa-onnx does everything, because each copy reserves over 500 MB and iPhones close pages that grow too big.
//
// In:  {boot, files, wasm}  start with Russian hearing        Out: {ready}
//      {add: 'second'|'en'|'voice', files}  load one more part     {added, ok}
//      {listen: 'ru'|'en'|'both'}  {audio}  {flush}                {partial|final, lang}  final is '' when no words were found
//      {id, say, speed}                                            {id, samples, rate}
const RATE = 16000, WIN = 512;
let S, vad, second, sharp = false, tts;
const live = {};                       // lang -> recogniser
let seen = { ru: 0, en: 0 }, active = [], streams = {}, talking = false, last = '', pending = new Float32Array(0), preroll = [];

const post = (m, t) => postMessage(m, t || []);

function put(files) {
  for (const [path, buf] of Object.entries(files)) {
    const cut = path.lastIndexOf('/');
    S.FS_createPath('/', path.slice(0, cut), true, true);
    S.FS_createDataFile('/' + path.slice(0, cut), path.slice(cut + 1), new Uint8Array(buf), true, true, true);
  }
}
// Once a model is built the engine has its own copy, so the file can go.
const drop = files => { for (const p of Object.keys(files)) try { S.FS_unlink('/' + p); } catch {} };

async function boot(wasm) {
  importScripts('vendor/sherpa.js');
  S = {};
  await new Promise((ok, no) => {
    S.instantiateWasm = (info, accept) => { const i = new WebAssembly.Instance(wasm, info); accept(i, wasm); return i.exports; };
    S.onAbort = e => no(new Error('speech engine stopped: ' + e));
    S.onRuntimeInitialized = ok;
    S.print = S.printErr = () => {};
    try { Module(S); } catch (e) { no(e); }
  });
}

const online = (d, joiner, encoder, search) => SHERPA_ASR.createOnlineRecognizer(S, {
  ...search,
  modelConfig: {
    transducer: { encoder: d + encoder, decoder: d + 'decoder.onnx', joiner: d + joiner },
    tokens: d + 'tokens.txt', numThreads: 1, provider: 'cpu', debug: 0,
  },
});

function startRussian() {
  vad = SHERPA_VAD.createVad(S, {
    sileroVad: { model: '/models/vad/silero_vad.onnx', threshold: 0.45, minSilenceDuration: 0.65, minSpeechDuration: 0.2, windowSize: WIN, maxSpeechDuration: 12 },
    tenVad: { model: '', threshold: 0.5, minSilenceDuration: 0.5, minSpeechDuration: 0.25, windowSize: 256, maxSpeechDuration: 12 },
    sampleRate: RATE, numThreads: 1, provider: 'cpu', debug: 0, bufferSizeInSeconds: 40,
  });
  live.ru = online('/models/ru-live/', 'joiner.int8.onnx', 'encoder.int8.onnx', { decodingMethod: 'modified_beam_search', maxActivePaths: 8 });
}

const parts = {
  en() { live.en = online('/models/en/', 'joiner.onnx', 'encoder.onnx', { decodingMethod: 'modified_beam_search', maxActivePaths: 8 }); },
  // A careful second look at each finished Russian phrase.
  second(files) {
    sharp = 'models/sharp/model.int8.onnx' in files;
    const d = '/models/ru-final/';
    second = new SHERPA_ASR.OfflineRecognizer({
      modelConfig: sharp
        ? { nemoCtc: { model: '/models/sharp/model.int8.onnx' }, tokens: '/models/sharp/tokens.txt', numThreads: 1, provider: 'cpu', debug: 0 }
        : { transducer: { encoder: d + 'encoder.int8.onnx', decoder: d + 'decoder.int8.onnx', joiner: d + 'joiner.int8.onnx' }, tokens: d + 'tokens.txt', numThreads: 1, provider: 'cpu', debug: 0 },
      decodingMethod: 'greedy_search',
    }, S);
  },
  voice() {
    const d = '/models/voice/';
    tts = SHERPA_TTS.createOfflineTts(S, {
      offlineTtsModelConfig: {
        offlineTtsVitsModelConfig: { model: d + 'voice.onnx', tokens: d + 'tokens.txt', dataDir: d + 'espeak-ng-data', lexicon: '', noiseScale: 0.667, noiseScaleW: 0.8, lengthScale: 1 },
        numThreads: 1, debug: 0, provider: 'cpu',
      },
      maxNumSentences: 1,
    });
  },
};

// How sure a listener is: near 0 is sure, below -1 is a guess. The wrong language gives low marks,
// and that is how Russian is told from English.
function marks(r) {
  const p = r.ys_probs || [];
  return p.length ? p.reduce((a, b) => a + b, 0) / p.length + Math.min(p.length, 20) * 0.01 : -9;
}

// Words with ¦ wherever the speaker paused. text.js turns the pauses into punctuation.
function withPauses(r) {
  if (!r.tokens || !r.timestamps || r.tokens.length !== r.timestamps.length) return r.text.trim();
  let out = '';
  r.tokens.forEach((t, i) => {
    const starts = /^[ \u2581]/.test(t);
    if (starts && out && r.timestamps[i] - r.timestamps[i - 1] > 0.6) out += ' ¦';
    out += (starts && out ? ' ' : '') + t.replace(/[ \u2581]/g, '');
  });
  return out.trim();
}
const words = (lang, r) => lang === 'ru' ? withPauses(r) : r.text.trim();

function opinions() {
  const out = {};
  for (const l of Object.keys(streams)) {
    const r = live[l];
    while (r.isReady(streams[l])) r.decode(streams[l]);
    const res = r.getResult(streams[l]);
    out[l] = { lang: l, sure: marks(res), text: words(l, res) };
  }
  return out;
}
const surest = () => Object.values(opinions()).sort((a, b) => b.sure - a.sure)[0];

// 1 when two hearings of a phrase are the same, 0 when they share nothing.
function alike(a, b) {
  [a, b] = [a, b].map(s => s.toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z]/g, ''));
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])));
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}

function endPhrase(samples) {
  const tail = new Float32Array(RATE * 0.8);        // the live models need quiet before they let go of the last words
  for (const l of Object.keys(streams)) { streams[l].acceptWaveform(RATE, tail); streams[l].inputFinished(); }
  const heard = opinions(), ru = heard.ru, en = heard.en;
  const shown = seen;
  clearPhrase();
  if (!ru && !en) return;
  let careful = null;
  const look = () => {
    const st = second.createStream();
    st.acceptWaveform(RATE, samples);
    second.decode(st);
    const r = second.getResult(st);
    st.free();
    return sharp ? r.text.trim() : withPauses(r);
  };
  let lang = !en ? 'ru' : !ru ? 'en' : ru.sure + (shown.ru > shown.en ? 0.15 : 0) > en.sure - 0.2 ? 'ru' : 'en';      // Russian on screen all along gets the benefit of the doubt
  if (ru && en && sharp) {
    // The sharp model settles which language it was: it writes Russian fluently, and English as a few Latin scraps.
    careful = look();
    const cyr = (careful.match(/[а-яё]/gi) || []).length, lat = (careful.match(/[a-z]/gi) || []).length;
    const fluency = cyr / Math.max(0.4, samples.length / RATE - 0.3) * cyr / (cyr + lat || 1);
    lang = Math.max(-1.5, Math.min(1.5, ru.sure - en.sure)) + 0.3 * (fluency - 5.5) > 0 ? 'ru' : 'en';
  }
  let text = (lang === 'ru' ? ru : en).text;
  let unsure = (lang === 'ru' ? ru : en).sure < -0.9;
  if (lang === 'ru' && second && (text || careful)) {
    const again = (careful ?? look()) || text, same = alike(text, again);
    // The small second model may correct a line but not rewrite one that was heard clearly. The sharp one is nearly always right.
    if (sharp || !text || same >= 0.6 || ru.sure < -0.6) text = again;
    unsure = !sharp && same < 0.5;
  }
  post({ final: text, lang, unsure });
}

function clearPhrase() {
  for (const l of Object.keys(streams)) streams[l].free();
  streams = {}; seen = { ru: 0, en: 0 }; talking = false; last = ''; preroll = [];
}

function drain() {
  while (!vad.isEmpty()) { const seg = vad.front(); vad.pop(); endPhrase(seg.samples); }
}

function hear(chunk) {
  const all = new Float32Array(pending.length + chunk.length);
  all.set(pending); all.set(chunk, pending.length);
  let i = 0;
  for (; i + WIN <= all.length; i += WIN) {
    const w = all.slice(i, i + WIN);
    vad.acceptWaveform(w);
    if (vad.isDetected()) {
      if (!talking) {
        talking = true;
        for (const l of active) if (live[l]) { streams[l] = live[l].createStream(); for (const p of preroll) streams[l].acceptWaveform(RATE, p); }
      }
      for (const l of Object.keys(streams)) streams[l].acceptWaveform(RATE, w);
    } else {
      preroll.push(w);
      if (preroll.length > 12) preroll.shift();
    }
    drain();
  }
  pending = all.slice(i);
  if (talking) {
    const b = surest();
    if (b && b.text && b.text !== last) { last = b.text; seen[b.lang]++; post({ partial: b.text, lang: b.lang }); }
  }
}

function reset() { vad.reset(); vad.clear(); clearPhrase(); pending = new Float32Array(0); }

self.onmessage = async ({ data: m }) => {
  try {
    if (m.boot) { await boot(m.wasm);
      // The biggest model goes first: building it needs three times its size for a moment, and the others then move into that space.
      if (m.sharp) { put(m.sharp); parts.second(m.sharp); drop(m.sharp); m.sharp = null; }
      put(m.files); startRussian(); drop(m.files); post({ ready: true }); }
    else if (m.add) {
      let ok = true, why = '';
      try { put(m.files); parts[m.add](m.files); } catch (e) { ok = false; why = String(e && e.message || e); }
      if (m.add !== 'voice') drop(m.files);          // the voice keeps reading its dictionary
      post({ added: m.add, ok, why });
    }
    else if (m.listen) { reset(); active = m.listen === 'both' ? ['ru', 'en'] : [m.listen]; }
    else if (m.audio) hear(m.audio);
    else if (m.flush) { if (talking) { vad.flush(); drain(); } reset(); }
    else if (m.say) {
      const a = tts.generate({ text: m.say, sid: 0, speed: m.speed || 1 });
      const samples = new Float32Array(a.samples);
      post({ id: m.id, samples, rate: a.sampleRate }, [samples.buffer]);
    }
  } catch (e) {
    const text = String(e && e.message || e);
    post(m.boot ? { fatal: text } : { id: m.id, error: text });
  }
};
