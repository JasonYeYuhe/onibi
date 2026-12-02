import { describe, expect, it } from 'vitest';
import { ROUTES, hrefFor, parseHash } from './router';

describe('router', () => {
  it('round-trips every route', () => {
    for (const r of ROUTES) expect(parseHash(hrefFor(r))).toBe(r);
  });
  it('falls back to landing', () => {
    expect(parseHash('')).toBe('landing');
    expect(parseHash('#/nowhere')).toBe('landing');
  });
  it('ignores sub-paths and queries', () => {
    expect(parseHash('#/board?name=taro')).toBe('board');
    expect(parseHash('#/lantern/abc')).toBe('lantern');
  });
});
