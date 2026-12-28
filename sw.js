// Keeps the app itself on the phone, so it opens with no signal. The big language files are kept by engine.js.
const SHELL = 'shell-v5';
const FILES = ['./', 'index.html', 'style.css', 'data.js', 'text.js', 'polish.js', 'engine.js', 'app.js', 'mt-worker.js', 'speech-worker.js', 'mic-worklet.js', 'files.json', 'test-voice.bin',
  'vendor/sherpa.js', 'vendor/bergamot-translator-worker.js', 'fonts/onest-latin-wght-normal.woff2', 'fonts/onest-cyrillic-wght-normal.woff2', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(SHELL).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
