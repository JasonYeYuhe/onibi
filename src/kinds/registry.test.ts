import { describe, expect, it } from 'vitest';
import { KINDS } from './registry';

describe('kind registry', () => {
  it('has unique ids and codes', () => {
    expect(new Set(KINDS.map((k) => k.id)).size).toBe(KINDS.length);
    expect(new Set(KINDS.map((k) => k.code)).size).toBe(KINDS.length);
  });
  it('gives every kind both locales', () => {
    for (const k of KINDS) {
      expect(k.strings.en.label.length).toBeGreaterThan(0);
      expect(k.strings.ja.label.length).toBeGreaterThan(0);
    }
  });
});
