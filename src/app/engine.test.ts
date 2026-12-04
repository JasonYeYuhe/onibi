import { describe, expect, it } from 'vitest';
import { memoryPersistence } from '../storage/memory';
import { createLantern, DRILL_MAX_LIFETIME, type LanternEngine } from './engine';
import type { CatchEvent } from './engine.types';
import { fakeEnv } from './engine.testkit';
import { loadDrillData } from './sampleData';
import { kindLookup } from '../kinds/lookup';

const priorityOf = (k: string) => kindLookup.byId(k)?.priority ?? 0;

/** Feed all frames of A's current Pass to B and return B's final event. */
function pass(a: LanternEngine, b: LanternEngine): CatchEvent {
  const plan = a.preparePass();
  const c = b.startCatch();
  let last: CatchEvent = { status: 'ignored', reason: 'bad-frame' };
  for (const f of plan.frames) last = c.accept(f);
  return last;
}

const make = async (seed: number) => {
  const env = fakeEnv(seed);
  const p = memoryPersistence();
  return { env, p, l: await createLantern(env, p) };
};

describe('kindle', () => {
  it('stores a public message and lists it', async () => {
    const { l } = await make(1);
    const r = await l.kindle({ kind: 'safe', body: 'I am safe', name: 'Aki', place: 'Hall' });
    expect(r.ok).toBe(true);
    const [item] = l.items();
    expect(item).toMatchObject({ text: 'I am safe', mine: true, hops: 0, delivered: false, signatureValid: true, sealed: false });
  });

  it('enforces limits and kinds', async () => {
    const { l } = await make(2);
    const reason = async (i: Parameters<typeof l.kindle>[0]) => {
      const r = await l.kindle(i);
      return r.ok ? 'ok' : r.reason;
    };
    expect(await reason({ kind: 'safe', body: '  ' })).toBe('empty');
    expect(await reason({ kind: 'nope', body: 'x' })).toBe('kind');
    expect(await reason({ kind: 'safe', body: '無'.repeat(121) })).toBe('too-long-bytes');
    expect(await reason({ kind: 'safe', body: 'a'.repeat(281) })).toBe('too-long-chars');
    expect(await reason({ kind: 'safe', body: 'a'.repeat(280) })).toBe('ok');
    expect(await reason({ kind: 'safe', body: 'x', name: 'n'.repeat(33) })).toBe('name-too-long');
    expect(await reason({ kind: 'safe', body: 'x', place: 'p'.repeat(49) })).toBe('place-too-long');
    expect(await reason({ kind: 'notice', body: 'x', passphrase: 'pw' })).toBe('sealed-not-allowed');
  });

  it('caps drill lifetime at 24 hours', async () => {
    const { l, env } = await make(3);
    await l.updateSettings({ drill: true });
    const r = await l.kindle({ kind: 'notice', body: 'drill' });
    expect(r.ok && r.message.expiresAt - env.now()).toBeLessThanOrEqual(DRILL_MAX_LIFETIME);
    expect(r.ok && r.message.drill).toBe(true);
  });
});

