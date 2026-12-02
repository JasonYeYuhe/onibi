import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { compareEntries, emptyStore, evict, ingest, ingestFromBundle, mergeStores, prune, settle } from './store';
import type { Message, Store } from './types';

const prio = (k: string) => ({ safe: 3, need: 2, notice: 1 })[k as 'safe'] ?? 0;
const kinds = ['safe', 'need', 'notice'];

// Message content is a pure function of its id, as in the real protocol (id = hash of signed fields).
const msgArb = fc
  .record({
    n: fc.nat(40),
    kind: fc.constantFrom(...kinds),
    createdAt: fc.integer({ min: 0, max: 50 }),
    life: fc.integer({ min: 1, max: 60 }),
  })
  .map(({ n, kind, createdAt, life }): Message => {
    const id = `${kind}-${createdAt}-${life}-${n}`.padEnd(32, '0');
    return {
      version: 1, kind, createdAt, expiresAt: createdAt + life, drill: false, name: null, place: null,
      publicKey: new Uint8Array(32), tag: null, payload: id, id, signature: new Uint8Array(64),
    };
  });

const storeArb: fc.Arbitrary<Store> = fc
  .array(fc.tuple(msgArb, fc.nat(10), fc.nat(100)), { maxLength: 30 })
  .map((xs) => xs.reduce((s, [m, hops, receivedAt]) => ingest(s, m, { hops, receivedAt }), emptyStore()));

const norm = (s: Store) => JSON.stringify([...s].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, e]) => [id, e.env, e.message.createdAt]));
const eq = (a: Store, b: Store) => expect(norm(a)).toBe(norm(b));

describe('store properties', () => {
  it('P1 merge is commutative, associative, idempotent', () => {
    fc.assert(
      fc.property(storeArb, storeArb, storeArb, (a, b, c) => {
        eq(mergeStores(a, b), mergeStores(b, a));
        eq(mergeStores(mergeStores(a, b), c), mergeStores(a, mergeStores(b, c)));
        eq(mergeStores(a, a), a);
      }),
    );
  });

  it('P2 no valid unexpired message is lost while under capacity', () => {
    fc.assert(
      fc.property(storeArb, storeArb, fc.integer({ min: 0, max: 100 }), (a, b, now) => {
        const m = mergeStores(a, b);
        const live = [...m.values()].filter((e) => e.message.expiresAt > now).length;
        const out = settle(m, now, prio, Math.max(live, 1));
        expect(out.size).toBe(live);
        for (const [id, e] of m) if (e.message.expiresAt > now) expect(out.has(id)).toBe(true);
      }),
    );
  });

  it('P3 evict(merge(evict(A),B)) = evict(merge(A,B))', () => {
    fc.assert(
      fc.property(storeArb, storeArb, fc.integer({ min: 0, max: 15 }), (a, b, cap) => {
        eq(evict(mergeStores(evict(a, prio, cap), b), prio, cap), evict(mergeStores(a, b), prio, cap));
      }),
    );
  });

  it('P3b evict keeps exactly the top cap under the total order', () => {
    fc.assert(
      fc.property(storeArb, fc.integer({ min: 0, max: 15 }), (a, cap) => {
        const cmp = compareEntries(prio);
        const all = [...a.values()].map((e) => e.message).sort(cmp);
        const kept = [...evict(a, prio, cap).keys()].sort();
        expect(kept).toEqual(all.slice(0, cap).map((m) => m.id).sort());
      }),
    );
  });

  it('P4 prune commutes with merge', () => {
    fc.assert(
      fc.property(storeArb, storeArb, fc.integer({ min: 0, max: 100 }), (a, b, now) => {
        eq(prune(mergeStores(a, b), now), mergeStores(prune(a, now), prune(b, now)));
      }),
    );
  });

  it('P13 hops: bundle ingest adds one, stored value is the minimum seen', () => {
    fc.assert(
      fc.property(msgArb, fc.array(fc.tuple(fc.nat(20), fc.nat(100)), { minLength: 1, maxLength: 8 }), (m, seen) => {
        let s = emptyStore();
        for (const [hops, at] of seen) s = ingestFromBundle(s, { hops, message: m }, at);
        const e = s.get(m.id)!;
        expect(e.env.hops).toBe(Math.min(...seen.map(([h]) => h)) + 1);
        expect(e.env.receivedAt).toBe(Math.min(...seen.map(([, t]) => t)));
        // relaying further never decreases the hop count
        const next = ingestFromBundle(emptyStore(), { hops: e.env.hops, message: m }, 0);
        expect(next.get(m.id)!.env.hops).toBeGreaterThan(e.env.hops);
      }),
    );
  });
});
