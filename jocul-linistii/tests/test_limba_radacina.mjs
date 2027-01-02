// "/" sends each visitor to their language; returning visitors (service worker) keep "/".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const { default: worker } = await import('data:text/javascript,' + encodeURIComponent(read('_worker.js')));
const SITE = 'https://luminita.publimag.ro';
const env = { ASSETS: { fetch: async () => new Response('asset', { status: 200 }) } };
const ask = (url, header, method = 'GET') => worker.fetch(new Request(SITE + url, { method, headers: header == null ? {} : { 'Accept-Language': header } }), env);

test('"/" redirects by Accept-Language, English when nothing fits', async () => {
  const cases = [
    ['ro-RO,ro;q=0.9,en;q=0.8', 'ro'], ['en-US,en;q=0.9', 'en'], ['de-DE,de;q=0.9', 'de'], ['es-419', 'es'],
    ['pt-BR', 'pt'], ['zh-TW,zh;q=0.9', 'zh'], ['hi-IN', 'hi'], ['fr-CA', 'fr'], ['it-IT,it;q=0.9', 'it'], ['pl-PL', 'pl'], ['tr-TR', 'tr'], ['id-ID', 'id'], ['vi-VN', 'vi'], ['nl-NL', 'nl'],
    [null, 'en'], ['', 'en'], ['*', 'en'], ['ja-JP,ja;q=0.9', 'en'], ['ja,ro;q=0.5', 'ro'],
    ['en;q=0.2,fr;q=0.9', 'fr'], ['ro;q=0,de;q=0.5', 'de'], ['ro;q=abc,en', 'en'], ['rom,english', 'en'],
  ];
  for (const [header, lang] of cases) {
    const res = await ask('/', header);
    assert.equal(res.status, 302, String(header));
    assert.equal(res.headers.get('location'), `/${lang}/#auto`, String(header));
    assert.equal(res.headers.get('vary'), 'Accept-Language');
    assert.match(res.headers.get('cache-control'), /no-cache/);
  }
});

test('a language in the link wins and the query is kept', async () => {
  assert.equal((await ask('/?lang=de&utm_source=x', 'ro')).headers.get('location'), '/de/?lang=de&utm_source=x#auto');
  assert.equal((await ask('/?utm_source=x', 'ro')).headers.get('location'), '/ro/?utm_source=x#auto');
  assert.equal((await ask('/?lang=xx', 'fr')).headers.get('location'), '/fr/?lang=xx#auto');
  assert.equal((await ask('/', 'ro', 'HEAD')).headers.get('location'), '/ro/#auto');
});

// The real head script of the built /en/ page: which language it starts in.
function startLanguage(address, saved, browser = 'en-US') {
  const script = read('en/index.html').match(/<script>\s*(\(function\(\)\{\s*var ok=\['ro'[\s\S]*?)<\/script>/)[1];
  const window = {};
  const { pathname, search, hash } = new URL(SITE + address);
  vm.runInNewContext(script, {
    window, URLSearchParams, navigator: { languages: [browser] }, location: { pathname, search, hash },
    localStorage: { getItem: () => saved }, document: { documentElement: {}, getElementById: () => ({}) },
  });
  return { lang: window.__jlInitLang, keep: window.__jlLinkLang };
}

// the script leaves the address alone, so a reload of "…#auto" gives the same result
test('after the redirect the saved language wins; a link chosen by someone keeps its own', () => {
  assert.deepEqual(startLanguage('/en/#auto', 'de'), { lang: 'de', keep: '' });
  assert.deepEqual(startLanguage('/en/?utm_source=x#auto', 'ro'), { lang: 'ro', keep: '' });
  assert.deepEqual(startLanguage('/ro/#auto', null, 'ro-RO'), { lang: 'ro', keep: '' });
  assert.equal(startLanguage('/en/#auto', null, 'ja-JP').lang, 'en');
  assert.equal(startLanguage('/de/?lang=de#auto', 'fr').lang, 'de');
  assert.deepEqual(startLanguage('/en/', 'de'), { lang: 'en', keep: '' }); // a shared link stays as it is
  assert.deepEqual(startLanguage('/en/', null, 'de-DE'), { lang: 'en', keep: 'en' });
});

test('no loops: only "/" redirects, and "/?shell" is the page itself', async () => {
  for (const url of ['/?shell', '/ro/', '/en/', '/de/index.html', '/despre']) assert.equal((await ask(url, 'ro')).status, 200, url);
  assert.equal((await ask('/', 'ro', 'POST')).status, 200);
  assert.deepEqual(JSON.parse(read('_routes.json')), { version: 1, include: ['/'], exclude: [] });
  assert.ok(!read('_worker.js').includes('Set-Cookie'), 'the privacy page says: no cookies');
});

// The real sw.js, run against a host that behaves like production: a plain "/" is redirected.
function loadWorker() {
  const store = new Map(), handlers = {}, asked = [], reloaded = [];
  const abs = (k) => new URL(typeof k === 'string' ? k : k.url, SITE + '/sw.js').href;
  let online = true;
  const fakeFetch = async (input, opt) => {
    const url = abs(input);
    if (opt?.cache === 'reload') reloaded.push(new URL(url).pathname);
    asked.push(url);
    if (!online) throw new TypeError('offline');
    return new URL(url).pathname === '/' && !new URL(url).searchParams.has('shell')
      ? { ok: false, redirected: false, type: 'opaqueredirect' }
      : new Response('page ' + new URL(url).pathname, { status: 200 });
  };
  const cache = {
    put: async (k, v) => { store.set(abs(k), v); },
  };
  const caches = {
    open: async () => cache,
    keys: async () => [],
    match: async (k, opt) => { const u = new URL(abs(k)); if (opt?.ignoreSearch) u.search = ''; return store.get(u.href)?.clone(); },
  };
  vm.runInNewContext(read('sw.js'), {
    self: { addEventListener: (n, f) => { handlers[n] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches, fetch: fakeFetch, location: new URL(SITE + '/sw.js'), URL, Response,
  });
  const run = async (name, event) => { let p; handlers[name]({ ...event, waitUntil: (x) => { p = x; }, respondWith: (x) => { p = x; } }); return p; };
  const visit = (url) => run('fetch', { request: { method: 'GET', mode: 'navigate', url: SITE + url } });
  return { run, visit, store, asked, reloaded, offline: () => { online = false; } };
}

test('a returning visitor keeps "/" and gets the page, not a redirect', async () => {
  const sw = loadWorker();
  await sw.run('install', {});
  assert.ok(sw.reloaded.includes('/icons/icon-192.png'), 'icons are asked from the server, not from the browser cache');
  assert.equal(await sw.store.get(SITE + '/').clone().text(), 'page /');
  assert.equal(await sw.store.get(SITE + '/index.html').clone().text(), 'page /');
  for (const url of ['/', '/?lang=de', '/index.html']) {
    const res = await sw.visit(url);
    assert.equal(res.status, 200, url);
    assert.equal(sw.asked.at(-1), SITE + '/?shell', url);
  }
  assert.equal(await (await sw.visit('/ro/')).text(), 'page /ro/');
  sw.offline();
  assert.equal(await (await sw.visit('/?lang=de')).text(), 'page /');
});
