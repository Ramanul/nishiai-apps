import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXTRA = ['es', 'pt', 'zh', 'hi', 'fr', 'de', 'it', 'pl', 'tr', 'id', 'vi', 'nl'];
const ALL = ['ro', 'en', ...EXTRA];
const HTML_LANG = { pt: 'pt-BR', zh: 'zh-Hans' };
const FORBIDDEN = /stripe|ko-fi|kofi|patreon|paypal|link\.com/i;

let pass = 0;
let fail = 0;
function check(name, fn) {
  try {
    fn();
    console.log('OK  ', name);
    pass++;
  } catch (err) {
    console.error('FAIL', name, '—', err.message);
    fail++;
  }
}

const cons = [
  ...JSON.parse(fs.readFileSync(path.join(ROOT, 'src/constellations.json'), 'utf8')),
  ...JSON.parse(fs.readFileSync(path.join(ROOT, 'src/animals.json'), 'utf8')),
];
const ids = cons.map((c) => c.id);
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const wf = fs.readFileSync(path.join(ROOT, '..', '.github/workflows/jocul-linistii-pages.yml'), 'utf8');

check('all 6 runtime lang/*.json files exist with 32 names and 32 stories', () => {
  assert.equal(ids.length, 32);
  for (const code of EXTRA) {
    const p = path.join(ROOT, 'lang', `${code}.json`);
    assert.ok(fs.existsSync(p), `missing lang/${code}.json`);
    const raw = fs.readFileSync(p, 'utf8');
    assert.ok(!FORBIDDEN.test(raw), `forbidden payment word in lang/${code}.json`);
    const data = JSON.parse(raw);
    for (const id of ids) {
      assert.ok(typeof data.names[id] === 'string' && data.names[id].trim(), `missing name ${code}.${id}`);
      assert.ok(typeof data.stories[id]?.t === 'string' && data.stories[id].t.trim(), `missing story.t ${code}.${id}`);
      assert.ok(typeof data.stories[id]?.f === 'string' && data.stories[id].f.trim(), `missing story.f ${code}.${id}`);
    }
  }
});

check('built index.html includes all 8 languages, lang selector, zh-Hans/pt-BR/hi mapping, and zero payment words', () => {
  assert.ok(!FORBIDDEN.test(html), 'forbidden payment word in built index.html');
  assert.ok(html.includes('id="langSel"'));
  assert.ok(html.includes('zh-Hans') && html.includes('pt-BR'));
  for (const code of ALL) {
    assert.ok(html.includes(`option value="${code}"`), `missing option ${code}`);
  }
  assert.ok(!html.includes('nu se vede din România'), 'stale Romania-only Cru text in index.html');
  assert.ok(!html.includes('cannot be seen from Europe'), 'stale Europe-only Cru text in index.html');
  assert.ok(!html.includes('3 povești gratuite'), 'stale 3-story text in index.html');
});

check('src/lang/*.json packs have full UI key parity across all 6 extra languages', () => {
  let canon = null;
  for (const code of EXTRA) {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/lang', `${code}.json`), 'utf8'));
    const keys = Object.keys(raw.ui).sort();
    if (!canon) canon = keys;
    assert.deepEqual(keys, canon, `UI keys mismatch in ${code}`);
    assert.ok(raw.meta.beta === true && raw.ui.langNote.trim().length > 10, `missing beta langNote in ${code}`);
  }
});

check('sw.js leaves /lang/ to the page (Cache API) and keeps SHELL without lang files', () => {
  const shellMatch = sw.match(/const SHELL = \[([\s\S]*?)\];/);
  assert.ok(shellMatch, 'missing SHELL');
  assert.ok(!shellMatch[1].includes('lang/'), 'lang files must NOT be in atomic SHELL');
  assert.match(sw, /u\.pathname\.includes\('\/lang\/'\)\) return;/);
  assert.ok(html.includes("const LANG_CACHE = 'glimmer-lang'"), 'page must keep the packs itself');
  assert.ok(sw.includes("k.startsWith('jl-') && k !== VER"), 'a new version must not delete the saved packs');
});

check('GitHub Pages workflow copies lang/*.json into _site/lang/', () => {
  assert.ok(wf.includes('_site/lang') && wf.includes('jocul-linistii/lang/*.json'));
});

