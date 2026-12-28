// The machinery behind the page: files kept on the phone, the three workers, the microphone, the voice.
const STORE = 'language-files-v1';
const PARTS = [
  { id: 'ears', name: 'Hearing Russian and English', test: p => /^(vendor\/sherpa\.wasm|models\/(vad|ru-live|ru-final|en)\/)/.test(p) },
  { id: 'mind', name: 'Translating both ways', test: p => /^(vendor\/bergamot|models\/mt\/)/.test(p) },
  { id: 'fluent', name: 'More natural Russian', plus: true, test: p => p.startsWith('models/mt-plus/') },
  { id: 'voice', name: 'Speaking Russian aloud', test: p => p.startsWith('models/voice/') },
  { id: 'sharp', name: 'Sharper Russian hearing', plus: true, optional: true, test: p => p.startsWith('models/sharp/') },
];

const Files = {
  list: null, memory: new Map(), kept: true,
  async index() {
    if (!this.list) this.list = await (await fetch('files.json')).json();
    return this.list;
  },
  async cache() { try { return await caches.open(STORE); } catch { this.kept = false; return null; } },
  async status() {
    const list = await this.index(), c = await this.cache(), have = new Set();
    if (c) for (const r of await c.keys()) have.add(new URL(r.url).pathname);
    const here = n => this.memory.has(n) || have.has(new URL(n, location.href).pathname);
    return PARTS.map(p => {
      const files = list.filter(f => p.test(f.path)), pieces = files.flatMap(f => f.parts);
      const missing = pieces.filter(([n]) => !here(n));
      return { ...p, size: pieces.reduce((s, x) => s + x[1], 0), missing, left: missing.reduce((s, x) => s + x[1], 0) };
    }).filter(p => p.size);
  },
  // Downloads piece by piece, so a dropped connection loses little and the next try carries on.
  async download(ids, onProgress) {
    const todo = (await this.status()).filter(p => ids.includes(p.id));
    const c = await this.cache();
    const total = todo.reduce((s, p) => s + p.size, 0);
    let done = total - todo.reduce((s, p) => s + p.left, 0);
    onProgress(done, total);
    const queue = todo.flatMap(p => p.missing);
    const run = async () => {
      for (let next; (next = queue.shift());) {
        const [name, size] = next;
        const res = await fetch(name);
        if (!res.ok) throw new Error('The server refused ' + name + ' (' + res.status + ')');
        const chunks = [];
        let got = 0;
        const reader = res.body.getReader();
        for (let r; !(r = await reader.read()).done;) { chunks.push(r.value); got += r.value.length; done += r.value.length; onProgress(done, total); }
        if (got !== size) { done -= got; throw new Error('A file arrived incomplete.'); }
        const blob = new Blob(chunks);
        if (c) await c.put(new URL(name, location.href).href, new Response(blob, { headers: { 'content-length': size } }));
        else this.memory.set(name, blob);
      }
    };
    await Promise.all([run(), run(), run()]);
  },
  async read(test) {
    const c = await this.cache(), out = {};
    for (const f of (await this.index()).filter(f => test(f.path))) {
      const buf = new Uint8Array(f.size);
      let at = 0;
      for (const [n] of f.parts) {
        const hit = this.memory.get(n) || c && await c.match(new URL(n, location.href).href);
        if (!hit) throw new Error('Missing ' + n);
        const b = new Uint8Array(await hit.arrayBuffer());
        buf.set(b, at); at += b.length;
      }
      out[f.path] = buf.buffer;
    }
    return out;
  },
  async forget(id) {
    const p = PARTS.find(p => p.id === id), c = await this.cache();
    for (const f of (await this.index()).filter(f => p.test(f.path))) for (const [n] of f.parts) { this.memory.delete(n); if (c) await c.delete(new URL(n, location.href).href); }
  },
};

const boot = (url, msg, transfer) => new Promise((ok, no) => {
  const w = new Worker(url);
  w.onerror = e => no(new Error(e.message || 'A part of the app could not start.'));
  w.onmessage = ({ data }) => data.ready ? ok(w) : data.fatal && (w.terminate(), no(new Error(data.fatal)));
  w.postMessage(msg, transfer);
});

