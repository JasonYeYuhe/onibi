// Scans the tracked and untracked (non-ignored) files for obvious secrets. Exit 1 on a hit.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execSync('git ls-files --cached --others --exclude-standard', { encoding: 'utf8' })
  .split('\n').filter((f) => f && !/package-lock\.json$|\.wasm$|\.woff2?$|\.png$/.test(f));
const rules = [
  [/-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/, 'private key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key id'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}\b/, 'GitHub token'],
  [/\bvercel_blob_rw_[A-Za-z0-9_]{10,}/, 'Vercel Blob token'],
  [/\bsk-[A-Za-z0-9]{32,}\b/, 'API key'],
];
let bad = 0;
for (const f of files) {
  let t; try { t = readFileSync(f, 'utf8'); } catch { continue; }
  for (const [re, name] of rules) if (re.test(t)) { console.error(`Possible ${name} in ${f}`); bad++; }
}
if (bad) process.exit(1);
console.log(`No secrets found in ${files.length} files.`);
