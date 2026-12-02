import fc from 'fast-check';
import { deflateSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { decodeBundle, encodeBundle, entrySize, MAX_HOPS, MAX_SINGLE_MESSAGE_BUNDLE_BYTES, selectBundle } from './bundle';
import { splitFrames } from './framing';
import { identityFromSeed } from './identity';
import { createMessage, cborEncode, MAX_SKEW_SECONDS } from './message';
import { SEALED_PAYLOAD_MAX } from './message';
import { emptyStore, ingest } from './store';
import { identityArb, kinds, KIND_IDS, MAX_BODIES, messageArb } from './testkit';
import type { Bundle, Message, Store } from './types';
import { LIMITS } from './types';

const bundleArb: fc.Arbitrary<Bundle> = fc
  .array(fc.record({ hops: fc.integer({ min: 0, max: MAX_HOPS }), message: messageArb }), { maxLength: 8 })
  .map((entries) => ({ entries }));

const storeOf = (xs: { m: Message; hops: number }[]): Store =>
  xs.reduce((s, x) => ingest(s, x.m, { hops: x.hops, receivedAt: 0 }), emptyStore());

describe('bundle', () => {
  it('P5 decode(encode(b)) = b, including the empty bundle', () => {
    expect(decodeBundle(encodeBundle({ entries: [] }, kinds), kinds)).toEqual({ ok: true, bundle: { entries: [] }, rejected: 0 });
    fc.assert(
      fc.property(bundleArb, (b) => {
        expect(decodeBundle(encodeBundle(b, kinds), kinds)).toEqual({ ok: true, bundle: b, rejected: 0 });
      }),
      { numRuns: 80 },
    );
  });

  it('P5 with empty bodies for kinds that accept them, and maximum bodies', () => {
    const id = identityFromSeed(new Uint8Array(32).fill(9));
    for (const body of Object.values(MAX_BODIES)) {
      const m = createMessage(id, { kind: 'safe', createdAt: 1, expiresAt: 100, drill: false, name: null, place: null, tag: null, payload: body }, kinds);
      const b = { entries: [{ hops: 0, message: m }] };
      expect(decodeBundle(encodeBundle(b, kinds), kinds)).toEqual({ ok: true, bundle: b, rejected: 0 });
    }
  });

  it('P10 selection stays within budget, excludes expired, other drill mode, and follows total order', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ m: messageArb, hops: fc.nat(50) }), { maxLength: 12 }),
        fc.integer({ min: 0, max: 3000 }),
        fc.integer({ min: 0, max: 2_100_000_000 }),
        fc.boolean(),
        (xs, budget, now, drill) => {
          const store = storeOf(xs);
          const { entries } = selectBundle(store, now, budget, { drill }, kinds);
          expect(entries.reduce((n, e) => n + entrySize(e, kinds), 0)).toBeLessThanOrEqual(budget);
          for (const e of entries) {
            expect(e.message.expiresAt).toBeGreaterThan(now);
            expect(e.message.drill).toBe(drill);
            expect(e.hops).toBe(store.get(e.message.id)!.env.hops);
          }
          const prio = (k: string) => kinds.byId(k)!.priority;
          for (let i = 1; i < entries.length; i++) {
            const a = entries[i - 1]!.message;
            const b = entries[i]!.message;
            const order = prio(a.kind) - prio(b.kind) || a.createdAt - b.createdAt || (a.id < b.id ? 1 : -1);
            expect(order).toBeGreaterThanOrEqual(0);
          }
          // With an unlimited budget everything eligible is taken.
          const all = selectBundle(store, now, Infinity, { drill }, kinds).entries;
          const eligible = [...store.values()].filter((e) => e.message.expiresAt > now && e.message.createdAt <= now + MAX_SKEW_SECONDS && e.message.drill === drill);
          expect(all.length).toBe(eligible.length);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('P11 the largest valid message in ASCII, Japanese and emoji fits ONE frame', () => {
    fc.assert(
      fc.property(
        identityArb,
        fc.constantFrom(...KIND_IDS),
        fc.constantFrom(...Object.values(MAX_BODIES)),
        fc.constantFrom('x', '無', '🔥'),
        (identity, kind, body, glyph) => {
          const k = kinds.byId(kind)!;
          const name = glyph.repeat(Math.floor(LIMITS.nameBytes / new TextEncoder().encode(glyph).length));
          const place = glyph.repeat(Math.floor(LIMITS.placeBytes / new TextEncoder().encode(glyph).length));
          const base = { kind, createdAt: 4_000_000_000, expiresAt: 4_000_000_000 + k.maxLifetimeSeconds, drill: true, name, place };
          const variants: Message[] = [createMessage(identity, { ...base, tag: null, payload: body }, kinds)];
          if (k.allowSealed) {
            variants.push(createMessage(identity, { ...base, tag: new Uint8Array(16).fill(255), payload: Uint8Array.from({ length: SEALED_PAYLOAD_MAX }, (_, i) => (i * 37) & 255) }, kinds));
          }
          for (const message of variants) {
            const bytes = encodeBundle({ entries: [{ hops: MAX_HOPS, message }] }, kinds);
            expect(bytes.length).toBeLessThanOrEqual(MAX_SINGLE_MESSAGE_BUNDLE_BYTES);
            const frames = splitFrames(bytes, new Uint8Array(4));
            expect(frames.length).toBe(1);
            expect(frames[0]!.length).toBeLessThanOrEqual(LIMITS.frameBytes);
            expect(frames[0]!.length).toBe(bytes.length + 13);
          }
        },
      ),
      { numRuns: 60 },
    );
  });
});