check('public metadata presents Luminița as a web app, not a game, in every language', () => {
  const landing = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/landing.json'), 'utf8'));
  const gameWords = /\b(game|joc|jocul|juego|jogo|jeu|spiel)\b|游戏|खेल/i;
  for (const [code, data] of Object.entries(landing)) {
    assert.ok(!gameWords.test(`${data.title} ${data.desc}`), `game wording in ${code}`);
  }
  for (const code of ALL) {
    const page = fs.readFileSync(path.join(ROOT, code, 'index.html'), 'utf8');
    const get = (re) => (page.match(re) || [])[1] || '';
    const ld = JSON.parse(get(/<script type="application\/ld\+json">(.+?)<\/script>/));
    assert.equal(ld['@type'], 'WebApplication', `type ${code}`);
    assert.equal(ld.applicationCategory, 'LifestyleApplication', `category ${code}`);
    assert.equal(ld.license, 'https://opensource.org/licenses/MIT', `license ${code}`);
    assert.ok(!Object.hasOwn(ld, 'gamePlatform'), `gamePlatform ${code}`);
  }
});

check('every language has a share page in its own language that opens the app, published by the workflow', () => {
  const titles = new Set();
  for (const code of ALL) {
    const page = fs.readFileSync(path.join(ROOT, code, 'index.html'), 'utf8');
    const get = (re) => (page.match(re) || [])[1] || '';
    assert.equal(get(/<html lang="([^"]+)"/), HTML_LANG[code] || code);
    const title = get(/property="og:title" content="([^"]+)"/);
    assert.ok(title.length > 10 && title === get(/<title>([^<]+)</), `title ${code}`);
    titles.add(title);
    assert.ok(get(/property="og:description" content="([^"]+)"/).length > 20, `description ${code}`);
    assert.equal(get(/property="og:url" content="([^"]+)"/), `https://luminita.publimag.ro/${code}/`);
    // the app itself is at this address: a redirect would hide the language from search engines
    assert.ok(!page.includes('location.replace(') && page.includes('id="sky"') && page.includes("const SHARE_URL"), `the app itself ${code}`);
    assert.ok(page.indexOf('<base href="../">') > 0 && page.indexOf('<base href="../">') < page.indexOf('id="mf"'), `base ${code}`);
    // a phone may read the name and the manifest before the script runs
    const file = code === 'ro' ? 'manifest.webmanifest' : `manifest.${code}.webmanifest`;
    assert.equal(get(/id="mf" href="([^"]+)"/), file);
    assert.equal(get(/name="apple-mobile-web-app-title" content="([^"]+)"/), JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8')).short_name);
    assert.equal(get(/rel="canonical" href="([^"]+)"/), `https://luminita.publimag.ro/${code}/`);
    assert.equal((page.match(/rel="canonical"/g) || []).length, 1, `one canonical ${code}`);
    for (const other of ALL) assert.ok(page.includes(`hreflang="${other}" href="https://luminita.publimag.ro/${other}/"`), `hreflang ${code} -> ${other}`);
    assert.ok(page.includes('hreflang="x-default" href="https://luminita.publimag.ro/"'), `x-default ${code}`);
    const ld = JSON.parse(get(/<script type="application\/ld\+json">(.+?)<\/script>/));
    assert.ok(ld.url === `https://luminita.publimag.ro/${code}/` && ld.inLanguage === (HTML_LANG[code] || code) && ld.isAccessibleForFree === true, `structured data ${code}`);
    assert.ok(!/<!--(SEO|NOSCRIPT)-->/.test(page), `placeholder left in ${code}`);
    assert.ok(!FORBIDDEN.test(page), `forbidden payment word in ${code}/index.html`);
  }
  assert.equal(titles.size, ALL.length, 'two languages share a title');
  const loop = (wf.match(/for l in ([a-z ]+); do/) || [])[1] || '';
  assert.deepEqual(loop.split(' ').sort(), [...ALL].sort(), 'workflow must publish every share page');
});

