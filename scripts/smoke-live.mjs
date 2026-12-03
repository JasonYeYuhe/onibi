// Live smoke check: does the deployed site really work, not just the tests?
// Usage: npm run smoke:live            (checks https://onibi-eta.vercel.app)
//        SMOKE_URL=https://... npm run smoke:live
// Exits 1 on any failure. Read-only: it never writes to the board.
const base = (process.env.SMOKE_URL ?? 'https://onibi-eta.vercel.app').replace(/\/$/, '');
const results = [];
let failed = 0;

async function check(name, path, test) {
  const url = `${base}${path}`;
  const started = Date.now();
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000) });
    const type = res.headers.get('content-type') ?? '';
    const body = await res.text();
    const problem = test({ status: res.status, type, body, headers: res.headers });
    const ms = Date.now() - started;
    if (problem) {
      failed++;
      results.push(`FAIL ${name} ${path} -> ${res.status} ${type} (${ms} ms): ${problem}`);
    } else {
      results.push(`ok   ${name} ${path} -> ${res.status} (${ms} ms)`);
    }
  } catch (e) {
    failed++;
    results.push(`FAIL ${name} ${path}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

const json = (keys) => ({ status, type, body }) => {
  if (status !== 200) return `expected 200, got ${status}`;
  if (!type.includes('application/json')) return `expected JSON, got "${type}"`;
  let v;
  try { v = JSON.parse(body); } catch { return 'body is not valid JSON'; }
  for (const k of keys) if (!(k in v)) return `JSON has no "${k}"`;
  return null;
};

await check('page', '/', ({ status, body }) =>
  status !== 200 ? `expected 200, got ${status}` : body.includes('<div id="root">') ? null : 'no app root in HTML');
await check('service worker', '/sw.js', ({ status, body }) =>
  status !== 200 ? `expected 200, got ${status}` : /precache/i.test(body) ? null : 'sw.js has no precache manifest');
await check('manifest', '/manifest.webmanifest', ({ status }) => (status === 200 ? null : `expected 200, got ${status}`));
await check('decoder wasm', '/zxing/zxing_reader.wasm', ({ status, type }) =>
  status !== 200 ? `expected 200, got ${status}` : type.includes('wasm') || type.includes('octet') ? null : `unexpected type "${type}"`);
await check('board', '/api/board', json(['drillOnly', 'messages']));
await check('pull', '/api/pull', json(['messages', 'cursor']));
// /api/bundle only accepts POST; a GET must still reach the function (405 or 400 JSON), never the platform 404.
await check('bundle reachable', '/api/bundle', ({ status, headers }) =>
  headers.get('x-vercel-error') ? `platform error ${headers.get('x-vercel-error')}` : status === 404 ? 'function missing (404)' : null);

console.log(`Smoke check of ${base} at ${new Date().toISOString()}`);
for (const r of results) console.log(r);
if (failed) {
  console.error(`${failed} check(s) failed.`);
  process.exit(1);
}
console.log('All live checks passed.');