describe('bundle decoding is safe on hostile input', () => {
  it('never throws on arbitrary bytes, with either flag', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 2000 }), fc.constantFrom(0, 1, 2, 255), (bytes, flag) => {
        const input = new Uint8Array([flag, ...bytes]);
        const r = decodeBundle(input, kinds);
        expect(typeof r.ok).toBe('boolean');
      }),
      { numRuns: 500 },
    );
  });
  it('rejects a deflate bomb without inflating past the cap', () => {
    const bomb = deflateSync(new Uint8Array(30_000_000));
    const r = decodeBundle(new Uint8Array([1, ...bomb]), kinds);
    expect(r.ok).toBe(false);
  });
  it('rejects empty, oversize, bad flag, huge declared array', () => {
    expect(decodeBundle(new Uint8Array(0), kinds)).toEqual({ ok: false, error: 'empty' });
    expect(decodeBundle(new Uint8Array(LIMITS.bundleBytes + 2), kinds)).toEqual({ ok: false, error: 'size' });
    expect(decodeBundle(new Uint8Array([9, 0x80]), kinds)).toEqual({ ok: false, error: 'flag' });
    const huge = new Uint8Array([0, 0x82, 0x01, 0x9a, 0xff, 0xff, 0xff, 0xff]);
    expect(decodeBundle(huge, kinds).ok).toBe(false);
  });
  it('rejects a wrong bundle version and non-canonical padding', () => {
    const v2 = new Uint8Array([0, ...cborEncode([2, []])]);
    expect(decodeBundle(v2, kinds)).toEqual({ ok: false, error: 'version' });
    const ok = new Uint8Array([0, ...cborEncode([1, []])]);
    expect(decodeBundle(new Uint8Array([...ok, 0]), kinds).ok).toBe(false);
  });
  it('drops entries that fail verification and counts them', () => {
    const id = identityFromSeed(new Uint8Array(32).fill(4));
    const m = createMessage(id, { kind: 'safe', createdAt: 1, expiresAt: 10, drill: false, name: null, place: null, tag: null, payload: 'hi' }, kinds);
    const bad = { ...m, signature: new Uint8Array(64) };
    const raw = cborEncode([1, [[0, [1, 1, 1, 10, 0, null, null, m.publicKey, null, 'hi', bad.signature]], [0, [1, 1, 1, 10, 0, null, null, m.publicKey, null, 'hi', m.signature]]]]);
    const r = decodeBundle(new Uint8Array([0, ...raw]), kinds);
    expect(r).toMatchObject({ ok: true, rejected: 1 });
    if (r.ok) expect(r.bundle.entries.map((e) => e.message.id)).toEqual([m.id]);
  });
});
