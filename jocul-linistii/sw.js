/* Service worker pentru Jocul liniștii: jocul merge și fără internet după prima deschidere.
   Pagina: rețea întâi (ca actualizările să ajungă), cache dacă nu e rețea.
   Restul (fonturi, iconițe, pagini legale): cache întâi.
   Versiunea e amprenta lui index.html, pusă de build.py, deci fiecare build nou golește cache-ul vechi. */
const VER = 'jl-3feb8278c8ab';
const SHELL = ['./', 'index.html', 'confidentialitate.html', 'termeni.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'fonts/fredoka-latin-600-normal.woff2', 'fonts/nunito-latin-400-normal.woff2', 'fonts/nunito-latin-700-normal.woff2',
  'fonts/nunito-latin-ext-400-normal.woff2', 'fonts/nunito-latin-ext-700-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('jl-') && k !== VER).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || u.pathname.includes('/media/')) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VER).then(c => c.put(r, copy)); }
      return res;
    }).catch(() => caches.match(r, {ignoreSearch: true}).then(m => m || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(r, {ignoreSearch: true}).then(m => m || fetch(r)));
});
