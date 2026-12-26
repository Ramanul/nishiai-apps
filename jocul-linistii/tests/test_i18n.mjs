import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXTRA = ['es', 'pt', 'zh', 'hi', 'fr', 'de'];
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

check('every language has a share page in its own language that opens the game, published by the workflow', () => {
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
    assert.ok(page.includes(`location.replace('../?lang=${code}'`) && page.includes(`<a href="../?lang=${code}">`), `redirect ${code}`);
    assert.ok(!FORBIDDEN.test(page), `forbidden payment word in ${code}/index.html`);
  }
  assert.equal(titles.size, ALL.length, 'two languages share a title');
  const loop = (wf.match(/for l in ([a-z ]+); do/) || [])[1] || '';
  assert.deepEqual(loop.split(' ').sort(), [...ALL].sort(), 'workflow must publish every share page');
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
check('confidențialitatea spune, în ambele limbi, ce totaluri citim', () => {
  const p = fs.readFileSync(path.join(ROOT, 'confidentialitate.html'), 'utf8');
  assert.ok(p.includes('câte deschideri au fost, pe zile și pe ore') && p.includes('how many times the game was opened, by day and by hour'));
  assert.ok(!/nu are statistici de utilizare|no usage analytics/.test(p));
});

console.log(`PASS ${pass} FAIL ${fail}`);
if (fail > 0) process.exit(1);
