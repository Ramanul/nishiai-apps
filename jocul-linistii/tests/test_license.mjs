import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..', '..');

let pass = 0;
let fail = 0;

function check(condition, message) {
  if (condition) {
    pass++;
    console.log(`  OK   ${message}`);
  } else {
    fail++;
    console.error(`  FAIL ${message}`);
  }
}

function readNormalized(filepath) {
  return fs.readFileSync(filepath, 'utf8').replace(/\r\n/g, '\n');
}

// a. Scoped jocul-linistii/LICENSE (MIT for original materials in jocul-linistii/)
const joculLicense = path.join(root, 'jocul-linistii', 'LICENSE');
check(fs.existsSync(joculLicense), 'jocul-linistii/LICENSE exists');
const lic = readNormalized(joculLicense);
check(!lic.includes('\uFEFF'), 'jocul-linistii/LICENSE has no BOM');
check(lic.includes('jocul-linistii/'), 'jocul-linistii/LICENSE declares app-folder scope');
check(lic.includes('Alexandru Stanciu'), 'Contains copyright holder Alexandru Stanciu');
check(lic.includes('Permission is hereby granted, free of charge, to any person obtaining a copy of this software'), 'Contains MIT permission grant');
check(lic.includes('THE SOFTWARE IS PROVIDED'), 'Contains MIT warranty disclaimer');

// b. jocul-linistii/THIRD-PARTY-LICENSES.md (Nunito OFL 1.1 + d3-celestial BSD-3-Clause verbatim + AI disclosure)
const joculThirdParty = path.join(root, 'jocul-linistii', 'THIRD-PARTY-LICENSES.md');
check(fs.existsSync(joculThirdParty), 'jocul-linistii/THIRD-PARTY-LICENSES.md exists');
const tp = readNormalized(joculThirdParty);
check(tp.includes('Olaf Frohn'), 'Contains "Olaf Frohn"');
check(tp.includes('BSD'), 'Contains "BSD"');
check(tp.includes('1.'), 'Contains BSD condition 1');
check(tp.includes('2.'), 'Contains BSD condition 2');
check(tp.includes('3.'), 'Contains BSD condition 3');
check(tp.includes('THIS SOFTWARE IS PROVIDED'), 'Contains "THIS SOFTWARE IS PROVIDED"');
check(tp.includes('Nunito'), 'Contains "Nunito"');
check(tp.includes('OFL-Nunito.txt'), 'Contains "OFL-Nunito.txt"');

// c. jocul-linistii/fonts/OFL-Nunito.txt
const nunitoLicense = path.join(root, 'jocul-linistii', 'fonts', 'OFL-Nunito.txt');
check(fs.existsSync(nunitoLicense), 'jocul-linistii/fonts/OFL-Nunito.txt exists');
check(readNormalized(nunitoLicense).includes('SIL OPEN FONT LICENSE Version 1.1'), 'Contains "SIL OPEN FONT LICENSE Version 1.1"');

// d. .github/workflows/jocul-linistii-pages.yml
const workflowFile = path.join(root, '.github', 'workflows', 'jocul-linistii-pages.yml');
check(fs.existsSync(workflowFile), 'Workflow file exists');
const wf = readNormalized(workflowFile);
check(wf.includes('jocul-linistii/LICENSE'), 'Workflow copies jocul-linistii/LICENSE');
check(wf.includes('jocul-linistii/THIRD-PARTY-LICENSES.md'), 'Workflow copies jocul-linistii/THIRD-PARTY-LICENSES.md');
check(wf.includes('jocul-linistii/fonts/*'), 'Workflow copies jocul-linistii/fonts/*');

console.log(`\nPASS ${pass} FAIL ${fail}`);
if (fail > 0) process.exit(1);
