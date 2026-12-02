// Regression tests for the protocol audit (docs/audits/protocol-audit.md).
import { deflateSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { decodeBundle, encodeBundle, selectBundle } from './bundle';
import * as barrel from './index';
import { FRAME_PAYLOAD_MAX, createReassembler, parseFrame, splitFrames } from './framing';
import { identityFromSeed } from './identity';
import { cborDecode, cborEncode, createMessage, decodeMessage, encodeMessage, verifyMessage, verifyWire, wireValue } from './message';
import { deriveFamilyKeysForTest } from './seal';
import { emptyStore, ingest, ingestFromBundle, settle } from './store';
import { kinds } from './testkit';
import { LIMITS, type Message } from './types';

const NOW = 1_800_000_000;
const id = identityFromSeed(new Uint8Array(32).fill(5));
const make = (createdAt: number, kind = 'notice', life = 3600): Message =>
  createMessage(id, { kind, createdAt, expiresAt: createdAt + life, drill: false, name: null, place: null, tag: null, payload: 'hi' }, kinds);
const prio = (k: string): number => kinds.byId(k)?.priority ?? 0;

describe('far-future createdAt', () => {
  const future = make(NOW + 7200);
  it('verifyMessage, decodeMessage and verifyWire reject with `future` when now is given', () => {
    expect(verifyMessage(future, kinds, NOW)).toEqual({ ok: false, reason: 'future' });
    expect(decodeMessage(encodeMessage(future, kinds), kinds, NOW)).toEqual({ ok: false, reason: 'future' });
    expect(verifyWire(wireValue(future, kinds), kinds, NOW)).toEqual({ ok: false, reason: 'future' });
  });
  it('accepts within the skew, at the edge, and when no clock is given', () => {
    expect(verifyMessage(make(NOW + 3600), kinds, NOW).ok).toBe(true);
    expect(verifyMessage(make(NOW + 3601), kinds, NOW)).toEqual({ ok: false, reason: 'future' });
    expect(verifyMessage(make(NOW + 3601), kinds, NOW, 7200).ok).toBe(true);
    expect(verifyMessage(future, kinds).ok).toBe(true);
  });
  it('decodeBundle drops future entries as rejected', () => {
    const bytes = encodeBundle({ entries: [{ hops: 0, message: make(NOW) }, { hops: 0, message: future }] }, kinds);
    const r = decodeBundle(bytes, kinds, NOW);
    expect(r.ok && r.bundle.entries.length).toBe(1);
    expect(r.ok && r.rejected).toBe(1);
  });
  it('ingestFromBundle ignores a future entry when now is given', () => {
    const s = ingestFromBundle(emptyStore(), { hops: 0, message: future }, NOW, NOW);
    expect(s.size).toBe(0);
    expect(ingestFromBundle(emptyStore(), { hops: 0, message: future }, NOW).size).toBe(1);
  });
  it('settle drops future messages so they cannot evict real ones', () => {
    let s = ingest(emptyStore(), future, { hops: 0, receivedAt: NOW });
    s = ingest(s, make(NOW, 'safe'), { hops: 0, receivedAt: NOW });
    const out = settle(s, NOW, prio);
    expect([...out.values()].map((e) => e.message.createdAt)).toEqual([NOW]);
  });
  it('selectBundle does not offer future messages', () => {
    const s = ingest(emptyStore(), future, { hops: 0, receivedAt: NOW });
    expect(selectBundle(s, NOW, 10_000, { drill: false }, kinds).entries).toEqual([]);
  });
});

describe('Ed25519 strictness', () => {
  it('rejects a small-order public key with the identity-point signature', () => {
    const m = make(NOW);
    const identityPoint = new Uint8Array(32);
    identityPoint[0] = 1; // encodes the neutral element (order 1)
    const sig = new Uint8Array(64);
    sig.set(identityPoint, 0); // R = neutral, S = 0
    const wire = [...wireValue(m, kinds).slice(0, 7), identityPoint, null, 'hi', sig];
    expect(verifyWire(wire, kinds)).toEqual({ ok: false, reason: 'signature' });
  });
});

describe('decoder limits', () => {
  it('survives deeply nested CBOR and an absurd declared length without throwing', () => {
    const nested = new Uint8Array(200_000).fill(0x81);
    expect(() => cborDecode(nested)).not.toThrow();
    expect(cborDecode(nested)).toBeUndefined();
    const huge = Uint8Array.from([0x9b, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
    expect(cborDecode(huge)).toBeUndefined();
    const big32 = Uint8Array.from([0x9a, 0xff, 0xff, 0xff, 0xff, 0x00]);
    expect(cborDecode(big32)).toBeUndefined();
    expect(decodeMessage(nested.subarray(0, 1000), kinds).ok).toBe(false);
    expect(decodeBundle(Uint8Array.from([0, ...nested.subarray(0, 60_000)]), kinds)).toEqual({ ok: false, error: 'format' });
  });
  it('reports an inflate bomb as `size`, as protocol.md says', () => {
    const bomb = deflateSync(new Uint8Array(LIMITS.bundleBytes * 20));
    expect(bomb.length).toBeLessThan(LIMITS.bundleBytes);
    expect(decodeBundle(Uint8Array.from([1, ...bomb]), kinds)).toEqual({ ok: false, error: 'size' });
  });
  it('reports corrupt deflate as `inflate`', () => {
    expect(decodeBundle(Uint8Array.from([1, 0xff, 0xff, 0xff]), kinds)).toEqual({ ok: false, error: 'inflate' });
  });
});

describe('framing', () => {
  it('rejects a non-last frame that carries fewer than FRAME_PAYLOAD_MAX bytes', () => {
    const frames = splitFrames(new Uint8Array(FRAME_PAYLOAD_MAX * 2 + 5), new Uint8Array(4));
    expect(frames.length).toBe(3);
    expect(frames.slice(0, 2).every((f) => parseFrame(f).ok)).toBe(true);
    // Rebuild frame 0 of 3 with a short payload (valid CRC).
    const short = splitFrames(new Uint8Array(10), new Uint8Array(4))[0]!;
    const v = new DataView(short.buffer);
    v.setUint16(7, 3); // total = 3, index stays 0
    const body = short.subarray(0, short.length - 4);
    // recompute CRC via a fresh frame: use parseFrame on a re-split with total patched
    const patched = patchCrc(body);
    expect(parseFrame(patched)).toEqual({ ok: false, error: 'size' });
    expect(createReassembler().accept(patched)).toEqual({ status: 'rejected', error: 'size' });
  });
});

describe('family keys', () => {
  it('the barrel export takes only the passphrase; iterations is a test-only export', () => {
    expect(barrel.deriveFamilyKeys.length).toBe(1);
    expect('deriveFamilyKeysForTest' in barrel).toBe(false);
    expect(deriveFamilyKeysForTest.length).toBe(2);
  });
});

import { crc32 } from './bytes';
function patchCrc(body: Uint8Array): Uint8Array {
  const out = new Uint8Array(body.length + 4);
  out.set(body, 0);
  new DataView(out.buffer).setUint32(body.length, crc32(body));
  return out;
}
void cborEncode;
