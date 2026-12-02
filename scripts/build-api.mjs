// Bundles the serverless entry points in server/ into single self-contained ESM files in api/.
// Why: Vercel's Node runtime runs "type": "module" code as native ESM, which refuses the
// extensionless relative imports used across src/core and api/_lib. Bundling sidesteps that
// and keeps one source of truth (the same core code the phone runs).
import { build } from 'esbuild';

const entries = ['bundle', 'board', 'pull'];
await build({
  entryPoints: Object.fromEntries(entries.map((n) => [n, `server/${n}.ts`])),
  outdir: 'api',
  outExtension: { '.js': '.js' },
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  sourcemap: false,
  logLevel: 'info',
  // Some bundled packages use require(); give ESM output a working one.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
console.log(`api: bundled ${entries.join(', ')}`);
