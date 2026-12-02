import { describe, expect, it } from 'vitest';
import type { Message } from '../../src/core/types';
import type { BoardStore } from './store';

const NOW = 1_800_000_000;

export function fakeMessage(over: Partial<Message> & { n?: number } = {}): Message {
  const n = over.n ?? 1;
  const hex = n.toString(16).padStart(32, '0');
  const rest: Partial<Message> = { ...over };
  delete (rest as { n?: number }).n;
  return {
    version: 1,
    kind: 'notice',
    createdAt: NOW,
    expiresAt: NOW + 3600,
    drill: true,
    name: null,
    place: null,
    publicKey: new Uint8Array(32).fill(1),
    tag: null,
    payload: 'hello',
    id: hex,
    signature: new Uint8Array(64),
    ...rest,
  };
}

export const tagOf = (b: number) => new Uint8Array(16).fill(b);
export const tagHex = (b: number) => b.toString(16).padStart(2, '0').repeat(16);

/** Behaviour every BoardStore must have. Pass a factory returning a fresh, empty store. */
export function runBoardStoreContract(makeStore: () => BoardStore | Promise<BoardStore>): void {
  describe('BoardStore contract', () => {
    it('put is idempotent by id', async () => {
      const s = await makeStore();
      expect(await s.put(fakeMessage({ n: 1 }), NOW)).toBe('stored');
      expect(await s.put(fakeMessage({ n: 1 }), NOW)).toBe('duplicate');
    });

    it('G2: byTag returns exactly the sealed messages with that tag', async () => {
      const s = await makeStore();
      await s.put(fakeMessage({ n: 1, tag: tagOf(0xaa), payload: new Uint8Array(30) }), NOW);
      await s.put(fakeMessage({ n: 2, tag: tagOf(0xbb), payload: new Uint8Array(30) }), NOW);
      await s.put(fakeMessage({ n: 3 }), NOW);
      const got = await s.byTag(tagHex(0xaa), 50);
      expect(got.map((m) => m.id)).toEqual([fakeMessage({ n: 1 }).id]);
      expect(await s.byTag(tagHex(0xcc), 50)).toEqual([]);
    });

    it('publicByPlace returns unsealed only, newest first, filtered by place and drill', async () => {
      const s = await makeStore();
      await s.put(fakeMessage({ n: 1, createdAt: NOW - 20, place: 'A' }), NOW);
      await s.put(fakeMessage({ n: 2, createdAt: NOW - 10, place: 'A' }), NOW);
      await s.put(fakeMessage({ n: 3, createdAt: NOW - 5, place: 'B', drill: false }), NOW);
      await s.put(fakeMessage({ n: 4, tag: tagOf(1), payload: new Uint8Array(30) }), NOW);
      const ids = (ms: Message[]) => ms.map((m) => Number.parseInt(m.id, 16));
      expect(ids(await s.publicByPlace('A', true, NOW, 50))).toEqual([2, 1]);
      expect(ids(await s.publicByPlace(null, true, NOW, 50))).toEqual([2, 1]);
      expect(ids(await s.publicByPlace(null, false, NOW, 50))).toEqual([3, 2, 1]);
      expect(ids(await s.publicByPlace(null, false, NOW, 2))).toEqual([3, 2]);
    });

    it('since pages sealed messages in ingest order with a resumable cursor', async () => {
      const s = await makeStore();
      for (let i = 1; i <= 3; i++) await s.put(fakeMessage({ n: i, tag: tagOf(i), payload: new Uint8Array(30) }), NOW + i);
      await s.put(fakeMessage({ n: 9 }), NOW + 9);
      const first = await s.since(null, 2);
      expect(first.messages.map((m) => m.id)).toEqual([1, 2].map((n) => fakeMessage({ n }).id));
      const second = await s.since(first.cursor, 2);
      expect(second.messages.map((m) => m.id)).toEqual([fakeMessage({ n: 3 }).id]);
      const third = await s.since(second.cursor, 2);
      expect(third.messages).toEqual([]);
      expect(third.cursor).toBe(second.cursor);
    });

    it('liveCountByAuthor counts unexpired messages of one key', async () => {
      const s = await makeStore();
      await s.put(fakeMessage({ n: 1 }), NOW);
      await s.put(fakeMessage({ n: 2, expiresAt: NOW + 10 }), NOW);
      await s.put(fakeMessage({ n: 3, publicKey: new Uint8Array(32).fill(2) }), NOW);
      const key = '01'.repeat(32);
      expect(await s.liveCountByAuthor(key, NOW)).toBe(2);
      expect(await s.liveCountByAuthor(key, NOW + 11)).toBe(1);
    });

    it('G4: after prune no expired message is returned by any query', async () => {
      const s = await makeStore();
      await s.put(fakeMessage({ n: 1, expiresAt: NOW + 10 }), NOW);
      await s.put(fakeMessage({ n: 2, expiresAt: NOW + 10, tag: tagOf(5), payload: new Uint8Array(30) }), NOW);
      await s.put(fakeMessage({ n: 3, expiresAt: NOW + 9999, drill: false }), NOW);
      const later = NOW + 11;
      expect(await s.prune(later)).toBe(2);
      expect(await s.publicByPlace(null, false, later, 50)).toHaveLength(1);
      expect(await s.byTag(tagHex(5), 50)).toEqual([]);
      expect((await s.since(null, 50)).messages).toEqual([]);
      expect(await s.liveCountByAuthor('01'.repeat(32), later)).toBe(1);
    });

    it('drill messages are dropped after 24 hours whatever their expiry says', async () => {
      const s = await makeStore();
      await s.put(fakeMessage({ n: 1, drill: true, expiresAt: NOW + 10 * 86400 }), NOW);
      await s.put(fakeMessage({ n: 2, drill: false, expiresAt: NOW + 10 * 86400 }), NOW);
      const later = NOW + 86400 + 1;
      await s.prune(later);
      const left = await s.publicByPlace(null, false, later, 50);
      expect(left.map((m) => m.id)).toEqual([fakeMessage({ n: 2 }).id]);
    });
  });
}
