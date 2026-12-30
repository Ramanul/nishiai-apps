#!/usr/bin/env node
// Creates tester codes for the family beta test and stores them in D1 (payment_link = 'tester').
// The codes are written ONLY outside the repository (default ~/Documents/Luminita-testare).
// Never commit, paste or post the generated list.
//
//   node scripts/coduri_testeri.mjs --count 15            # create and insert remotely
//   node scripts/coduri_testeri.mjs --count 15 --dry-run  # only write the files, no D1 change
//   option: --out <folder>

import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatCode, generateUniqueCode } from '../src/crypto.js';

const argv = process.argv.slice(2);
const arg = (name, dflt) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; };
const count = Number(arg('--count', 15));
const dryRun = argv.includes('--dry-run');
const outDir = arg('--out', join(homedir(), 'Documents', 'Luminita-testare'));
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error('--count must be 1..100');
if (resolve(outDir).toLowerCase().startsWith(repoRoot.toLowerCase())) throw new Error('refusing to write tester codes inside the repository');

mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const listFile = join(outDir, `coduri-testeri-${stamp}.txt`);
const sqlFile = join(outDir, `coduri-testeri-${stamp}.sql`);
if (existsSync(listFile) || existsSync(sqlFile)) throw new Error('output files already exist');

const now = new Date().toISOString();
const codes = new Set();
while (codes.size < count) codes.add(generateUniqueCode());
const rows = [...codes].map((code) => `('${code}', 'tester:${randomBytes(12).toString('hex')}', '${now}', 'active', NULL, 'tester')`);
// Codes use only A-Z / 2-9, so the literals cannot break the SQL.
writeFileSync(sqlFile, `INSERT INTO licenses (code, session_id, created_at, status, customer_email_hash, payment_link) VALUES\n${rows.join(',\n')};\n`, 'utf8');

const lines = [
  `Coduri de tester Luminița — ${now.slice(0, 10)} (${count} bucăți). NU le publica și nu le pune în repo.`,
  'Fiecare familie primește un cod. Nu nota lângă cod cine l-a primit și șterge mesajul cu codul din WhatsApp după ce familia a intrat: așa răspunsurile rămân fără nume.',
  'Aplicația e gratuită pentru toți; codul doar pornește întrebările scurte pentru părinți.',
  'Coloana din dreapta = familia din raport (aceeași amprentă), utilă doar dacă o familie îți scrie despre o problemă.',
  '',
  // Same as the Worker: sha256Hex(code).slice(0, 12).
  ...[...codes].map((c, i) => `${String(i + 1).padStart(2, ' ')}. ${formatCode(c)}   ${createHash('sha256').update(c, 'utf8').digest('hex').slice(0, 12)}`),
  '',
];
writeFileSync(listFile, lines.join('\n'), 'utf8');

if (!dryRun) {
  const win = process.platform === 'win32'; // npx.cmd needs a shell there: quote the path
  execFileSync('npx', ['-y', 'wrangler', 'd1', 'execute', 'jocul-linistii-licente', '--remote', '--file', win ? `"${sqlFile}"` : sqlFile],
    { cwd: resolve(dirname(fileURLToPath(import.meta.url)), '..'), stdio: 'inherit', shell: win });
}
console.log(`${dryRun ? 'DRY RUN — nimic scris în D1. ' : `Inserate ${count} coduri în D1. `}Lista: ${listFile}`);
