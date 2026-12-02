import { describe, expect, it } from 'vitest';
import { createMessage, encodeBundle, identityFromSeed } from '../../src/core';
import { kindLookup } from '../../src/kinds/lookup';
import { handleBoard, handleBundle } from './handlers';
import { MemoryRateLimiter } from './limits';
import { MemoryBoardStore } from './store';
import { codec } from './wire';

const NOW = 1_800_000_000;

describe('gateway with the real core codec', () => {
  it('accepts a signed bundle, drops a tampered entry and serves the board', async () => {
    const id = identityFromSeed(new Uint8Array(32).fill(7));
    const good = createMessage(id, { kind: 'notice', createdAt: NOW - 10, expiresAt: NOW + 3600, drill: true, name: null, place: 'Hall', tag: null, payload: 'hello' }, kindLookup);
    const bad = { ...good, payload: 'tampered' };
    const bytes = encodeBundle({ entries: [{ hops: 1, message: good }, { hops: 1, message: bad }] }, kindLookup);
    const deps = { store: new MemoryBoardStore(), now: NOW, env: {}, limiter: new MemoryRateLimiter(), ...codec };
    const r = await handleBundle({ method: 'POST', query: {}, body: bytes, ip: '1.1.1.1' }, deps);
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ accepted: [good.id] });
    const board = await handleBoard({ method: 'GET', query: { place: 'Hall' }, body: null, ip: 'x' }, deps);
    expect((board.json as { messages: string[] }).messages).toHaveLength(1);
    const garbage = await handleBundle({ method: 'POST', query: {}, body: new Uint8Array([1, 2, 3]), ip: '1.1.1.1' }, deps);
    expect(garbage.status).toBe(400);
  });

  it('drops a far-future message and a message past the kind lifetime, and never verifies past the upload cap', async () => {
    const id = identityFromSeed(new Uint8Array(32).fill(8));
    const mk = (createdAt: number, life: number, n = 'x') =>
      createMessage(id, { kind: 'notice', createdAt, expiresAt: createdAt + life, drill: true, name: null, place: null, tag: null, payload: n }, kindLookup);
    const deps = { store: new MemoryBoardStore(), now: NOW, env: {}, limiter: new MemoryRateLimiter(), ...codec };
    const post = (messages: ReturnType<typeof mk>[]) =>
      handleBundle({ method: 'POST', query: {}, body: encodeBundle({ entries: messages.map((message) => ({ hops: 0, message })) }, kindLookup), ip: '1.1.1.1' }, deps);
    const future = mk(NOW + 7200, 100);
    const long = mk(NOW + 100, 259200); // valid for the kind, but expires after now + 259200
    const ok = mk(NOW, 100);
    const r = (await post([future, long, ok])).json as { accepted: string[]; rejected: { id: string; reason: string }[]; dropped: number };
    expect(r.accepted).toEqual([ok.id]);
    expect(r.dropped).toBe(1); // the decoder drops `future` before the handler sees it
    expect(r.rejected).toEqual([{ id: long.id, reason: 'lifetime' }]);
    // 100 distinct messages: only 64 are verified and looked at, the rest are counted as dropped.
    const many = Array.from({ length: 100 }, (_, i) =>
      createMessage(identityFromSeed(new Uint8Array(32).fill(i + 20)), { kind: 'notice', createdAt: NOW, expiresAt: NOW + 100, drill: true, name: null, place: null, tag: null, payload: `m${i}` }, kindLookup));
    const m = (await post(many)).json as { accepted: string[]; dropped: number };
    expect(m.accepted.length).toBe(64);
    expect(m.dropped).toBe(36);
  });
});
