#!/usr/bin/env node
// Report for the family beta test of Luminița. Reads the anonymous answers from D1 and
// prints a decision (GO / FIX / STOP) against fixed thresholds.
//
//   node scripts/raport_testare.mjs                 # reads D1 remotely through wrangler
//   node scripts/raport_testare.mjs --from rows.json # offline, from a saved wrangler --json dump
//   options: --families 15  --out <folder>  (default: ~/Documents/Luminita-testare, outside the repo)
//
// The report never contains codes: testers are the 12-char hash prefix stored by the Worker.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const THRESHOLDS = {
  activeNights: 5,          // a family is "active" with at least this many evenings answered
  active: { go: 9, fix: 5 },   // families active (of 15): >=9 go, 5-8 fix, <5 stop
  pay: { go: 6, fix: 3 },      // "would support voluntarily" = yes: >=6 go, 3-5 fix, <3 stop
  problem: { go: 0.15, stop: 0.30 }, // (calm "no" + half of "partly") / answered evenings: <15% go, 15-30% fix, >30% stop
};

function parseAnswers(raw) {
  if (raw && typeof raw === 'object') return raw;
  try { return JSON.parse(raw); } catch { return {}; }
}

/** wrangler d1 execute --json prints an array of statement results; accept a bare row array too. */
export function rowsFromWranglerJson(text) {
  const data = JSON.parse(text);
  if (Array.isArray(data) && data.length && Array.isArray(data[0]?.results)) return data.flatMap((s) => s.results);
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data)) return data;
  throw new Error('unexpected wrangler JSON shape');
}

function level(value, t, higherIsBetter = true) {
  if (higherIsBetter) return value >= t.go ? 'GO' : value >= t.fix ? 'FIX' : 'STOP';
  return value < t.go ? 'GO' : value <= t.stop ? 'FIX' : 'STOP';
}

/** Pure computation: rows from the feedback table -> summary object. */
export function buildReport(rows, { families = 15 } = {}) {
  const byTester = new Map();
  for (const r of rows) {
    const t = byTester.get(r.tester) || { nights: new Map(), finals: [], platforms: new Set(), inApp: false };
    const a = parseAnswers(r.answers);
    t.platforms.add(r.platform);
    if (Number(r.in_app) === 1) t.inApp = true;
    if (r.kind === 'night') {
      // Two phones on one code count evenings separately; the logical day (noon cut-off) joins them.
      // For one evening keep the latest answer.
      const key = typeof a.day === 'string' ? a.day : `#${r.device}:${r.night}`;
      const prev = t.nights.get(key);
      if (!prev || String(r.created_at) > prev.created_at) t.nights.set(key, { ...a, night: r.night, created_at: String(r.created_at) });
    } else if (r.kind === 'final') {
      t.finals.push({ ...a, created_at: String(r.created_at) });
    }
    byTester.set(r.tester, t);
  }

  let evenings = 0, problems = 0, answered = 0, completed = 0, unfinished = 0, skipped = 0, easeSum = 0, easeN = 0;
  const calm = { yes: 0, partly: 0, no: 0 };
  const pay = { yes: 0, maybe: 0, no: 0 }, again = { yes: 0, maybe: 0, no: 0 }, recommend = { yes: 0, maybe: 0, no: 0 };
  const problemTexts = [], changeTexts = [];
  const perTester = [];
  let active = 0, inAppFamilies = 0;
  const platforms = { android: 0, ios: 0, other: 0 };

  for (const [tester, t] of [...byTester].sort(([a], [b]) => a.localeCompare(b))) {
    let tProblems = 0;
    for (const a of [...t.nights.values()].sort((x, y) => x.night - y.night || x.created_at.localeCompare(y.created_at))) {
      evenings++;
      if (a.completed) completed++; else unfinished++;
      if (a.skipped) skipped++;
      if (Number.isInteger(a.ease)) { easeSum += a.ease; easeN++; }
      // Problems come only from explicit answers: "no" counts 1, "partly" counts 0.5.
      // An unfinished evening is reported apart: the child may simply have fallen asleep.
      if (a.calm && calm[a.calm] !== undefined) {
        calm[a.calm]++;
        answered++;
        const w = a.calm === 'no' ? 1 : a.calm === 'partly' ? 0.5 : 0;
        problems += w; tProblems += w;
      }
      if (a.problem) problemTexts.push(`[${tester} · seara ${a.night}] ${a.problem}`);
    }
    const final = t.finals.sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
    if (final) {
      if (pay[final.pay] !== undefined) pay[final.pay]++;
      if (again[final.again] !== undefined) again[final.again]++;
      if (recommend[final.recommend] !== undefined) recommend[final.recommend]++;
      if (final.change) changeTexts.push(`[${tester}] ${final.change}`);
    }
    if (t.nights.size >= THRESHOLDS.activeNights) active++;
    if (t.inApp) inAppFamilies++;
    for (const p of t.platforms) if (platforms[p] !== undefined) platforms[p]++;
    perTester.push({ tester, evenings: t.nights.size, problems: tProblems, final: final ? `${final.again}/${final.pay}/${final.recommend}` : '—' });
  }

  const problemRate = answered ? problems / answered : 0;
  const levels = {
    active: level(active, THRESHOLDS.active),
    pay: level(pay.yes, THRESHOLDS.pay),
    problem: answered ? level(problemRate, THRESHOLDS.problem, false) : 'STOP',
  };
  const all = Object.values(levels);
  const decision = byTester.size === 0 ? 'PENDING' : all.includes('STOP') ? 'STOP' : all.every((l) => l === 'GO') ? 'GO' : 'FIX';
  return {
    families, testers: byTester.size, active, evenings, answered, completed, unfinished, skipped, problems, problemRate,
    easeAvg: easeN ? easeSum / easeN : null, calm, pay, again, recommend, platforms, inAppFamilies,
    levels, decision, perTester, problemTexts, changeTexts,
  };
}

