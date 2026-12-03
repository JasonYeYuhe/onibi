import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

// Guards the fix for the live 404: the committed api/*.js must match the source, or a Git deployment
// would ship an old gateway (or none). Fix a failure with `npm run build:api` and commit the result.
describe('committed API bundles', () => {
  it('match a fresh build of server/*.ts', () => {
    expect(() => execFileSync('node', ['scripts/build-api.mjs', '--check'], { stdio: 'pipe' })).not.toThrow();
  });
});
