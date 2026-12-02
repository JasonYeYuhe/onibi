# Gateway and board — design

```ts
interface BoardStore {
  put(m: Message, now: number): Promise<'stored' | 'duplicate'>;
  byTag(tagHex: string, limit: number): Promise<Message[]>;
  publicByPlace(place: string | null, drillOnly: boolean, now: number, limit: number): Promise<Message[]>;
  since(cursor: string | null, limit: number): Promise<{ messages: Message[]; cursor: string }>;
  liveCountByAuthor(pubKeyHex: string, now: number): Promise<number>;
  prune(now: number): Promise<number>;
}
```
- `api/_lib/handlers.ts` holds pure handler functions `(req: {method, query, body}, deps: {store, now, env, limiter}) → {status, json}`. `api/bundle.ts`, `api/board.ts`, `api/pull.ts` are thin Vercel adapters. This keeps tests free of HTTP.
- Rate limiter: fixed-window counters behind an interface (memory implementation; best effort per instance on serverless, stated in the README).
- Cursor: `${createdAtOrIngestSeconds}-${id}` ordered lexicographically, opaque to clients.
- Durable store: spike Vercel Blob (one JSON object per message under `m/<id>`, index objects per tag and per day). If it needs a browser step, park it and ship with the memory store plus a clear banner.

## Correctness properties
- G1 The gateway rejects a bundle containing any message that fails core verification and still stores the valid ones; the answer lists each rejection.
- G2 `byTag` returns exactly the sealed messages with that tag; no unsealed message ever appears in a tag response.
- G3 A non-drill public message never appears on the default board; outside drill mode only unsealed notices appear.
- G4 After `prune(now)`, no expired message is returned by any query.
- G5 Per-author cap holds under concurrent puts (sequential model in tests).
- G6 Oversized body, malformed CBOR, and truncated deflate give 4xx, never 5xx.