const pct = (x) => `${Math.round(x * 100)}%`;

export function renderMarkdown(r, { date }) {
  const meaning = {
    PENDING: 'ÎNCĂ NICIUN RĂSPUNS — nicio familie n-a trimis nimic; nu e o decizie.',
    GO: 'GO — testul confirmă: se poate lansa public și spune „testat de familii”, cu cifrele de mai jos.',
    FIX: 'REPARĂ ȘI RETESTEAZĂ — ceva merge, dar nu destul: citește problemele de mai jos, repară, apoi încă o rundă scurtă.',
    STOP: 'STOP — rezultatul e slab: nu investi în reclame până nu înțelegi de ce (citește textele părinților).',
  };
  const L = [];
  L.push(`# Raport test cu familii — Luminița (${date})`, '');
  L.push(`**Decizie: ${meaning[r.decision]}**`, '');
  L.push('| Măsură | Rezultat | Prag GO | Nivel |', '|---|---|---|---|');
  L.push(`| Familii cu ≥${THRESHOLDS.activeNights} seri răspunse | ${r.active} din ${r.families} | ≥${THRESHOLDS.active.go} | ${r.levels.active} |`);
  L.push(`| „Ați susține cu o sumă mică, de bunăvoie?” = Da | ${r.pay.yes} | ≥${THRESHOLDS.pay.go} | ${r.levels.pay} |`);
  L.push(`| Seri cu probleme (copil neliniștit = 1, „Parțial” = ½) | ${r.problems} din ${r.answered} răspunsuri (${pct(r.problemRate)}) | <${pct(THRESHOLDS.problem.go)} | ${r.levels.problem} |`);
  L.push('');
  L.push('## Detalii', '');
  L.push(`- Familii care au trimis ceva: ${r.testers} · seri: ${r.evenings} (terminate ${r.completed}, neterminate ${r.unfinished}, „Sari peste” ${r.skipped})`);
  L.push(`- Abandon (seri neterminate): ${r.evenings ? pct(r.unfinished / r.evenings) : '—'}. Nu intră în decizie: copilul poate adormi înainte de final; dacă e mare, citește textele părinților.`);
  L.push(`- Copilul a stat liniștit: Da ${r.calm.yes} · Parțial ${r.calm.partly} · Nu ${r.calm.no}`);
  L.push(`- Cât de ușor pentru părinte (1–5): ${r.easeAvg == null ? '—' : r.easeAvg.toFixed(1)}`);
  L.push(`- Final — ar folosi în continuare: Da ${r.again.yes} · Poate ${r.again.maybe} · Nu ${r.again.no}`);
  L.push(`- Final — ar susține de bunăvoie: Da ${r.pay.yes} · Poate ${r.pay.maybe} · Nu ${r.pay.no}`);
  L.push(`- Final — ar recomanda: Da ${r.recommend.yes} · Poate ${r.recommend.maybe} · Nu ${r.recommend.no}`);
  L.push(`- Telefoane: Android ${r.platforms.android} · iPhone ${r.platforms.ios} · altele ${r.platforms.other} · deschis din Facebook/Instagram etc.: ${r.inAppFamilies} familii`);
  L.push('');
  L.push('## Pe familie (fără nume: doar un cod scurt)', '', '| Familie | Seri | Probleme | Final (folosește/susține/recomandă) |', '|---|---|---|---|');
  for (const p of r.perTester) L.push(`| ${p.tester} | ${p.evenings} | ${p.problems} | ${p.final} |`);
  L.push('', '## Ce a mers prost (scris de părinți)', '');
  L.push(...(r.problemTexts.length ? r.problemTexts.map((x) => `- ${x}`) : ['- nimic scris']));
  L.push('', '## Ce ar schimba (chestionarul final)', '');
  L.push(...(r.changeTexts.length ? r.changeTexts.map((x) => `- ${x}`) : ['- nimic scris']));
  L.push('', '## Ce poți spune public', '');
  L.push(r.decision === 'GO'
    ? `- „Testat timp de 2 săptămâni de ${r.active} familii; ${r.recommend.yes} l-ar recomanda.” Doar aceste cifre, fără promisiuni despre somn.`
    : '- Nimic încă: „testat de familii” se scrie doar după un rezultat GO.');
  return L.join('\n') + '\n';
}

function readD1() {
  const sql = 'SELECT tester, device, kind, night, created_at, answers, platform, in_app FROM feedback';
  const here = dirname(fileURLToPath(import.meta.url));
  // On Windows npx is a .cmd and needs a shell, which splits on spaces: quote the SQL (it has no double quotes).
  const win = process.platform === 'win32';
  const out = execFileSync('npx', ['-y', 'wrangler', 'd1', 'execute', 'jocul-linistii-licente', '--remote', '--json', '--command', win ? `"${sql}"` : sql],
    { cwd: resolve(here, '..'), encoding: 'utf8', shell: win, maxBuffer: 64 * 1024 * 1024 });
  return rowsFromWranglerJson(out.slice(out.indexOf('[')));
}

function main(argv) {
  const arg = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; };
  const rows = arg('--from') ? rowsFromWranglerJson(readFileSync(arg('--from'), 'utf8')) : readD1();
  const report = buildReport(rows, { families: Number(arg('--families', 15)) });
  const date = new Date().toISOString().slice(0, 10);
  const md = renderMarkdown(report, { date });
  const outDir = arg('--out', join(homedir(), 'Documents', 'Luminita-testare'));
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, `raport-${date}.md`);
  writeFileSync(file, md, 'utf8');
  console.log(md);
  console.log(`Salvat: ${file}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
