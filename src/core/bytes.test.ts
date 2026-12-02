import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { base45Decode, base45Encode, crc32, fromHex, toHex } from './bytes';

const enc = (s: string) => new TextEncoder().encode(s);

describe('base45 (RFC 9285)', () => {
  it('matches the RFC examples', () => {
    expect(base45Encode(enc('AB'))).toBe('BB8');
    expect(base45Encode(enc('Hello!!'))).toBe('%69 VD92EX0');
    expect(base45Encode(enc('base-45'))).toBe('UJCLQE7W581');
    expect(base45Encode(enc('ietf!'))).toBe('QED8WEX0');
  });
  it('decodes the RFC examples', () => {
    const d = base45Decode('QED8WEX0');
    expect(d.ok && new TextDecoder().decode(d.bytes)).toBe('ietf!');
  });
  it('returns typed errors', () => {
    expect(base45Decode('A')).toEqual({ ok: false, error: 'length' });
    expect(base45Decode('a!')).toEqual({ ok: false, error: 'char' });
    expect(base45Decode('GGW')).toEqual({ ok: false, error: 'range' });
    expect(base45Decode(':::')).toEqual({ ok: false, error: 'range' });
    expect(base45Decode('::')).toEqual({ ok: false, error: 'range' });
  });
  it('round trips any bytes', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 700 }), (b) => {
        const d = base45Decode(base45Encode(b));
        expect(d.ok && d.bytes).toEqual(b);
      }),
    );
  });
  it('never throws on arbitrary text', () => {
    fc.assert(fc.property(fc.string({ unit: 'binary' }), (s) => void base45Decode(s)));
  });
});

describe('crc32', () => {
  it('matches the check value', () => {
    expect(crc32(enc('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
});

describe('hex', () => {
  it('round trips and rejects bad input', () => {
    expect(toHex(new Uint8Array([0, 255, 16]))).toBe('00ff10');
    expect(fromHex('00ff10')).toEqual(new Uint8Array([0, 255, 16]));
    expect(fromHex('0')).toBeNull();
    expect(fromHex('zz')).toBeNull();
  });
});
