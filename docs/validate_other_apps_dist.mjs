#!/usr/bin/env node
// Deterministic validator for docs/distribuire-alte-aplicatii.json & .md
// Exits 0 ONLY when schema, deduplication, 5-product coverage, live HTTP check,
// and launch-kit markdown requirements ALL pass.
import fs from 'node:fs';
import path from 'node:path';

const REG_PATH = 'C:/Users/cw_26/carbon-bridge-state/publicari/registru.json';
const JSON_PATH = path.resolve('docs/distribuire-alte-aplicatii.json');
const MD_PATH = path.resolve('docs/distribuire-alte-aplicatii.md');
const VALID_STATES = new Set(['de trimis', 'decide Alexandru']);
const MIN_PER_PRODUCT = {
  'workflow-tree': 6,
  'sixteen-lamps': 4,
  'software-factory': 2,
  'app-factory': 2,
  'contract-desk': 1,
};
const ALLOWED_PRODUCTS = new Set(Object.keys(MIN_PER_PRODUCT));

const normUrl = (u) => {
  try {
    const x = new URL(u);
    x.hash = '';
    return x.toString().replace(/\/+$/, '').toLowerCase();
  } catch { return String(u || '').trim().toLowerCase(); }
};

async function checkLive(entry) {
  try {
    const r = await fetch(entry.url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    });
    if (r.status === 200) return null;
    const allows403 = r.status === 403
      && entry.stare === 'decide Alexandru'
      && /403|cloudflare|anti-bot|captcha|login|cont/i.test(`${entry.cauza || ''} ${entry.nota || ''}`);
    if (allows403) return null;
    return `${entry.id}: HTTP ${r.status} (${entry.url}) — "de trimis" requires 200; 403 allowed only for "decide Alexandru" with explicit note in cauza`;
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
  const existingUrls = new Set((reg.distribuire || []).map((d) => normUrl(d.url)).filter(Boolean));

  const list = data.distribuire;
  if (list.length < 15) {
    errors.push(`Need at least 15 new entries, found ${list.length}`);
  }

  const seenIds = new Set();
  const seenUrls = new Set();
  const productCounts = Object.fromEntries(Object.keys(MIN_PER_PRODUCT).map((k) => [k, 0]));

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
      errors.push(`${tag}: duplicate id within pack`);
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
      const u = normUrl(d.url);
      if (existingUrls.has(u)) errors.push(`${tag}: duplicate URL already in registru.json (${d.url})`);
      if (seenUrls.has(u)) errors.push(`${tag}: duplicate URL within pack (${d.url})`);
      seenUrls.add(u);
    }

    if (!VALID_STATES.has(d.stare)) {
      errors.push(`${tag}: invalid stare "${d.stare}" (allowed: de trimis, decide Alexandru)`);
    }
    if (!ALLOWED_PRODUCTS.has(d.produs)) {
      errors.push(`${tag}: invalid produs "${d.produs}"`);
    } else {
      productCounts[d.produs] += 1;
    }
    if (d.verificat !== '2026-12-29') {
      errors.push(`${tag}: verificat must be "2026-12-29", got "${d.verificat}"`);
    }
  }

  for (const [prod, min] of Object.entries(MIN_PER_PRODUCT)) {
    if (productCounts[prod] < min) {
      errors.push(`Product "${prod}" has ${productCounts[prod]} entries, need >= ${min}`);
    }
  }

  const md = fs.readFileSync(MD_PATH, 'utf8');
  if (md.trim().length < 2500) {
    errors.push(`distribuire-alte-aplicatii.md too short (${md.trim().length} chars, need >= 2500)`);
  }
  const requiredMentions = [
    ['workflow-tree', /workflow[\s-]tree/i],
    ['sixteen-lamps', /sixteen[\s-]lamps/i],
    ['software-factory', /software[\s-]factory/i],
    ['app-factory', /app[\s-]factory/i],
    ['contract-desk', /contract[\s-]desk/i],
    ['TrueColumns', /truecolumns/i],
    ['publimag.ro', /publimag\.ro/i],
  ];
  for (const [label, re] of requiredMentions) {
    if (!re.test(md)) errors.push(`distribuire-alte-aplicatii.md missing section/mention for "${label}"`);
  }

  const liveTargets = list.filter((d) => d && /^https?:\/\//.test(d.url || ''));
  const liveResults = await runPool(liveTargets, 6, checkLive);
  for (const err of liveResults) {
    if (err) errors.push(err);
  }

  if (errors.length) {
    console.error(`FAIL (${errors.length} issues):\n` + errors.map((e) => '  - ' + e).join('\n'));
    console.error('Product counts:', JSON.stringify(productCounts));
    process.exit(1);
  }

  console.log(`PASS: ${list.length} verified entries (${JSON.stringify(productCounts)}), md=${md.trim().length} chars.`);
}

main();