check('search engines get a sitemap with every language, and the workflow publishes it', () => {
  const map = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const locs = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  // 32 stories and one index per language
  const storyUrls = locs.filter((u) => /\.ro\/(povesti|stories)\//.test(u));
  assert.equal(storyUrls.length, 66);
  for (const u of storyUrls) { const p = u.slice('https://luminita.publimag.ro/'.length); assert.ok(fs.existsSync(path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p + '.html')), p); }
  assert.deepEqual(locs, ['https://luminita.publimag.ro/', ...ALL.map((c) => `https://luminita.publimag.ro/${c}/`), 'https://luminita.publimag.ro/despre', 'https://luminita.publimag.ro/about', 'https://luminita.publimag.ro/clip', 'https://luminita.publimag.ro/watch', 'https://luminita.publimag.ro/parinti', 'https://luminita.publimag.ro/en/parents', ...storyUrls]);
  assert.equal((map.match(/hreflang=/g) || []).length, (ALL.length + 1) * (ALL.length + 1) + 6 * 3);
  assert.match(fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8'), /^Sitemap: https:\/\/luminita\.publimag\.ro\/sitemap\.xml$/m);
  const key = fs.readdirSync(ROOT).filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  assert.equal(key.length, 1, 'one IndexNow key file');
  assert.equal(fs.readFileSync(path.join(ROOT, key[0]), 'utf8'), key[0].slice(0, 32));
  for (const f of ['robots.txt', 'sitemap.xml', 'despre.html', 'about.html', 'clip.html', 'watch.html', 'parinti.html', 'en/parents.html', 'favicon.ico', 'og.png', 'og-ro.png', 'og-en.png', 'og-ro-v2.png', 'og-en-v2.png', key[0]]) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), `missing ${f}`);
    assert.ok(wf.includes(`jocul-linistii/${f}`), `workflow copies ${f}`);
  }
});

check('the installed app has its name in each language, on the same app identity', () => {
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  for (const code of ALL.filter((c) => c !== 'ro')) {
    const man = JSON.parse(fs.readFileSync(path.join(ROOT, `manifest.${code}.webmanifest`), 'utf8'));
    assert.equal(man.lang, HTML_LANG[code] || code);
    assert.ok(man.name !== base.name && man.short_name && man.short_name.length <= 15, `name ${code}`);
    for (const k of ['id', 'start_url', 'scope', 'display']) assert.equal(man[k], base[k], `${k} ${code}`);
    assert.deepEqual(man.icons, base.icons);
  }
  assert.ok(wf.includes('jocul-linistii/manifest*.webmanifest'));
});

