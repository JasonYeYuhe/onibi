import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { Message } from '../../src/core/types';
import { handleBoard, handleBundle, handlePull, LIMITS_GW, MAX_BODY_BYTES, type Deps, type Req } from './handlers';
import { MemoryRateLimiter } from './limits';
import { MemoryBoardStore } from './store';
import { fakeMessage, tagHex, tagOf } from './store.contract';

const NOW = 1_800_000_000;

/** Fake codec: the "bundle" is whatever `pending` holds; a message is valid unless its payload is 'BAD'. */
function setup(env: Record<string, string> = {}) {
  const pending: { entries: Message[] } = { entries: [] };
  const store = new MemoryBoardStore();
  const deps: Deps = {
    store,
    now: NOW,
    env,
    limiter: new MemoryRateLimiter(),
    decodeBundle: (bytes) => {
      if (bytes[0] === 0xff) return { ok: false, reason: 'cbor' };
      if (bytes[0] === 0xfe) throw new Error('boom');
      return { ok: true, entries: pending.entries.map((message) => ({ hops: 1, message })) };
    },
    verifyMessage: (m) => (m.payload === 'BAD' ? { ok: false, reason: 'signature' } : { ok: true }),
    encodeMessage: (m) => new TextEncoder().encode(m.id),
  };
  const post = (body: Uint8Array | null = new Uint8Array([1]), over: Partial<Req> = {}) =>
    handleBundle({ method: 'POST', query: {}, body, ip: '1.1.1.1', ...over }, deps);
  const get = (h: typeof handleBoard, query: Record<string, string>) => h({ method: 'GET', query, body: null, ip: '1.1.1.1' }, deps);
  return { pending, store, deps, post, get };
}

const ids = (json: unknown): string[] =>
  (json as { messages: string[] }).messages.map((s) => Buffer.from(s, 'base64url').toString());
const sealed = (n: number, tag = 0xaa, over: Partial<Message> = {}) =>
  fakeMessage({ n, tag: tagOf(tag), payload: new Uint8Array(30), ...over });

describe('bundle handler', () => {
  it('G1: stores valid messages, lists each rejection', async () => {
    const t = setup();
    t.pending.entries = [fakeMessage({ n: 1 }), fakeMessage({ n: 2, payload: 'BAD' }), fakeMessage({ n: 3 })];
    const r = await t.post();
    expect(r.status).toBe(200);
    expect(r.json).toEqual({
      accepted: [fakeMessage({ n: 1 }).id, fakeMessage({ n: 3 }).id],
      duplicate: [],
      rejected: [{ id: fakeMessage({ n: 2 }).id, reason: 'signature' }],
      dropped: 0,
    });
    expect((await t.get(handleBoard, {})).json).toMatchObject({ messages: expect.any(Array) });
    expect(ids((await t.get(handleBoard, {})).json)).toHaveLength(2);
  });

  it('reports duplicates and rejects already-expired messages', async () => {
    const t = setup();
    t.pending.entries = [fakeMessage({ n: 1 }), fakeMessage({ n: 2, expiresAt: NOW - 1 })];
    await t.post();
    const r = await t.post();
    expect(r.json).toMatchObject({ accepted: [], duplicate: [fakeMessage({ n: 1 }).id], rejected: [{ reason: 'expired' }] });
  });

  it('G5: per-author cap holds', async () => {
    const t = setup();
    const total = LIMITS_GW.liveMessagesPerAuthor + 5;
    let accepted = 0;
    for (let i = 0; i < total; i++) {
      // fresh limiter each time so only the live-message cap is under test
      t.deps.limiter = new MemoryRateLimiter();
      t.pending.entries = [fakeMessage({ n: i + 1 })];
      accepted += ((await t.post()).json as { accepted: string[] }).accepted.length;
    }
    expect(accepted).toBe(LIMITS_GW.liveMessagesPerAuthor);
    expect(await t.store.liveCountByAuthor('01'.repeat(32), NOW)).toBe(LIMITS_GW.liveMessagesPerAuthor);
  });

  it('rate-limits per IP with 429', async () => {
    const t = setup();
    let last = 200;
    for (let i = 0; i <= LIMITS_GW.ipPerMinute; i++) last = (await t.post()).status;
    expect(last).toBe(429);
  });

  it('rate-limits per author', async () => {
    const t = setup();
    t.pending.entries = Array.from({ length: LIMITS_GW.authorPerMinute + 3 }, (_, i) => fakeMessage({ n: i + 1 }));
    const r = (await t.post()).json as { accepted: string[]; rejected: { reason: string }[] };
    expect(r.accepted).toHaveLength(LIMITS_GW.authorPerMinute);
    expect(r.rejected.every((x) => x.reason === 'rate_limited')).toBe(true);
  });

  it('G6: oversize, malformed and throwing decoders give 4xx, never 5xx', async () => {
    const t = setup();
    expect((await t.post(new Uint8Array(MAX_BODY_BYTES + 1))).status).toBe(413);
    expect((await t.post(new Uint8Array([1]), { contentLength: MAX_BODY_BYTES + 1 })).status).toBe(413);
    expect((await t.post(new Uint8Array([0xff]))).status).toBe(400);
    expect((await t.post(new Uint8Array([0xfe]))).status).toBe(400);
    expect((await t.post(null)).status).toBe(400);
    expect((await t.post(new Uint8Array(0))).status).toBe(400);
    expect((await handleBundle({ method: 'GET', query: {}, body: null, ip: 'x' }, t.deps)).status).toBe(405);
  });

  it('G6 (property): any body gives status below 500', async () => {
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ maxLength: 200 }), async (body) => {
        const t = setup();
        return (await t.post(body)).status < 500;
      }),
    );
  });

  it('BOARD_READ_ONLY=1 rejects writes with 503 and keeps reads', async () => {
    const t = setup({ BOARD_READ_ONLY: '1' });
    t.pending.entries = [fakeMessage({ n: 1 })];
    const r = await t.post();
    expect(r.status).toBe(503);
    expect(JSON.stringify(r.json)).toContain('read-only');
    expect((await t.get(handleBoard, {})).status).toBe(200);
  });
});