describe('pass and catch', () => {
  it('relays A -> B -> C with hops increasing, and reports duplicates as known', async () => {
    const a = await make(10);
    const b = await make(11);
    const c = await make(12);
    await a.l.kindle({ kind: 'need', body: 'Need water' });
    const e1 = pass(a.l, b.l);
    expect(e1.status === 'complete' && e1.received.added).toHaveLength(1);
    expect(b.l.items()[0]).toMatchObject({ hops: 1, mine: false });
    pass(b.l, c.l);
    expect(c.l.items()[0]?.hops).toBe(2);
    const again = pass(b.l, c.l);
    expect(again.status === 'complete' && again.received).toMatchObject({ known: 1, rejected: 0 });
    expect(again.status === 'complete' && again.received.added).toHaveLength(0);
  });

  it('ignores a corrupted frame and foreign frames', async () => {
    const a = await make(20);
    const b = await make(21);
    await a.l.kindle({ kind: 'safe', body: 'ok' });
    const [frame] = a.l.preparePass().frames;
    const bad = frame!.slice(0, 10) + (frame![10] === 'A' ? 'B' : 'A') + frame!.slice(11);
    const c = b.l.startCatch();
    expect(c.accept(bad)).toEqual({ status: 'ignored', reason: 'bad-frame' });
    expect(c.accept('not a frame')).toEqual({ status: 'ignored', reason: 'bad-frame' });
    expect(b.l.items()).toHaveLength(0);
    expect(c.accept(frame!).status).toBe('complete');
    expect(c.accept(frame!).status).toBe('ignored');
  });

  it('carries a multi-frame bundle and reports progress', async () => {
    const a = await make(30);
    const b = await make(31);
    for (let i = 0; i < 30; i++) await a.l.kindle({ kind: 'safe', body: `message ${i} ${'z'.repeat(120)}${i * 7919}`, name: `n${i}` });
    const plan = a.l.preparePass();
    expect(plan.frames.length).toBeGreaterThan(1);
    expect(plan.frames.length).toBeLessThanOrEqual(9);
    const c = b.l.startCatch();
    const events = plan.frames.map((f) => c.accept(f));
    expect(events[0]?.status).toBe('progress');
    expect(events.at(-1)?.status).toBe('complete');
    expect(b.l.items()).toHaveLength(plan.messageCount);
  });

  it('keeps drill and real apart in Pass', async () => {
    const a = await make(40);
    await a.l.kindle({ kind: 'safe', body: 'real' });
    await a.l.updateSettings({ drill: true });
    expect(a.l.preparePass().frames).toHaveLength(0);
    await loadDrillData(a.l);
    expect(a.l.settings().drill).toBe(true);
    expect(a.l.preparePass().messageCount).toBe(5);
    await a.l.updateSettings({ drill: false });
    expect(a.l.preparePass().messageCount).toBe(1);
  });

  it('drops expired entries from a bundle', async () => {
    const a = await make(50);
    const b = await make(51);
    await a.l.kindle({ kind: 'safe', body: 'old' });
    const plan = a.l.preparePass();
    b.env.t += 10 * 24 * 3600;
    const c = b.l.startCatch();
    const last = plan.frames.map((f) => c.accept(f)).at(-1);
    expect(last).toMatchObject({ status: 'complete', received: { rejected: 1 } });
    expect(b.l.items()).toHaveLength(0);
  });
});

describe('sealed messages', () => {
  it('opens only with the right passphrase on the receiver', async () => {
    const a = await make(60);
    const b = await make(61);
    expect((await a.l.kindle({ kind: 'safe', body: 'secret news', passphrase: '合言葉' })).ok).toBe(true);
    expect(a.l.items()[0]).toMatchObject({ sealed: true, text: null });
    pass(a.l, b.l);
    const id = b.l.items()[0]!.id;
    expect(await b.l.openSealed(id, 'wrong')).toBeNull();
    expect(await b.l.openSealed(id, '合言葉')).toBe('secret news');
    expect(await b.l.openSealed(id, '  合言葉 ')).toBe('secret news');
    expect(await b.l.openSealed('missing', '合言葉')).toBeNull();
  });
});