check('numele de pe iPhone e același cu numele scurt din manifest', () => {
  const short = new Function(`return ${/const SHORT = (\{[^}]+\})/.exec(html)[1]}`)();
  for (const code of ALL) assert.equal(short[code], JSON.parse(fs.readFileSync(path.join(ROOT, code === 'ro' ? 'manifest.webmanifest' : `manifest.${code}.webmanifest`), 'utf8')).short_name, code);
});
check('o adresă greșită primește 404.html, iar pagina ajunge în fișierele publice', () => {
  assert.match(fs.readFileSync(path.join(ROOT, '404.html'), 'utf8'), /noindex/);
  assert.ok(fs.readFileSync(path.join(ROOT, '../.github/workflows/jocul-linistii-pages.yml'), 'utf8').includes('jocul-linistii/404.html'));
});
check('privacy explains Cloudflare Web Analytics aggregate visit totals in RO, EN and beta languages', () => {
  const p = fs.readFileSync(path.join(ROOT, 'confidentialitate.html'), 'utf8');
  assert.ok(p.includes('câte deschideri au fost, pe zile și pe ore') && p.includes('how many times the app was opened, by day and by hour'));
  assert.ok(p.includes('fără cookie-uri, fără cont, fără reclame; folosim doar statistici anonime agregate de vizitare, fără date personale'));
  assert.ok(p.includes('no cookies, no account, no ads; we use only anonymous aggregate visit statistics, with no personal data'));
  assert.ok(p.includes('Cloudflare Web Analytics'));
  assert.ok(p.includes('id="beta-privacy"'));
  for (const code of EXTRA) {
    assert.ok(p.includes(`lang="${HTML_LANG[code] || code}"`), `missing beta privacy summary ${code}`);
  }
  assert.ok(!/nu are statistici de utilizare|no usage analytics|nu are cod de urmărire|no tracking code/.test(p));
});
// Cloudflare injects the beacon on luminita.publimag.ro by itself; a hand-written tag makes every visit get refused.
check('no public page carries a hand-written Web Analytics tag', () => {
  const pages = ['index.html', 'despre.html', 'about.html', 'clip.html', 'watch.html', 'parinti.html', 'en/parents.html', 'confidentialitate.html', 'termeni.html', ...ALL.map((c) => `${c}/index.html`), ...['povesti', 'stories'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => f.endsWith('.html')).map((f) => `${d}/${f}`))];
  for (const rel of pages) {
    assert.ok(!fs.readFileSync(path.join(ROOT, rel), 'utf8').includes('data-cf-beacon'), `hand-written beacon tag in ${rel}`);
  }
});
check('/parinti and /en/parents: how to install and the feedback form inside the app, linked as translations, with no cookies', () => {
  const site = 'https://luminita.publimag.ro/';
  const pages = [
    { file: 'parinti.html', lang: 'ro', url: 'parinti', other: 'en/parents', about: 'despre.html', says: ['Instalează aplicația', 'Adaugă pe ecranul principal'] },
    { file: 'en/parents.html', lang: 'en', url: 'en/parents', other: 'parinti', about: 'about.html', says: ['<base href="../">', 'Install app', 'Add to Home Screen', 'With a finger'] },
  ];
  for (const { file, lang, url, other, about, says } of pages) {
    const p = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const part of [`<html lang="${lang}">`, `href="${lang}/#parere"`, `<link rel="canonical" href="${site}${url}">`, `<a href="${other}">`, ...says])
      assert.ok(p.includes(part), `${file}: ${part}`);
    for (const [tag, to] of [['ro', 'parinti'], ['en', 'en/parents'], ['x-default', 'en/parents']])
      assert.ok(p.includes(`<link rel="alternate" hreflang="${tag}" href="${site}${to}">`), `${file}: hreflang ${tag}`);
    assert.ok(!/document\.cookie|<form/i.test(p), `${file}: no cookie and no second form`);
    if (lang === 'en') assert.ok(!/offline|og-en/i.test(p), `${file}: no offline claim, in text or in the picture`);
    assert.match(fs.readFileSync(path.join(ROOT, `${lang}/index.html`), 'utf8'), /location\.hash==='#parere'/);
    assert.ok(fs.readFileSync(path.join(ROOT, about), 'utf8').includes(`href="${url}"`), `${about} links to ${url}`);
    // every link of the page leads to a published file, and every anchor to an id on it
    const base = new URL(says[0].startsWith('<base') ? '../' : './', site + url);
    for (const [, href] of p.matchAll(/<a [^>]*href="([^"]+)"/g)) {
      const to = new URL(href, href.startsWith('#') && !p.includes('<base') ? site + url : base);
      if (to.protocol !== 'https:') continue;
      const rel = to.pathname.slice(1), target = [rel, `${rel}.html`, `${rel}index.html`].find((f) => f && fs.existsSync(path.join(ROOT, f)) && fs.statSync(path.join(ROOT, f)).isFile());
      assert.ok(target, `${file}: dead link ${href}`);
      if (to.hash && to.hash !== '#parere') assert.ok(fs.readFileSync(path.join(ROOT, target), 'utf8').includes(`id="${to.hash.slice(1)}"`), `${file}: dead anchor ${href}`);
    }
  }
});
check('termeni.html și pagina principală menționează licența MIT și licențele terțe', () => {
  const rootLd = JSON.parse((html.match(/<script type="application\/ld\+json">(.+?)<\/script>/) || [])[1] || '{}');
  assert.equal(rootLd.license, 'https://opensource.org/licenses/MIT');
  const terms = fs.readFileSync(path.join(ROOT, 'termeni.html'), 'utf8');
  const [roPart, enPart] = terms.split('<hr>');
  for (const [label, part] of [['ro', roPart], ['en', enPart]]) {
    assert.ok(part && part.includes('MIT') && part.includes('THIRD-PARTY-LICENSES.md') && part.includes('OFL-Nunito.txt'), `terms ${label} license refs`);
  }
});
check('despre.html și about.html includ clipurile demo Orion 16:9 cu poster optimizat', () => {
  const pairs = [
    ['despre.html', 'media/luminita-orion-lateral-ro.mp4', 'media/demo-orion-ro-poster.jpg'],
    ['about.html', 'media/glimmer-orion-side-en.mp4', 'media/demo-orion-en-poster.jpg'],
  ];
  for (const [page, video, poster] of pairs) {
    const content = fs.readFileSync(path.join(ROOT, page), 'utf8');
    assert.ok(content.includes(`<source src="${video}" type="video/mp4">`), `missing video source in ${page}`);
    assert.ok(content.includes(`poster="${poster}"`), `missing poster in ${page}`);
    assert.ok(content.includes('preload="metadata"') && !content.includes('autoplay'), `safe video attrs in ${page}`);
    assert.ok(fs.existsSync(path.join(ROOT, video)), `missing file ${video}`);
    assert.ok(fs.existsSync(path.join(ROOT, poster)), `missing file ${poster}`);
  }
  assert.ok(wf.includes('jocul-linistii/media/*'), 'workflow must copy media/*');
});
check('despre.html și about.html includ buton de partajare părinte, pasul Nu deranja și invitația la beta deschisă', () => {
  const ro = fs.readFileSync(path.join(ROOT, 'despre.html'), 'utf8');
  const en = fs.readFileSync(path.join(ROOT, 'about.html'), 'utf8');
  for (const [label, content, tip, shareUrl, mail, formId, canonical] of [
    ['despre.html', ro, 'Nu deranja', 'https://luminita.publimag.ro/despre', 'mailto:contact@publimag.ro?subject=Feedback%20Luminita', 'id="scrie"', 'https://luminita.publimag.ro/despre'],
    ['about.html', en, 'Do Not Disturb', 'https://luminita.publimag.ro/about', 'mailto:contact@publimag.ro?subject=Glimmer%20feedback', 'id="write"', 'https://luminita.publimag.ro/about'],
  ]) {
    assert.ok(content.includes('data-share'), `missing data-share button in ${label}`);
    assert.ok(content.includes(`data-share-url="${shareUrl}"`), `wrong share URL in ${label}`);
    assert.ok(content.includes(`rel="canonical" href="${canonical}"`), `wrong canonical in ${label}`);
    assert.ok(content.includes(formId) && content.includes('action="https://publimag.ro/luminita/mesaj"') && content.includes('name="hp_w9"'), `missing private feedback form in ${label}`);
    assert.ok(content.includes('navigator.share') && content.includes('navigator.clipboard.writeText'), `missing share/copy script in ${label}`);
    assert.ok(content.includes(tip), `missing "${tip}" guidance in ${label}`);
    assert.ok(content.includes(mail), `missing honest feedback mailto in ${label}`);
    assert.ok(/href="(ro|en)\/#parere"/.test(content) && !/10 familii|10 real families/.test(content), `missing open beta link in ${label}`);
  }
});
check('despre.html și about.html vorbesc pe limba părinților: termenii tehnici stau doar în secțiunea pliată de la final', () => {
  for (const page of ['despre.html', 'about.html']) {
    const body = fs.readFileSync(path.join(ROOT, page), 'utf8').match(/<nav class="top">[\s\S]*?<details class="tech">/);
    assert.ok(body, `missing collapsed technical section in ${page}`);
    const hit = body[0].match(/#000|DevTools|\bP2\b|\bPWA\b|\bMIT\b|px\/s|d3-celestial|Web Audio|testăm acum|we are testing/);
    assert.equal(hit, null, `${page}: developer wording or untrue test claim shown to parents: ${hit}`);
  }
});
check('future voluntary donations sentence appears on all adult pages and live languages, never on story screens or with payment links', () => {
  const texts = {
    ro: 'Luminița e gratuită și așa rămâne, fără reclame. Pe viitor am putea primi donații, doar de bunăvoie, fără să schimbe accesul gratuit.',
    en: 'Glimmer is free and will stay free, with no ads. In the future we may accept donations, always voluntary, without changing free access.',
    es: 'Lucecita es gratis y seguirá siéndolo, sin anuncios. En el futuro podríamos aceptar donaciones, siempre voluntarias, sin cambiar el acceso gratuito.',
    pt: 'Luzinha é grátis e vai continuar assim, sem anúncios. No futuro poderemos aceitar doações, sempre voluntárias, sem mudar o acesso gratuito.',
    zh: '小微光免费，以后也一直免费，没有广告。将来我们可能会接受捐赠，完全自愿，不会改变免费使用。',
    hi: 'नन्ही रोशनी मुफ़्त है और हमेशा मुफ़्त रहेगी, बिना विज्ञापन के। भविष्य में हम दान स्वीकार कर सकते हैं, केवल स्वेच्छा से, बिना मुफ़्त पहुँच बदले।',
    fr: 'Lueur est gratuite et le restera, sans publicité. À l’avenir, nous pourrions accepter des dons, toujours volontaires, sans changer l’accès gratuit.',
    de: 'Lichtlein ist kostenlos und bleibt es auch, ohne Werbung. In Zukunft nehmen wir vielleicht Spenden an, immer freiwillig, ohne den kostenlosen Zugang zu ändern.',
    it: 'Lucina è gratuita e resterà gratuita, senza pubblicità. In futuro potremmo accettare donazioni, sempre volontarie, senza cambiare l’accesso gratuito.',
    pl: 'Światełko jest darmowe i takie pozostanie, bez reklam. W przyszłości możemy przyjmować darowizny, zawsze dobrowolne, bez zmiany darmowego dostępu.',
    tr: 'Işıkçık ücretsizdir ve ücretsiz kalacak, reklamsızdır. İleride yalnızca gönüllü bağışlar kabul edebiliriz, ücretsiz erişimi değiştirmeden.',
    id: 'Cahaya Kecil gratis dan akan tetap gratis, tanpa iklan. Di masa depan kami mungkin menerima donasi, selalu sukarela, tanpa mengubah akses gratis.',
    vi: 'Ánh Nhỏ miễn phí và sẽ luôn miễn phí, không quảng cáo. Trong tương lai chúng tôi có thể nhận ủng hộ, hoàn toàn tự nguyện, không làm thay đổi quyền dùng miễn phí.',
    nl: 'Lichtje is gratis en blijft gratis, zonder reclame. In de toekomst nemen we misschien donaties aan, altijd vrijwillig, zonder de gratis toegang te veranderen.',
  };
  assert.ok(html.includes('id="donateNote" data-t="donateNote"'));
  for (const [code, msg] of Object.entries(texts)) {
    assert.ok(html.includes(msg), `index.html missing donateNote for ${code}`);
    assert.ok(fs.readFileSync(path.join(ROOT, code, 'index.html'), 'utf8').includes(msg), `${code}/index.html missing donateNote`);
  }
  const preEnd = html.slice(html.indexOf('id="pre"'), html.indexOf('<script>'));
  assert.ok(!/donateNote|donați|donat/i.test(preEnd), 'donation text must not appear on child story screens (#pre/#end)');
  const showcase = [
    ['ro', ['despre.html', 'parinti.html', 'clip.html', ...fs.readdirSync(path.join(ROOT, 'povesti')).filter((f) => f.endsWith('.html')).map((f) => `povesti/${f}`)]],
    ['en', ['about.html', 'en/parents.html', 'watch.html', ...fs.readdirSync(path.join(ROOT, 'stories')).filter((f) => f.endsWith('.html')).map((f) => `stories/${f}`)]],
  ];
  for (const [lang, files] of showcase) {
    for (const rel of files) {
      const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.equal(txt.split(texts[lang]).length - 1, 1, `${rel} must include exact ${lang} donation text once`);
      assert.ok(!FORBIDDEN.test(txt), `forbidden payment word in ${rel}`);
    }
  }
  const priv = fs.readFileSync(path.join(ROOT, 'confidentialitate.html'), 'utf8');
  for (const [code, msg] of Object.entries(texts)) assert.ok(priv.includes(msg), `confidentialitate.html missing ${code}`);
  assert.ok(!FORBIDDEN.test(priv), 'forbidden payment word in confidentialitate.html');
  const terms = fs.readFileSync(path.join(ROOT, 'termeni.html'), 'utf8');
  assert.ok(terms.includes(texts.ro) && terms.includes(texts.en), 'termeni.html missing exact RO/EN donation text');
  assert.ok(!FORBIDDEN.test(terms), 'forbidden payment word in termeni.html');
});

console.log(`PASS ${pass} FAIL ${fail}`);
if (fail > 0) process.exit(1);
