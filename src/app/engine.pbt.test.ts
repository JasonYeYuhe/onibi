// Property: whatever mix of kindle, pass and time passing happens, every entry in every store is verified,
// unexpired, and the store stays within capacity.
import fc from 'fast-check';
import { describe, it } from 'vitest';
import { LIMITS, verifyMessage } from '../core';
import { kindLookup } from '../kinds/lookup';
import { memoryPersistence } from '../storage/memory';
import { createLantern } from './engine';
import { fakeEnv } from './engine.testkit';

type Op =
  | { op: 'kindle'; who: number; kind: string; n: number; drill: boolean }
  | { op: 'pass'; from: number; to: number }
  | { op: 'tick'; secs: number };

const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({
    op: fc.constant('kindle' as const), who: fc.nat(2), kind: fc.constantFrom('safe', 'need', 'notice', 'reply'),
    n: fc.nat(10_000), drill: fc.boolean(),
  }),
  fc.record({ op: fc.constant('pass' as const), from: fc.nat(2), to: fc.nat(2) }),
  fc.record({ op: fc.constant('tick' as const), secs: fc.integer({ min: 0, max: 200_000 }) }),
);

describe('engine properties', () => {
  it('P: every stored entry is verified, unexpired and within capacity', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(opArb, { maxLength: 40 }), async (ops) => {
        const env = fakeEnv(99);
        const ps = [0, 1, 2].map(() => memoryPersistence());
        const ls = await Promise.all(ps.map((p) => createLantern(env, p)));
        for (const o of ops) {
          if (o.op === 'tick') env.t += o.secs;
          else if (o.op === 'kindle') {
            const l = ls[o.who]!;
            await l.updateSettings({ drill: o.drill });
            await l.kindle({ kind: o.kind, body: `msg ${o.n}` });
          } else {
            const from = ls[o.from]!;
            const c = ls[o.to]!.startCatch();
            from.preparePass().frames.forEach((f) => c.accept(f));
          }
          for (const l of ls) {
            const items = l.items();
            if (items.length > LIMITS.storeCapacity) throw new Error('over capacity');
            for (const i of items) if (i.expiresAt <= env.t) throw new Error('expired entry kept');
            // The list follows the store's total order: priority desc, createdAt desc, id asc.
            for (let k = 1; k < items.length; k++) {
              const [p, q] = [items[k - 1]!, items[k]!];
              const dp = (kindLookup.byId(p.kind)?.priority ?? 0) - (kindLookup.byId(q.kind)?.priority ?? 0);
              if (dp < 0 || (dp === 0 && (p.createdAt < q.createdAt || (p.createdAt === q.createdAt && p.id > q.id)))) throw new Error('list out of order');
            }
          }
        }
        // The saved form must hold only fully verified messages.
        for (const [i, l] of ls.entries()) {
          await l.flush();
          for (const e of ps[i]!.peek()?.entries ?? []) {
            if (!verifyMessage(e.message, kindLookup).ok) throw new Error('unverified entry persisted');
          }
        }
      }),
      { numRuns: 25 },
    );
  });

  it('P: persisted entries all verify', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.nat(1000), { minLength: 1, maxLength: 12 }), async (ns) => {
        const env = fakeEnv(7);
        const p = memoryPersistence();
        const l = await createLantern(env, p);
        for (const n of ns) await l.kindle({ kind: 'safe', body: `m${n}` });
        await l.flush();
        const st = p.peek()!;
        for (const e of st.entries) {
          if (!verifyMessage(e.message, kindLookup).ok) throw new Error('unverified entry persisted');
        }
        if (st.entries.length > LIMITS.storeCapacity) throw new Error('over capacity');
      }),
      { numRuns: 25 },
    );
  });
});
