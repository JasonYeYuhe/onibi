import { BlobNotFoundError, del, get, head, list, put } from '@vercel/blob';
import type { Message } from '../../src/core/types';
import { effectiveExpiry, GLOBAL_LIVE_CAP, isPublicEntry, makeCursor, toHex, type BoardStore } from './store';

// Layout (private Vercel Blob store, reached with BLOB_READ_WRITE_TOKEN):
//   m/<id>                            JSON record with the message, commit marker written last
//   t/<tagHex>/<cursor>               index: sealed messages by tag
//   s/<cursor>                        index: sealed messages in ingest order
//   u/<invCreatedAt>-<d|r>-<id>       index: public notices, newest first (d = drill)
//   a/<authorHex>/<expireAt>-<id>     index: live messages per author
//   e/<expireAt>-<id>                 index: expiry order, used by prune
//   i/<cursor>                        index: ingest order, used by prune to evict the oldest past the global cap
// Index objects hold one byte; the pathname carries the data, so lists need no reads.
// shortcut: place filtering and `since` list a whole prefix and filter in memory; fine for the hundreds of
// live messages a drill produces, revisit with a real database if the board grows.

const pad = (n: number) => String(Math.max(0, Math.floor(n))).padStart(12, '0');
const OPTS = { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json' } as const;

interface Rec {
  m: Message;
  cursor: string;
  expireAt: number;
}

const enc = (_k: string, v: unknown) => (v instanceof Uint8Array ? { $b: toHex(v) } : v);
const dec = (_k: string, v: unknown) => {
  if (v && typeof v === 'object' && '$b' in v && typeof (v as { $b: unknown }).$b === 'string') {
    return Uint8Array.from(((v as { $b: string }).$b.match(/../g) ?? []).map((h) => Number.parseInt(h, 16)));
  }
  return v;
};

export class BlobBoardStore implements BoardStore {
  /** `root` namespaces every object; tests use a throwaway root. */
  constructor(private root = '', private cap: number = GLOBAL_LIVE_CAP) {}

  private p(path: string) {
    return this.root + path;
  }

  private paths(r: Rec): string[] {
    const { m } = r;
    const out = [`e/${pad(r.expireAt)}-${m.id}`, `i/${r.cursor}`, `a/${toHex(m.publicKey)}/${pad(r.expireAt)}-${m.id}`];
    if (m.tag) out.push(`t/${toHex(m.tag)}/${r.cursor}`, `s/${r.cursor}`);
    else out.push(`u/${pad(99_999_999_999 - m.createdAt)}-${m.drill ? 'd' : 'r'}-${m.id}`);
    return out.map((x) => this.p(x));
  }

  private async listAll(prefix: string): Promise<string[]> {
    const names: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: this.p(prefix), cursor, limit: 1000 });
      for (const b of page.blobs) names.push(b.pathname.slice(this.root.length));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return names.sort();
  }

  private async read(id: string): Promise<Rec | null> {
    const r = await get(this.p(`m/${id}`), { access: 'private', useCache: false });
    if (!r || r.statusCode !== 200) return null;
    return JSON.parse(await new Response(r.stream).text(), dec) as Rec;
  }

  private async readMany(ids: string[]): Promise<Rec[]> {
    return (await Promise.all(ids.map((id) => this.read(id)))).filter((r): r is Rec => r !== null);
  }

  async put(m: Message, now: number): Promise<'stored' | 'duplicate'> {
    try {
      await head(this.p(`m/${m.id}`));
      return 'duplicate';
    } catch (e) {
      if (!(e instanceof BlobNotFoundError)) throw e;
    }
    const rec: Rec = { m, cursor: makeCursor(now, m.id), expireAt: effectiveExpiry(m, now) };
    await Promise.all(this.paths(rec).map((path) => put(path, '1', { ...OPTS, contentType: 'text/plain' })));
    await put(this.p(`m/${m.id}`), JSON.stringify(rec, enc), OPTS);
    return 'stored';
  }

  async byTag(tagHex: string, limit: number): Promise<Message[]> {
    const names = await this.listAll(`t/${tagHex.toLowerCase()}/`);
    const ids = names.slice(0, limit).map((n) => n.slice(n.lastIndexOf('-') + 1));
    return (await this.readMany(ids)).map((r) => r.m);
  }

  async publicByPlace(place: string | null, drillOnly: boolean, now: number, limit: number): Promise<Message[]> {
    const names = (await this.listAll('u/')).filter((n) => !drillOnly || n.split('-')[1] === 'd');
    const out: Message[] = [];
    // Newest first by pathname; read in small batches until `limit` match.
    for (let i = 0; i < names.length && out.length < limit; i += limit) {
      const recs = await this.readMany(names.slice(i, i + limit).map((n) => n.split('-')[2] ?? ''));
      for (const r of recs) {
        if (r.expireAt > now && isPublicEntry(r.m, drillOnly) && (place === null || r.m.place === place) && out.length < limit) out.push(r.m);
      }
    }
    return out;
  }

  async since(cursor: string | null, limit: number): Promise<{ messages: Message[]; cursor: string }> {
    const names = (await this.listAll('s/')).map((n) => n.slice(2)).filter((c) => cursor === null || c > cursor);
    const page = names.slice(0, limit);
    const recs = await this.readMany(page.map((c) => c.slice(c.indexOf('-') + 1)));
    const last = page[page.length - 1];
    return { messages: recs.map((r) => r.m), cursor: last ?? cursor ?? '' };
  }

  async liveCountByAuthor(pubKeyHex: string, now: number): Promise<number> {
    const names = await this.listAll(`a/${pubKeyHex}/`);
    return names.filter((n) => Number.parseInt(n.slice(n.lastIndexOf('/') + 1), 10) > now).length;
  }

  async prune(now: number): Promise<number> {
    const names = await this.listAll('e/');
    let n = 0;
    for (const name of names) {
      const body = name.slice(2);
      if (Number.parseInt(body, 10) > now) break;
      const rec = await this.read(body.slice(body.indexOf('-') + 1));
      const doomed = rec ? [...this.paths(rec), this.p(`m/${rec.m.id}`)] : [this.p(name)];
      // The message record goes first so readers never see an index entry for a half-deleted message.
      await del(doomed.reverse());
      if (rec) n++;
    }
    // Global cap. shortcut: enforced here (at most every 30 s per instance) rather than on every put, so the cap is soft by
    // what the write limits allow in between; move it into put with a counter if that matters.
    const byAge = await this.listAll('i/');
    for (const name of byAge.slice(0, Math.max(0, byAge.length - this.cap))) {
      const cursor = name.slice(2);
      const rec = await this.read(cursor.slice(cursor.indexOf('-') + 1));
      await del(rec ? [...this.paths(rec), this.p(`m/${rec.m.id}`)].reverse() : [this.p(name)]);
      if (rec) n++;
    }
    return n;
  }
}
