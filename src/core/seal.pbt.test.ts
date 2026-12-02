import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { deriveFamilyKeys, deriveFamilyKeysForTest, FAMILY_PBKDF2_ITERATIONS, open, seal } from './seal';
import { bodyArb } from './testkit';

// Tests use few iterations for speed; one test checks the default is >= 200000.
const FAST = 50;
const iv = (n: number) => new Uint8Array(12).fill(n);

describe('seal', () => {
  it('default iteration count is at least 200000', () => {
    expect(FAMILY_PBKDF2_ITERATIONS).toBeGreaterThanOrEqual(200_000);
  });
  it('works with the real iteration count', async () => {
    const k = await deriveFamilyKeys('合言葉');
    expect(await open(k, await seal(k, iv(1), 'ok'))).toBe('ok');
  });
  it('normalises and rejects empty passphrase', async () => {
    const a = await deriveFamilyKeysForTest('ＡＢＣ ', FAST);
    const b = await deriveFamilyKeysForTest('ABC', FAST);
    expect(a.tag).toEqual(b.tag);
    await expect(deriveFamilyKeysForTest('  ', FAST)).rejects.toThrow(RangeError);
  });
  it('open fails on tampering and short input without throwing', async () => {
    const k = await deriveFamilyKeysForTest('x', FAST);
    const s = await seal(k, iv(2), 'hello');
    s[s.length - 1]! ^= 1;
    expect(await open(k, s)).toBeNull();
    expect(await open(k, new Uint8Array(5))).toBeNull();
  });
  it('P12 open(seal(x,p),p) = x; wrong passphrase fails; tag deterministic', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ minLength: 1, maxLength: 20 }), fc.string({ minLength: 1, maxLength: 20 }), bodyArb, fc.uint8Array({ minLength: 12, maxLength: 12 }),
        async (p, q, text, ivBytes) => {
          fc.pre(p.normalize('NFKC').trim().length > 0 && q.normalize('NFKC').trim().length > 0);
          const k = await deriveFamilyKeysForTest(p, FAST);
          const k2 = await deriveFamilyKeysForTest(p, FAST);
          expect(k.tag).toEqual(k2.tag);
          expect(k.tag.length).toBe(16);
          const sealed = await seal(k, ivBytes, text);
          expect(sealed.length).toBe(12 + new TextEncoder().encode(text).length + 16);
          expect(await open(k, sealed)).toBe(text);
          const other = await deriveFamilyKeysForTest(q, FAST);
          if (q.normalize('NFKC').trim() !== p.normalize('NFKC').trim()) {
            expect(await open(other, sealed)).toBeNull();
            expect(other.tag).not.toEqual(k.tag);
          }
        }),
      { numRuns: 40 },
    );
  });
});