describe('persistence', () => {
  it('reloads the same identity, items, settings and delivery state', async () => {
    const { env, p, l } = await make(70);
    await l.updateSettings({ name: 'Aki', locale: 'ja' });
    await l.kindle({ kind: 'safe', body: 'one' });
    await l.kindle({ kind: 'need', body: 'two' });
    const id = l.items()[0]!.id;
    await l.markDelivered([id]);
    await l.ingestPulled([], 'cur-1');
    const again = await createLantern(env, p);
    expect(again.items()).toEqual(l.items());
    expect(again.settings()).toEqual(l.settings());
    expect(again.identity.publicKey).toEqual(l.identity.publicKey);
    expect(again.pullCursor()).toBe('cur-1');
    expect(again.items().find((i) => i.id === id)?.delivered).toBe(true);
  });

  it('persists a received bundle after flush', async () => {
    const a = await make(71);
    const b = await make(72);
    await a.l.kindle({ kind: 'safe', body: 'x' });
    pass(a.l, b.l);
    await b.l.flush();
    const again = await createLantern(b.env, b.p);
    expect(again.items()).toHaveLength(1);
    expect(again.items()[0]?.hops).toBe(1);
  });

  it('wipe clears everything and starts a new identity', async () => {
    const { env, p, l } = await make(73);
    const before = l.identity.address + [...l.identity.publicKey].join();
    await l.kindle({ kind: 'safe', body: 'x' });
    await l.wipe();
    expect(l.items()).toHaveLength(0);
    expect(l.identity.address + [...l.identity.publicKey].join()).not.toBe(before);
    expect(await p.load()).toBeNull();
    expect((await createLantern(env, p)).items()).toHaveLength(0);
  });

  it('subscribers hear about changes and can unsubscribe', async () => {
    const { l } = await make(74);
    let n = 0;
    const off = l.subscribe(() => n++);
    await l.kindle({ kind: 'safe', body: 'x' });
    expect(n).toBeGreaterThan(0);
    off();
    const seen = n;
    await l.kindle({ kind: 'safe', body: 'y' });
    expect(n).toBe(seen);
  });
});

describe('gateway side', () => {
  it('builds an upload bundle of undelivered messages and stops after delivery', async () => {
    const a = await make(80);
    expect(a.l.pendingUpload()).toBeNull();
    await a.l.kindle({ kind: 'safe', body: 'one' });
    await a.l.kindle({ kind: 'need', body: 'two' });
    const up = a.l.pendingUpload()!;
    expect(up.ids).toHaveLength(2);
    await a.l.markDelivered([up.ids[0]!]);
    expect(a.l.pendingUpload()!.ids).toEqual([up.ids[1]]);
    await a.l.markDelivered([up.ids[1]!]);
    expect(a.l.pendingUpload()).toBeNull();
  });

  it('ingests pulled wire messages with hops 1 and skips garbage', async () => {
    const a = await make(81);
    const b = await make(82);
    const { encodeMessage } = await import('../core');
    const { kindLookup } = await import('../kinds/lookup');
    const r = await a.l.kindle({ kind: 'safe', body: 'reply' });
    if (!r.ok) throw new Error('kindle');
    const wire = encodeMessage(r.message, kindLookup);
    expect(await b.l.ingestPulled([wire, new Uint8Array([1, 2, 3])], 'c2')).toBe(1);
    expect(await b.l.ingestPulled([wire], 'c3')).toBe(0);
    expect(b.l.items()[0]?.hops).toBe(1);
    expect(b.l.pullCursor()).toBe('c3');
  });
});

describe('expiry', () => {
  it('stops listing a message once it has expired, with no mutation in between', async () => {
    const { l, env } = await make(90);
    await l.kindle({ kind: 'need', body: 'x' });
    env.t += 3 * 24 * 3600;
    expect(l.items()).toHaveLength(0);
  });
});

describe('items order', () => {
  it('lists by priority, then newest, then id: needs first, stable within one second', async () => {
    const { l, env } = await make(41);
    await l.kindle({ kind: 'safe', body: 'old safe' });
    env.t += 5;
    // Same second for the next three.
    await l.kindle({ kind: 'notice', body: 'notice now' });
    await l.kindle({ kind: 'safe', body: 'safe now' });
    await l.kindle({ kind: 'need', body: 'need now' });
    const first = l.items();
    expect(first.map((i) => i.kind)).toEqual(['need', 'notice', 'safe', 'safe'].sort((a, b) => priorityOf(b) - priorityOf(a)));
    expect(first[0]?.kind).toBe('need');
    const safes = first.filter((i) => i.kind === 'safe').map((i) => i.text);
    expect(safes).toEqual(['safe now', 'old safe']);
    // Same input, same order every time.
    expect(l.items().map((i) => i.id)).toEqual(first.map((i) => i.id));
  });

  it('the drill data shows both needs first, in any locale', async () => {
    for (const locale of ['en', 'ja'] as const) {
      const { l } = await make(locale === 'en' ? 42 : 43);
      await loadDrillData(l, locale);
      expect(l.items().slice(0, 2).map((i) => i.kind)).toEqual(['need', 'need']);
    }
  });
});
