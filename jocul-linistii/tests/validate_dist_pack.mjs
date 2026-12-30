#!/usr/bin/env node
// Deterministic validator for jocul-linistii/docs/distribuire-8limbi.json & .md
// Exits 0 ONLY when schema, deduplication, language coverage, live HTTP 200,
// zero third-party ad networks, and markdown kit requirements ALL pass.
import fs from 'node:fs';
import path from 'node:path';

const REG_PATH = 'C:/Users/cw_26/carbon-bridge-state/publicari/registru.json';
const JSON_PATH = path.resolve('jocul-linistii/docs/distribuire-8limbi.json');
const MD_PATH = path.resolve('jocul-linistii/docs/distribuire-8limbi.md');
const VALID_STATES = new Set(['de trimis', 'decide Alexandru']);
const AD_RE = /googlesyndication|doubleclick|adsbygoogle|adservice|amazon-adsystem|ezoic|mediavine|adthrive/i;
const LANG_PATTERNS = {
  RO: /\b(rom[âa]n[ăa]?|rom[âa]nia|ro\b|moldova)/i,
  EN: /\b(englez[ăa]?|english|international|internațional|sua|usa|canada|uk|australia|global|en\b)/i,
  ES: /\b(spaniol[ăa]?|español|espanol|spania|spain|mexico|latam|america latin[ăa]|es\b)/i,
  PT: /\b(portughez[ăa]?|português|portugues|brazilia|brazil|portugalia|portugal|pt\b)/i,
  ZH: /\b(chinez[ăa]?|chinese|china|taiwan|zh\b|中文)/i,
  HI: /\b(hindi|india|indian|bharat|hi\b|हिन्दी)/i,
  FR: /\b(francez[ăa]?|français|francais|fran[țt]a|france|belgia|belgium|qu[eé]bec|elvetia|suisse|fr\b)/i,
  DE: /\b(german[ăa]?|deutsch|germania|germany|austria|elve[țt]ia|switzerland|dach|de\b)/i,
};

const normHost = (u) => {
  try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); }
  catch { return ''; }
};
const normUrl = (u) => {
  try {
    const x = new URL(u);
    x.hash = '';
    return x.toString().replace(/\/+$/, '').toLowerCase();
  } catch { return String(u || '').trim().toLowerCase(); }
};

function detectLangs(entry) {
  const hay = [entry.tara, entry.limba, entry.nume, entry.pentru, entry.cauza, entry.propunere].filter(Boolean).join(' ');
  const found = new Set();
  for (const [code, re] of Object.entries(LANG_PATTERNS)) {
    if (re.test(hay)) found.add(code);
  }
  return found;
}

async function checkLive(entry) {
  try {
    const r = await fetch(entry.url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    });
    const html = await r.text();
    if (r.status !== 200) {
      return `${entry.id}: HTTP ${r.status} (${entry.url}) — must be HTTP 200`;
    }
    const adMatch = AD_RE.exec(html);
    if (adMatch) {
      return `${entry.id}: third-party ad script detected (${adMatch[0]}) on ${entry.url}`;
    }
    return null;
  } catch (e) {
    return `${entry.id}: fetch failed (${e.cause?.code || e.name}: ${e.message}) on ${entry.url}`;
  }
}

async function runPool(items, concurrency, fn) {
  const queue = [...items];
  const results = [];
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (queue.length) {
      const item = queue.shift();
      results.push(await fn(item));
    }
  }));
  return results;
}

