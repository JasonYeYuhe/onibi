// Bundles the serverless entry points in server/ into single self-contained ESM files in api/.
//
// Why bundle: Vercel's Node runtime runs "type": "module" code as native ESM, which refuses the
// extensionless relative imports used across src/core and api/_lib. Bundling sidesteps that and
// keeps one source of truth (the same core code the phone runs).
//
// Why the bundles are COMMITTED (not gitignored): Vercel decides which functions exist from the
// files in the checkout before the build command runs. With api/*.js gitignored, every Git
// deployment had no functions and the live API answered 404, while every manual CLI deployment
// (uploaded from a working tree that still had the files) worked. See docs/kiro-log.md.
//
// `node scripts/build-api.mjs`          writes api/*.js
// `node scripts/build-api.mjs --check`  fails if the committed api/*.js differ from a fresh build
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const entries = ['bundle', 'board', 'pull'];
const check = process.argv.includes('--check');

const result = await build({
  entryPoints: Object.fromEntries(entries.map((n) => [n, `server/${n}.ts`])),
  outdir: 'api',
  outExtension: { '.js': '.js' },
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  write: !check,
  logLevel: check ? 'silent' : 'info',
  // Some bundled packages use require(); give ESM output a working one.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});

if (check) {
  const stale = [];
  for (const file of result.outputFiles) {
    const name = file.path.split('/').pop();
    let committed = '';
    try { committed = readFileSync(`api/${name}`, 'utf8'); } catch { /* missing */ }
    if (committed !== file.text) stale.push(`api/${name}`);
  }
  if (stale.length) {
    console.error(`Stale or missing API bundles: ${stale.join(', ')}. Run \`npm run build:api\` and commit them.`);
    process.exit(1);
  }
  console.log(`api: bundles are up to date (${entries.join(', ')})`);
} else {
  console.log(`api: bundled ${entries.join(', ')}`);
}
