// Fails when the English and Japanese catalogues do not have identical key sets.
// Covers src/i18n/{en,ja}.json and every pair src/i18n/ns/<area>.{en,ja}.json.
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const dir = new URL('../src/i18n/', import.meta.url);
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) =>
  v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]);
const keys = (url) => new Set(flat(JSON.parse(readFileSync(url, 'utf8'))));

const pairs = [['en.json', 'ja.json']];
const nsDir = new URL('ns/', dir);
if (existsSync(nsDir)) {
  const names = new Set(readdirSync(nsDir).filter((f) => /\.(en|ja)\.json$/.test(f)).map((f) => f.replace(/\.(en|ja)\.json$/, '')));
  for (const n of names) pairs.push([`ns/${n}.en.json`, `ns/${n}.ja.json`]);
}

let bad = 0;
let total = 0;
for (const [a, b] of pairs) {
  let ka, kb;
  try { ka = keys(new URL(a, dir)); kb = keys(new URL(b, dir)); } catch (e) {
    console.error(`i18n: cannot read ${a} / ${b} (${e.message})`); bad++; continue;
  }
  total += ka.size;
  const missingB = [...ka].filter((k) => !kb.has(k));
  const missingA = [...kb].filter((k) => !ka.has(k));
  if (missingB.length) console.error(`Missing in ${b}: ${missingB.join(', ')}`);
  if (missingA.length) console.error(`Missing in ${a}: ${missingA.join(', ')}`);
  if (missingA.length || missingB.length) bad++;
}
if (bad) process.exit(1);
console.log(`i18n parity ok (${total} keys in ${pairs.length} catalogue pairs)`);
