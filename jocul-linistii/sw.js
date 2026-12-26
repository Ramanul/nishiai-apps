/* Service worker pentru Jocul liniștii: jocul merge și fără internet după prima deschidere.
   Pagina și fișierele de limbă (lang/*.json): rețea întâi, cache dacă nu e rețea (nu intră în SHELL atomic).
   Restul (fonturi, iconițe, pagini legale): cache întâi.
   Versiunea e amprenta lui index.html + lang/*.json, pusă de build.py, deci fiecare build nou golește cache-ul vechi. */
const VER = 'jl-2eceb45362d5-2';
const SHELL = ['./', 'index.html', 'confidentialitate.html', 'termeni.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'fonts/nunito-latin-400-normal.woff2', 'fonts/nunito-latin-700-normal.woff2',
  'fonts/nunito-latin-ext-400-normal.woff2', 'fonts/nunito-latin-ext-700-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('jl-') && k !== VER).map(k => caches.delete(k))))
    .then(() => caches.open(VER).then(c => c.keys().then(rs =>
      Promise.all(rs.filter(q => new URL(q.url).search).map(q => c.delete(q)))
    )))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || u.pathname.includes('/media/')) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => {
      if (res.ok && !res.redirected) {
        const copy = res.clone();
        const clean = new URL(r.url);
        clean.search = '';
        clean.hash = '';
        e.waitUntil(caches.open(VER).then(c => c.put(clean.href, copy)).catch(() => {}));
      }
      return res;
    }).catch(() => caches.match(r, {ignoreSearch: true}).then(m => m || caches.match('index.html'))));
    return;
  }
  if (u.pathname.includes('/lang/')) {
    e.respondWith(fetch(r).then(res => {
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(VER).then(c => c.put(r, copy)).catch(() => {}));
      }
      return res;
    }).catch(() => caches.match(r, {ignoreSearch: true})));
    return;
  }
  e.respondWith(caches.match(r, {ignoreSearch: true}).then(m => m || fetch(r)));
});