const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;

const Engine = {
  opts: {}, speech: null, mind: null, state: 'off', starting: null, has: {}, n: 0,
  onHeard() {}, onTrouble() {},
  hear(m) { if (this.speech) this.speech.postMessage(m); },

  // Translation alone. Enough when the phone's own keyboard does the hearing, and a fraction of the memory.
  think(fluent) {
    this.thinking ||= (async () => {
      const mt = await Files.read(p => PARTS[1].test(p) && !(fluent && p.includes('model.enru')));
      if (fluent) mt['models/mt/model.enru.intgemm.alphas.bin'] = (await Files.read(p => p.startsWith('models/mt-plus/')))['models/mt-plus/model.enru.bin'];
      const pack = k => ({ model: mt[`models/mt/model.${k}.intgemm.alphas.bin`], vocab: mt[`models/mt/vocab.${k}.spm`] });
      this.mind = await boot('mt-worker.js', { init: { wasm: mt['vendor/bergamot-translator-worker.wasm'], 'ru-en': pack('ruen'), 'en-ru': pack('enru') } }, Object.values(mt));
      this.waiting = new Map();
      this.mind.onmessage = ({ data }) => { const w = this.waiting.get(data.id); this.waiting.delete(data.id); w && w(data.text || ''); };
    })();
    this.thinking.catch(() => { this.thinking = null; });
    return this.thinking;
  },
  // Loads one thing at a time, so the phone never has to hold two big files at once.
  // Resolves when Russian can be heard; the rest follows in `rest`.
  start(opts = {}) {
    const { sharp, light } = opts;
    if (this.starting) return this.starting;
    this.state = 'starting';
    this.starting = (async () => {
      await this.think(opts.fluent);
      const wasm = await WebAssembly.compile((await Files.read(p => p === 'vendor/sherpa.wasm'))['vendor/sherpa.wasm']);
      const files = await Files.read(p => /^models\/(vad|ru-live)\//.test(p));
      const big = sharp ? await Files.read(p => p.startsWith('models/sharp/')) : null;
      this.speech = await boot('speech-worker.js', { boot: true, files, wasm, sharp: big }, [...Object.values(files), ...Object.values(big || {})]);
      this.has.second = !!sharp;
      this.adding = {}; this.saying = new Map();
      this.speech.onerror = e => this.onTrouble(e.message || 'the speech engine stopped');
      this.speech.onmessage = ({ data: d }) => {
        if (d.added) { this.has[d.added] = d.ok; this.adding[d.added](d); }
        else if (d.id) { const w = this.saying.get(d.id); this.saying.delete(d.id); w && w(d); }
        else if (d.error) this.onTrouble(d.error);
        else this.onHeard(d);
      };
      this.state = 'ready';
    })();
    this.starting.catch(() => { this.state = 'off'; this.starting = null; this.has = {}; if (this.speech) this.speech.terminate(); this.speech = null; });
    this.rest = this.starting.then(async () => {
      await this.add('en', p => p.startsWith('models/en/'));
      if (!light && !sharp) await this.add('second', p => p.startsWith('models/ru-final/'));
    });
    this.rest.catch(() => {});
    return this.starting;
  },
  add(part, test) {
    return this.adding[part + '?'] ||= (async () => {
      const files = await Files.read(test);
      const d = await new Promise(ok => { this.adding[part] = ok; this.speech.postMessage({ add: part, files }, Object.values(files)); });
      if (!d.ok) throw new Error(d.why || part + ' did not load');
    })();
  },
  async say(text, speed) {
    await this.starting;
    await this.add('voice', p => p.startsWith('models/voice/'));
    const id = ++this.n;
    const a = await new Promise(ok => { this.saying.set(id, ok); this.speech.postMessage({ id, say: text, speed }); });
    if (!a.samples) throw new Error(a.error || 'no sound');
    return a;
  },
  translate(dir, text) {
    if (!this.mind) return Promise.resolve('');
    return new Promise(ok => { const id = ++this.n; this.waiting.set(id, ok); this.mind.postMessage({ id, dir, text }); });
  },
};

const Mic = {
  ctx: null, stream: null, lang: null, muted: false, onLevel() {},
  context() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state !== 'running') this.ctx.resume();
    return this.ctx;
  },
  async open() {
    const ctx = this.context();
    if (!this.stream) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch {}
      const ask = audio => navigator.mediaDevices.getUserMedia({ audio });
      this.stream = await ask({ echoCancellation: true, noiseSuppression: true, autoGainControl: true }).catch(e => e.name === 'OverconstrainedError' ? ask(true) : Promise.reject(e));
      if (!this.loaded) { await ctx.audioWorklet.addModule('mic-worklet.js'); this.loaded = true; }
      this.src = ctx.createMediaStreamSource(this.stream);
      this.node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0 });
      this.node.port.onmessage = ({ data }) => {
        let s = 0;
        for (let i = 0; i < data.length; i += 4) s += data[i] * data[i];
        this.onLevel(this.muted ? 0 : Math.min(1, Math.sqrt(s / 400) * 9));
        if (!this.muted && this.lang) Engine.hear({ audio: data });
      };
      this.src.connect(this.node);
      if (ctx.state !== 'running') await ctx.resume();      // iPhones pause sound while they ask for permission
      this.stream.getAudioTracks()[0].onended = () => { this.close(); this.onLost && this.onLost(); };
      try { this.lock = await navigator.wakeLock.request('screen'); } catch {}
    }
  },
  listenTo(lang) { this.lang = lang; Engine.hear({ listen: lang }); },
  close() {
    if (this.stream) this.stream.getTracks().forEach(t => { t.onended = null; t.stop(); });
    if (this.src) this.src.disconnect();
    this.stream = this.src = this.node = null; this.lang = null;
    this.onLevel(0);
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    if (this.lock) { this.lock.release().catch(() => {}); this.lock = null; }
  },
};