describe('board handler', () => {
  it('G2: tag lookup returns only sealed messages with that tag', async () => {
    const t = setup();
    t.pending.entries = [sealed(1, 0xaa), sealed(2, 0xbb), fakeMessage({ n: 3 })];
    await t.post();
    const r = await t.get(handleBoard, { tag: tagHex(0xaa).toUpperCase() });
    expect(ids(r.json)).toEqual([sealed(1).id]);
    expect((await t.get(handleBoard, { tag: 'zz' })).status).toBe(400);
  });

  it('G3: non-drill public notices stay off the default board, shown with BOARD_PUBLIC_REAL=1', async () => {
    const t = setup();
    t.pending.entries = [fakeMessage({ n: 1, drill: true }), fakeMessage({ n: 2, drill: false })];
    await t.post();
    expect(ids((await t.get(handleBoard, {})).json)).toEqual([fakeMessage({ n: 1 }).id]);
    expect(ids((await t.get(handleBoard, { place: 'x' })).json)).toEqual([]);
    t.deps.env = { BOARD_PUBLIC_REAL: '1' };
    expect(ids((await t.get(handleBoard, {})).json)).toHaveLength(2);
  });

  it('G3 (property): default board never shows a non-drill notice', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.boolean(), { maxLength: 20 }), async (flags) => {
        const t = setup();
        for (const [i, drill] of flags.entries()) await t.store.put(fakeMessage({ n: i + 1, drill }), NOW);
        const shown = ids((await t.get(handleBoard, {})).json);
        return shown.length === flags.filter(Boolean).length && shown.every((id) => flags[Number.parseInt(id, 16) - 1]);
      }),
    );
  });

  it('G4: expired messages are never returned', async () => {
    const t = setup();
    await t.store.put(fakeMessage({ n: 1, expiresAt: NOW - 5 }), NOW - 100);
    await t.store.put(sealed(2, 0xaa, { expiresAt: NOW - 5 }), NOW - 100);
    expect(ids((await t.get(handleBoard, {})).json)).toEqual([]);
    expect(ids((await t.get(handleBoard, { tag: tagHex(0xaa) })).json)).toEqual([]);
    expect(ids((await t.get(handlePull, {})).json)).toEqual([]);
  });

  it('caps the list at 50, newest first', async () => {
    const t = setup();
    for (let i = 1; i <= 60; i++) await t.store.put(fakeMessage({ n: i, createdAt: NOW - 1000 + i }), NOW);
    const got = ids((await t.get(handleBoard, {})).json);
    expect(got).toHaveLength(50);
    expect(Number.parseInt(got[0]!, 16)).toBe(60);
  });
});

describe('pull handler', () => {
  it('returns sealed messages after the cursor and nothing public', async () => {
    const t = setup();
    t.pending.entries = [sealed(1), sealed(2, 0xbb), fakeMessage({ n: 3 })];
    await t.post();
    const first = (await t.get(handlePull, {})).json as { messages: string[]; cursor: string };
    expect(first.messages).toHaveLength(2);
    const again = (await t.get(handlePull, { since: first.cursor })).json as { messages: string[]; cursor: string };
    expect(again.messages).toEqual([]);
    expect(again.cursor).toBe(first.cursor);
    expect((await t.get(handlePull, { since: '<script>' })).status).toBe(400);
  });
});
