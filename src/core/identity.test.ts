import { describe, expect, it } from 'vitest';
import { identityFromSeed } from './identity';

describe('identity', () => {
  it('is deterministic and has a zone:net/node address', () => {
    const a = identityFromSeed(new Uint8Array(32).fill(1));
    const b = identityFromSeed(new Uint8Array(32).fill(1));
    expect(a).toEqual(b);
    expect(a.address).toMatch(/^[1-6]:\d{1,3}\/\d{1,2}$/);
    expect(a.publicKey.length).toBe(32);
    expect(identityFromSeed(new Uint8Array(32).fill(2)).publicKey).not.toEqual(a.publicKey);
  });
  it('does not alias the caller seed and rejects bad length', () => {
    const seed = new Uint8Array(32).fill(3);
    const id = identityFromSeed(seed);
    seed.fill(0);
    expect(id.secretKey[0]).toBe(3);
    expect(() => identityFromSeed(new Uint8Array(31))).toThrow(RangeError);
  });
});