const Voice = {
  phone(lang) {
    const all = window.speechSynthesis ? speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith(lang)) : [];
    return all.find(v => v.localService) || null;
  },
  playing: null,
  // iPhones only let a page speak later if it has 'spoken' once inside a tap.
  prime() { if (this.primed || !window.speechSynthesis) return; this.primed = true; speechSynthesis.getVoices(); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); },
  stop() { if (this.playing) { const p = this.playing; this.playing = null; try { p.stop(); } catch {} } window.speechSynthesis && speechSynthesis.cancel(); },
  viaPhone(text, lang, rate) {
    return new Promise(ok => {
      const v = this.phone(lang);
      if (!v) return ok(false);
      const u = new SpeechSynthesisUtterance(text);
      u.voice = v; u.lang = v.lang; u.rate = rate || 1;
      const t = setTimeout(() => ok(true), 3000 + text.length * 130);
      u.onend = () => { clearTimeout(t); ok(true); };
      u.onerror = () => { clearTimeout(t); ok(false); };
      speechSynthesis.speak(u);
    });
  },
  // hush: stop listening while the phone talks, so it does not translate itself
  async russian(text, { slow, phone } = {}) {
    this.stop();
    const ctx = Mic.context();
    Mic.muted = true;
    if (Mic.stream) Engine.hear({ flush: true });
    try {
      if (phone && await this.viaPhone(text, 'ru', slow ? 0.65 : 0.95)) return true;
      if (!Engine.starting) await Engine.start(Engine.opts);
      const a = await Engine.say(text, slow ? 0.7 : 1);
      const buf = ctx.createBuffer(1, a.samples.length, a.rate);
      buf.copyToChannel(a.samples, 0);
      const src = ctx.createBufferSource();
      src.buffer = buf; src.connect(ctx.destination);
      this.playing = src;
      await new Promise(ok => { src.onended = ok; src.start(); setTimeout(ok, buf.duration * 1000 + 1500); });
      return true;
    } catch (e) {
      return this.viaPhone(text, 'ru', slow ? 0.65 : 0.95);
    } finally {
      setTimeout(() => { Mic.muted = false; }, 250);
    }
  },
  async english(text, hush) {
    if (hush) Mic.muted = true;
    try { return await this.viaPhone(text, 'en', 1.1); } finally { if (hush) setTimeout(() => { Mic.muted = false; }, 250); }
  },
};
