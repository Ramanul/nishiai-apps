/* Service worker pentru Luminița: aplicația merge și fără internet după prima deschidere.
   Pagina: rețea întâi, cache dacă nu e rețea. Fișierele de limbă (lang/*.json) le ține pagina însăși (memoria „glimmer-lang”),
   ca să rămână și după o versiune nouă. Restul (fonturi, iconițe, pagini legale): cache întâi.
   Versiunea e amprenta lui index.html + lang/*.json, pusă de build.py, deci fiecare build nou golește cache-ul vechi. */
const VER = 'jl-c02f1040355d-4';
// The host redirects a plain "/" to the visitor's language (_worker.js); "/?shell" is the home page itself. Asking for that
// keeps returning visitors and installed apps on "/", where the page applies the language saved on the phone.
const HOME = './?shell';
const SHELL = ['despre.html', 'about.html', 'confidentialitate.html', 'termeni.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'fonts/nunito-latin-400-normal.woff2', 'fonts/nunito-latin-700-normal.woff2',
  'fonts/nunito-latin-ext-400-normal.woff2', 'fonts/nunito-latin-ext-700-normal.woff2'];

self.addEventListener('install', e => {
  // "reload": the site lets browsers keep a file for hours, and a new version must not save the old icons again
  const save = (c, u) => fetch(u, {cache: 'reload'}).then(res => {
    if (!res.ok) throw new Error(u);
    return c.put(u, res);
  });
  e.waitUntil(caches.open(VER).then(c => Promise.all([...SHELL.map(u => save(c, u)), fetch(HOME).then(res => {
    if (!res.ok || res.redirected) throw new Error('home page');
    return Promise.all([c.put('./', res.clone()), c.put('index.html', res)]);
  })])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('jl-') && k !== VER).map(k => caches.delete(k))))
    .then(() => caches.open(VER).then(c => c.keys().then(rs =>
      Promise.all(rs.filter(q => new URL(q.url).search).map(q => c.delete(q)))
    )))
    .then(() => self.clients.claim()));
});

// No network and a page that is not saved. The home page cannot stand in for /es/ at that address (its files would be looked for
// under /es/), so the visitor is sent to the home page itself, in the language of the link.
const offlinePage = u => {
  const home = new URL('./', location.href), lang = (u.pathname.match(/\/([a-z]{2})\/(?:index\.html)?$/) || [])[1];
  if (u.pathname === home.pathname || u.pathname === home.pathname + 'index.html') return caches.match('index.html');
  return Response.redirect(home.href + (lang ? '?lang=' + lang : ''), 302);
};

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || u.pathname.includes('/media/') || u.pathname.includes('/lang/')) return;
  if (r.mode === 'navigate') {
    const home = new URL('./', location.href);
    const atHome = u.pathname === home.pathname || u.pathname === home.pathname + 'index.html';
    // the copy drops the "?shell" address from the response, so the tab keeps the one the visitor asked for
    const net = atHome ? fetch(new URL(HOME, location.href).href).then(res => new Response(res.body, res)) : fetch(r);
    e.respondWith(net.then(res => {
      if (res.ok && !res.redirected) {
        const copy = res.clone();
        const clean = new URL(r.url);
        clean.search = '';
        clean.hash = '';
        e.waitUntil(caches.open(VER).then(c => c.put(clean.href, copy)).catch(() => {}));
      }
      return res;
    }).catch(() => caches.match(r, {ignoreSearch: true}).then(m => m || offlinePage(u))));
    return;
  }
  e.respondWith(caches.match(r, {ignoreSearch: true}).then(m => m || fetch(r)));
});
