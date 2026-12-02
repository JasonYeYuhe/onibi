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
});
