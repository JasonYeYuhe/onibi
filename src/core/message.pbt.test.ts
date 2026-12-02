import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { identityFromSeed } from './identity';
import { createMessage, decodeMessage, encodeMessage, messageId, verifyMessage } from './message';
import type { SignedFields } from './types';
import { kinds, messageArb, MAX_BODIES } from './testkit';

const alice = identityFromSeed(new Uint8Array(32).fill(7));
const base = { kind: 'need', createdAt: 1000, expiresAt: 2000, drill: false, name: 'Aki', place: '体育館', tag: null, payload: 'insulin' } as const;

describe('message', () => {
  it('round trips and verifies', () => {
    const m = createMessage(alice, base, kinds);
    const r = decodeMessage(encodeMessage(m, kinds), kinds);
    expect(r).toEqual({ ok: true, message: m });
    expect(m.id).toMatch(/^[0-9a-f]{32}$/);
  });
  it('uses plain CBOR byte strings (no tag 64) and an array of 11 for the wire', () => {
    const bytes = encodeMessage(createMessage(alice, base, kinds), kinds);
    expect(bytes[0]).toBe(0x8b);
    const hex = Buffer.from(bytes).toString('hex');
    const pk = Buffer.from(alice.publicKey).toString('hex');
    expect(hex).toContain('5820' + pk); // plain bstr(32) header directly before the key
    expect(hex).not.toContain('d840' + '5820' + pk);
  });
  it('rejects: bad version, unknown kind, long fields, bad times, lone surrogate, trailing bytes', () => {
    const m = createMessage(alice, base, kinds);
    const bytes = encodeMessage(m, kinds);
    expect(decodeMessage(new Uint8Array([...bytes, 0]), kinds).ok).toBe(false);
    expect(decodeMessage(new Uint8Array(0), kinds)).toEqual({ ok: false, reason: 'format' });
    expect(() => createMessage(alice, { ...base, payload: 'a'.repeat(281) }, kinds)).toThrow();
    expect(() => createMessage(alice, { ...base, name: 'x'.repeat(33) }, kinds)).toThrow();
    expect(() => createMessage(alice, { ...base, place: 'x'.repeat(49) }, kinds)).toThrow();
    expect(() => createMessage(alice, { ...base, expiresAt: 1000 }, kinds)).toThrow();
    expect(() => createMessage(alice, { ...base, expiresAt: 1000 + 172801 }, kinds)).toThrow();
    expect(() => createMessage(alice, { ...base, payload: 'a\uD800' }, kinds)).toThrow();
    expect(() => createMessage(alice, { ...base, kind: 'nope' }, kinds)).toThrow();
    expect(() => createMessage(alice, { ...base, kind: 'notice', tag: new Uint8Array(16), payload: new Uint8Array(40) }, kinds)).toThrow();
    const wrongVersion = bytes.slice();
    wrongVersion[1] = 2;
    expect(decodeMessage(wrongVersion, kinds)).toEqual({ ok: false, reason: 'version' });
  });
  it('rejects a tampered id on a Message object', () => {
    const m = createMessage(alice, base, kinds);
    expect(verifyMessage({ ...m, id: '0'.repeat(32) }, kinds)).toEqual({ ok: false, reason: 'id' });
  });
  it('accepts a sealed-shaped payload for a kind that allows it', () => {
    const m = createMessage(alice, { ...base, tag: new Uint8Array(16).fill(1), payload: new Uint8Array(60).fill(2) }, kinds);
    expect(decodeMessage(encodeMessage(m, kinds), kinds).ok).toBe(true);
  });
  it('accepts maximum bodies in every script', () => {
    for (const body of Object.values(MAX_BODIES)) {
      expect(createMessage(alice, { ...base, payload: body }, kinds).payload).toBe(body);
    }
  });
  it('P8 exhaustive: every single bit flip of one encoded message fails', () => {
    const bytes = encodeMessage(createMessage(alice, { ...base, payload: 'a short body' }, kinds), kinds);
    for (let i = 0; i < bytes.length * 8; i++) {
      const c = bytes.slice();
      c[i >> 3]! ^= 1 << (i & 7);
      expect(decodeMessage(c, kinds).ok, `bit ${i}`).toBe(false);
    }
  });
});

describe('message properties', () => {
  it('P5-message: decode(encode(m)) = m', () => {
    fc.assert(
      fc.property(messageArb, (m) => {
        expect(decodeMessage(encodeMessage(m, kinds), kinds)).toEqual({ ok: true, message: m });
      }),
      { numRuns: 150 },
    );
  });
  it('P8: flipping any single bit of an encoded message fails verification', () => {
    fc.assert(
      fc.property(messageArb, fc.nat(), (m, n) => {
        const bytes = encodeMessage(m, kinds);
        const bit = n % (bytes.length * 8);
        const c = bytes.slice();
        c[bit >> 3]! ^= 1 << (bit & 7);
        expect(decodeMessage(c, kinds).ok).toBe(false);
      }),
      { numRuns: 300 },
    );
  });
  it('P9: id is a pure function of the signed fields; extra per-copy data never matters', () => {
    fc.assert(
      fc.property(messageArb, fc.nat(), fc.nat(), (m, hops, receivedAt) => {
        const fields = { ...m, id: undefined, signature: undefined } as unknown as SignedFields;
        expect(messageId(fields, kinds)).toBe(m.id);
        expect(messageId({ ...fields, hops, receivedAt } as typeof fields, kinds)).toBe(m.id);
        expect(messageId({ ...fields, createdAt: fields.createdAt + 1 }, kinds)).not.toBe(m.id);
        expect(messageId({ ...fields, drill: !fields.drill }, kinds)).not.toBe(m.id);
      }),
      { numRuns: 100 },
    );
  });
});