async function main() {
  const errors = [];

  if (!fs.existsSync(JSON_PATH)) errors.push(`Missing file: ${JSON_PATH}`);
  if (!fs.existsSync(MD_PATH)) errors.push(`Missing file: ${MD_PATH}`);
  if (errors.length) {
    console.error('FAIL:\n' + errors.map((e) => '  - ' + e).join('\n'));
    process.exit(1);
  }

  let data;
  try {
    data = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  } catch (e) {
    console.error(`FAIL:\n  - Invalid JSON in ${JSON_PATH}: ${e.message}`);
    process.exit(1);
  }
  if (!Array.isArray(data?.distribuire)) {
    console.error('FAIL:\n  - JSON must be an object with array property "distribuire"');
    process.exit(1);
  }

  const reg = JSON.parse(fs.readFileSync(REG_PATH, 'utf8'));
  const existingIds = new Set((reg.distribuire || []).map((d) => String(d.id || '').toLowerCase()));
  const existingHosts = new Set((reg.distribuire || []).map((d) => normHost(d.url)).filter(Boolean));
  const existingUrls = new Set((reg.distribuire || []).map((d) => normUrl(d.url)).filter(Boolean));

  const list = data.distribuire;
  if (list.length < 18) {
    errors.push(`Need at least 18 new entries, found ${list.length}`);
  }

  const seenIds = new Set();
  const seenHosts = new Set();
  const seenUrls = new Set();
  const langCounts = Object.fromEntries(Object.keys(LANG_PATTERNS).map((k) => [k, 0]));

  for (const [idx, d] of list.entries()) {
    const tag = d?.id || `entry[${idx}]`;
    if (!d || typeof d !== 'object') {
      errors.push(`${tag}: entry is not an object`);
      continue;
    }
    if (!d.id || !/^[a-z0-9-]+$/.test(d.id)) {
      errors.push(`${tag}: invalid id (must match /^[a-z0-9-]+$/)`);
    }
    if (existingIds.has(String(d.id).toLowerCase())) {
      errors.push(`${tag}: duplicate id already in registru.json`);
    }
    if (seenIds.has(String(d.id).toLowerCase())) {
      errors.push(`${tag}: duplicate id within distribuire-8limbi.json`);
    }
    seenIds.add(String(d.id).toLowerCase());

    for (const k of ['nume', 'url', 'tara', 'pentru', 'cere', 'cauza', 'propunere', 'cine', 'termen']) {
      if (typeof d[k] !== 'string' || !d[k].trim()) {
        errors.push(`${tag}: missing or empty required string field "${k}"`);
      }
    }
    if (!/^https?:\/\//.test(d.url || '')) {
      errors.push(`${tag}: url must start with http:// or https://`);
    } else {
      const h = normHost(d.url);
      const u = normUrl(d.url);
      if (existingUrls.has(u)) errors.push(`${tag}: duplicate URL already in registru.json (${d.url})`);
      if (existingHosts.has(h)) errors.push(`${tag}: duplicate hostname already in registru.json (${h})`);
      if (seenUrls.has(u)) errors.push(`${tag}: duplicate URL within pack (${d.url})`);
      if (seenHosts.has(h)) errors.push(`${tag}: duplicate hostname within pack (${h})`);
      seenUrls.add(u);
      seenHosts.add(h);
    }

    if (!VALID_STATES.has(d.stare)) {
      errors.push(`${tag}: invalid stare "${d.stare}" (allowed: de trimis, decide Alexandru)`);
    }
    if (d.produs !== 'luminita') {
      errors.push(`${tag}: produs must be "luminita", got "${d.produs}"`);
    }
    if (d.verificat !== '2026-12-29') {
      errors.push(`${tag}: verificat must be "2026-12-29", got "${d.verificat}"`);
    }

    for (const l of detectLangs(d)) {
      langCounts[l] += 1;
    }
  }

  const langsWithAny = Object.entries(langCounts).filter(([, n]) => n >= 1).map(([k]) => k);
  const langsWith2 = Object.entries(langCounts).filter(([, n]) => n >= 2).map(([k]) => k);
  if (langsWithAny.length < 6) {
    errors.push(`Language coverage too low: found ${langsWithAny.length}/8 languages (${langsWithAny.join(', ')}), need >= 6`);
  }
  if (langsWith2.length < 5) {
    errors.push(`Need >= 2 entries each for at least 5 language groups; currently >=2: ${langsWith2.join(', ')} (${JSON.stringify(langCounts)})`);
  }

  const md = fs.readFileSync(MD_PATH, 'utf8');
  if (md.trim().length < 1500) {
    errors.push(`distribuire-8limbi.md too short (${md.trim().length} chars, need >= 1500)`);
  }
  const mdLangChecks = [
    ['RO', /luminita\.publimag\.ro\/ro\//i],
    ['EN', /luminita\.publimag\.ro\/en\//i],
    ['ES', /luminita\.publimag\.ro\/es\//i],
    ['PT', /luminita\.publimag\.ro\/pt\//i],
    ['ZH', /luminita\.publimag\.ro\/zh\//i],
    ['HI', /luminita\.publimag\.ro\/hi\//i],
    ['FR', /luminita\.publimag\.ro\/fr\//i],
    ['DE', /luminita\.publimag\.ro\/de\//i],
  ];
  for (const [code, re] of mdLangChecks) {
    if (!re.test(md)) errors.push(`distribuire-8limbi.md missing localized URL/copy for ${code}`);
  }

  const liveTargets = list.filter((d) => d && /^https?:\/\//.test(d.url || ''));
  const liveResults = await runPool(liveTargets, 6, checkLive);
  for (const err of liveResults) {
    if (err) errors.push(err);
  }

  if (errors.length) {
    console.error(`FAIL (${errors.length} issues):\n` + errors.map((e) => '  - ' + e).join('\n'));
    console.error('Language counts:', JSON.stringify(langCounts));
    process.exit(1);
  }

  console.log(`PASS: ${list.length} unique zero-ads live entries verified across ${langsWithAny.length}/8 languages (${JSON.stringify(langCounts)}), md=${md.trim().length} chars.`);
}

main();
