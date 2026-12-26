import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXTRA = ['es', 'pt', 'zh', 'hi', 'fr', 'de'];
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
  for (const code of ['ro', 'en', ...EXTRA]) {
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

check('sw.js caches /lang/ on demand and keeps SHELL atomic without lang files', () => {
  const shellMatch = sw.match(/const SHELL = \[([\s\S]*?)\];/);
  assert.ok(shellMatch, 'missing SHELL');
  assert.ok(!shellMatch[1].includes('lang/'), 'lang files must NOT be in atomic SHELL');
  assert.ok(sw.includes("u.pathname.includes('/lang/')"), 'missing /lang/ runtime caching');
});

check('GitHub Pages workflow copies lang/*.json into _site/lang/', () => {
  assert.ok(wf.includes('_site/lang') && wf.includes('jocul-linistii/lang/*.json'));
});

console.log(`PASS ${pass} FAIL ${fail}`);
if (fail > 0) process.exit(1);
