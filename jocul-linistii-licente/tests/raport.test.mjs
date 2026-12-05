// Deterministic tests for the family-test report (no network, no D1).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildReport, renderMarkdown, rowsFromWranglerJson } from '../scripts/raport_testare.mjs';

const night = (tester, n, a, device = 'dev00001', at = `2026-12-${String(n).padStart(2, '0')}T20:00:00Z`) => ({
  tester, device, kind: 'night', night: n, created_at: at, platform: 'android', in_app: 0,
  answers: JSON.stringify({ completed: true, started: 1, mode: 'quiet', sec: 'c', ...a }),
});
const final = (tester, a) => ({
  tester, device: 'dev00001', kind: 'final', night: 0, created_at: '2026-12-20T20:00:00Z', platform: 'ios', in_app: 1,
  answers: JSON.stringify({ again: 'yes', pay: 'yes', recommend: 'yes', change: '', nights: 14, ...a }),
});

function goodFamily(id) {
  const rows = [];
  for (let n = 1; n <= 6; n++) rows.push(night(id, n, { calm: 'yes', ease: 5, problem: '' }));
  rows.push(final(id, {}));
  return rows;
}

test('GO when 9+ families are active, 6+ would pay and problems stay under 15%', () => {
  const rows = [];
  for (let i = 0; i < 10; i++) rows.push(...goodFamily(`t${String(i).padStart(11, '0')}`));
  const r = buildReport(rows);
  assert.equal(r.active, 10);
  assert.equal(r.pay.yes, 10);
  assert.equal(r.problemRate, 0);
  assert.equal(r.decision, 'GO');
  const md = renderMarkdown(r, { date: '2026-12-20' });
  assert.match(md, /Decizie: GO/);
  assert.match(md, /Testat timp de 2 săptămâni de 10 familii/);
});

test('STOP when fewer than 5 families stay active, and nothing public may be claimed', () => {
  const rows = [...goodFamily('aaaaaaaaaaaa'), ...goodFamily('bbbbbbbbbbbb'), night('cccccccccccc', 1, { calm: 'no', ease: 2, problem: 'a plâns' })];
  const r = buildReport(rows);
  assert.equal(r.active, 2);
  assert.equal(r.levels.active, 'STOP');
  assert.equal(r.decision, 'STOP');
  const md = renderMarkdown(r, { date: '2026-12-20' });
  assert.match(md, /Nimic încă/);
  assert.match(md, /\[cccccccccccc · seara 1\] a plâns/);
});

test('FIX when the problem share sits between 15% and 30%', () => {
  const rows = [];
  for (let i = 0; i < 10; i++) {
    const id = `f${String(i).padStart(11, '0')}`;
    for (let n = 1; n <= 5; n++) rows.push(night(id, n, n === 1 ? { calm: 'no', ease: 2 } : { calm: 'yes', ease: 4 }));
    rows.push(final(id, {}));
  }
  const r = buildReport(rows);
  assert.equal(r.problems, 10);
  assert.equal(r.evenings, 50);
  assert.equal(r.levels.problem, 'FIX');
  assert.equal(r.decision, 'FIX');
});

test('two phones on one code: same day merges (latest wins), same local number on different days stays apart', () => {
  const rows = [
    // mother's phone: evening 1 on 12-01; father's phone answers the same evening later
    night('dddddddddddd', 1, { calm: 'no', ease: 1, day: '2026-12-01' }, 'phonea001', '2026-12-01T20:00:00Z'),
    night('dddddddddddd', 1, { calm: 'yes', ease: 5, day: '2026-12-01' }, 'phoneb002', '2026-12-01T21:00:00Z'),
    // both phones call their next evening "1"/"2" locally, but they are different dates
    night('dddddddddddd', 1, { calm: 'partly', ease: 3, day: '2026-12-03' }, 'phoneb002', '2026-12-03T20:00:00Z'),
    night('dddddddddddd', 2, { skipped: true, completed: false, started: 2, day: '2026-12-04' }, 'phonea001', '2026-12-04T20:00:00Z'),
  ];
  const r = buildReport(rows);
  assert.equal(r.testers, 1);
  assert.equal(r.evenings, 3);
  assert.deepEqual(r.calm, { yes: 1, partly: 1, no: 0 });
  assert.equal(r.answered, 2);
  assert.equal(r.problems, 0.5, 'partly counts half; an unfinished skip is not a problem');
  assert.equal(r.problemRate, 0.25);
  assert.equal(r.unfinished, 1);
  assert.equal(r.skipped, 1);
  assert.equal(r.platforms.android, 1);
});

test('no rows yet: PENDING, not STOP', () => {
  const r = buildReport([]);
  assert.equal(r.decision, 'PENDING');
  assert.match(renderMarkdown(r, { date: '2026-12-05' }), /ÎNCĂ NICIUN RĂSPUNS/);
});

test('reads the wrangler --json shape and a bare row array', () => {
  const row = { tester: 'x', kind: 'night', night: 1, answers: '{}' };
  assert.deepEqual(rowsFromWranglerJson(JSON.stringify([{ results: [row], success: true, meta: {} }])), [row]);
  assert.deepEqual(rowsFromWranglerJson(JSON.stringify([row])), [row]);
});
