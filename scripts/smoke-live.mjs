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

// Upload path without writing: 3 random bytes are not a valid bundle, so our function must answer a 4xx JSON error.
{
  const started = Date.now();
  try {
    const res = await fetch(`${base}/api/bundle`, {
      method: 'POST',
      headers: { 'content-type': 'application/octet-stream' },
      body: new Uint8Array([0x13, 0x37, 0xfe]),
      signal: AbortSignal.timeout(20_000),
    });
    const type = res.headers.get('content-type') ?? '';
    const text = await res.text();
    let ok = res.status >= 400 && res.status < 500 && res.status !== 404 && !res.headers.get('x-vercel-error') && type.includes('application/json');
    if (ok) { try { JSON.parse(text); } catch { ok = false; } }
    const line = `${res.status} ${type} (${Date.now() - started} ms)`;
    if (ok) results.push(`ok   bad upload rejected POST /api/bundle -> ${line}`);
    else { failed++; results.push(`FAIL bad upload POST /api/bundle -> ${line}: expected a 4xx JSON error from our function; body: ${text.slice(0, 80)}`); }
  } catch (e) {
    failed++;
    results.push(`FAIL bad upload POST /api/bundle: ${e instanceof Error ? e.message : String(e)}`);
  }
}

console.log(`Smoke check of ${base} at ${new Date().toISOString()}`);
// Which commit is live? Best effort (needs the vercel CLI signed in and .vercel/project.json); never fails the check.
// Filtered by this project's id: the account holds other projects, and an unfiltered list can name their commit.
try {
  const { execFileSync } = await import('node:child_process');
  const { readFileSync } = await import('node:fs');
  const { projectId } = JSON.parse(readFileSync(new URL('../.vercel/project.json', import.meta.url), 'utf8'));
  if (typeof projectId !== 'string' || !/^prj_\w+$/.test(projectId)) throw new Error('no project id');
  const out = execFileSync('npx', ['--no-install', 'vercel', 'api', `/v6/deployments?projectId=${projectId}&limit=1&target=production&state=READY`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const d = JSON.parse(out).deployments[0];
  if (!d) throw new Error('none');
  console.log(`Newest ready production deployment of ${d.name}: ${d.meta?.githubCommitSha?.slice(0, 7) ?? '(no git commit, CLI upload)'} source=${d.source} created ${new Date(d.created).toISOString()}`);
} catch { console.log('Newest production deployment: unknown (vercel CLI, sign-in or .vercel/project.json not available)'); }
for (const r of results) console.log(r);
if (failed) {
  console.error(`${failed} check(s) failed.`);
  process.exit(1);
}
console.log('All live checks passed.');
