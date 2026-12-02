import type { Message } from '../../src/core/types';
import { kindLookup } from '../../src/kinds/lookup';

export interface BoardStore {
  put(m: Message, now: number): Promise<'stored' | 'duplicate'>;
  /** Sealed messages with this tag (32 hex chars). */
  byTag(tagHex: string, limit: number): Promise<Message[]>;
  /** Unsealed notices, newest first. `place` null means any place. */
  publicByPlace(place: string | null, drillOnly: boolean, now: number, limit: number): Promise<Message[]>;
  /** Sealed messages ingested after `cursor`, oldest first. Returns the cursor to pass next time. */
  since(cursor: string | null, limit: number): Promise<{ messages: Message[]; cursor: string }>;
  liveCountByAuthor(pubKeyHex: string, now: number): Promise<number>;
  /** Removes expired messages. Returns how many were removed. */
  prune(now: number): Promise<number>;
}

/** Most live messages the whole board holds. Past it the oldest ingested are evicted first. */
export const GLOBAL_LIVE_CAP = 5000;

/**
 * What the public list may show: drill mode shows unsealed drill messages of any kind; otherwise unsealed
 * messages of public-information kinds. A kind that cannot be sealed (notice, roadclosed, ...) is public by
 * nature, so a new kind added through the kind kit needs no change here.
 */
export const isPublicKind = (kind: string): boolean => kindLookup.byId(kind)?.allowSealed === false;
export const isPublicEntry = (m: Message, drillOnly: boolean): boolean =>
  m.tag === null && (drillOnly ? m.drill : isPublicKind(m.kind));

/** Plain code-unit comparison; unlike localeCompare it does not depend on the runtime's locale. */
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Drill messages never outlive this, whatever their own expiry says (requirement 7). */
export const DRILL_MAX_SECONDS = 24 * 60 * 60;

export function toHex(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return s;
}

/** Time after which the gateway drops a message. */
export function effectiveExpiry(m: Message, now: number): number {
  return m.drill ? Math.min(m.expiresAt, now + DRILL_MAX_SECONDS) : m.expiresAt;
}

/** Opaque cursor, ordered lexicographically: ingest second (fixed width) then id. */
export function makeCursor(ingestSeconds: number, id: string): string {
  return `${String(Math.max(0, Math.floor(ingestSeconds))).padStart(12, '0')}-${id}`;
}

interface Row {
  m: Message;
  cursor: string;
  expireAt: number;
  author: string;
  tagHex: string | null;
}

export class MemoryBoardStore implements BoardStore {
  private rows = new Map<string, Row>();
  private seq = 0;

  /** `cap` is the most rows kept; the oldest ingested go first. */
  constructor(private cap: number = GLOBAL_LIVE_CAP) {}

  async put(m: Message, now: number): Promise<'stored' | 'duplicate'> {
    if (this.rows.has(m.id)) return 'duplicate';
    // Ingest order within one second is kept by bumping the clock never backwards.
    this.seq = Math.max(this.seq, now);
    this.rows.set(m.id, {
      m,
      cursor: makeCursor(this.seq, m.id),
      expireAt: effectiveExpiry(m, now),
      author: toHex(m.publicKey),
      tagHex: m.tag ? toHex(m.tag) : null,
    });
    // Rows are only ever appended, so the Map's first key is the oldest ingested.
    while (this.rows.size > this.cap) this.rows.delete(this.rows.keys().next().value as string);
    return 'stored';
  }

  async byTag(tagHex: string, limit: number): Promise<Message[]> {
    return [...this.rows.values()]
      .filter((r) => r.tagHex === tagHex.toLowerCase())
      .sort((a, b) => cmp(a.cursor, b.cursor))
      .slice(0, limit)
      .map((r) => r.m);
  }

  async publicByPlace(place: string | null, drillOnly: boolean, now: number, limit: number): Promise<Message[]> {
    return [...this.rows.values()]
      .filter((r) => r.expireAt > now && isPublicEntry(r.m, drillOnly) && (place === null || r.m.place === place))
      .sort((a, b) => b.m.createdAt - a.m.createdAt || cmp(b.m.id, a.m.id))
      .slice(0, limit)
      .map((r) => r.m);
  }

  async since(cursor: string | null, limit: number): Promise<{ messages: Message[]; cursor: string }> {
    const rows = [...this.rows.values()]
      .filter((r) => r.tagHex !== null && (cursor === null || r.cursor > cursor))
      .sort((a, b) => cmp(a.cursor, b.cursor))
      .slice(0, limit);
    const last = rows[rows.length - 1];
    return { messages: rows.map((r) => r.m), cursor: last ? last.cursor : (cursor ?? '') };
  }

  async liveCountByAuthor(pubKeyHex: string, now: number): Promise<number> {
    let n = 0;
    for (const r of this.rows.values()) if (r.author === pubKeyHex && r.expireAt > now) n++;
    return n;
  }

  async prune(now: number): Promise<number> {
    let n = 0;
    for (const [id, r] of this.rows) {
      if (r.expireAt <= now) {
        this.rows.delete(id);
        n++;
      }
    }
    return n;
  }
}
