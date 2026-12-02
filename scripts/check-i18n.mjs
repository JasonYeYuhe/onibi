// Fails when src/i18n/en.json and ja.json do not have identical key sets.
import { readFileSync } from 'node:fs';

const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) =>
  v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]);
const load = (f) => new Set(flat(JSON.parse(readFileSync(new URL(`../src/i18n/${f}.json`, import.meta.url), 'utf8'))));

let en, ja;
try { en = load('en'); ja = load('ja'); } catch (e) {
  console.error(`i18n: cannot read locale files (${e.message})`); process.exit(1);
}
const missingJa = [...en].filter((k) => !ja.has(k));
const missingEn = [...ja].filter((k) => !en.has(k));
if (missingJa.length || missingEn.length) {
  if (missingJa.length) console.error(`Missing in ja.json: ${missingJa.join(', ')}`);
  if (missingEn.length) console.error(`Missing in en.json: ${missingEn.join(', ')}`);
  process.exit(1);
}
console.log(`i18n parity ok (${en.size} keys)`);
