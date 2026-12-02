import { MAX_SKEW_SECONDS } from '../../src/core/message';
import type { Message } from '../../src/core/types';
import type { RateLimiter } from './limits';
import { isPublicEntry, toHex, type BoardStore } from './store';

export const MAX_BODY_BYTES = 64 * 1024;
export const PAGE_SIZE = 50;
export const LIMITS_GW = {
  /** Upload requests per IP per minute. */
  ipRequestsPerMinute: 30,
  /** Messages per IP per minute, charged once per message however the bundles are cut. */
  ipPerMinute: 120,
  /** Entries looked at in one upload; the rest are rejected as `upload_cap`. */
  entriesPerUpload: 64,
  /** GET requests per IP per minute. */
  readsPerMinute: 120,
  authorPerMinute: 20,
  liveMessagesPerAuthor: 50,
} as const;

/** The expired-message sweep lists the whole store, so it runs at most this often per instance. */
export const PRUNE_INTERVAL_SECONDS = 30;

export interface Req {
  method: string;
  query: Record<string, string | undefined>;
  /** Raw body bytes, or null when none. */
  body: Uint8Array | null;
  /** Declared Content-Length, if any; checked before the body is looked at. */
  contentLength?: number;
  ip: string;
}

export interface Res {
  status: number;
  json: unknown;
}

export type DecodeResult =
  | {
      ok: true;
      entries: { hops: number; message: Message }[];
      /** True when the decoder already verified every message (signature, id, size, time, kind); the handler then skips its own verification. */
      verified?: boolean;
      /** Entries the decoder already dropped as invalid (their IDs are unknown). */
      dropped?: number;
    }
  | { ok: false; reason: string };

export interface Deps {
  store: BoardStore;
  /** Unix seconds. */
  now: number;
  env: Record<string, string | undefined>;
  limiter: RateLimiter;
  /** Injected core codec (see wire.ts). Must not trust anything the client claims. */
  decodeBundle(bytes: Uint8Array, now: number, maxEntries: number): DecodeResult;
  /** Longest lifetime of a kind in seconds, or undefined for an unknown kind. */
  maxLifetimeSeconds(kind: string): number | undefined;
  /** Core verification: signature, id, size, time, kind. Only used when the decoder did not verify. */
  verifyMessage(m: Message, now: number): { ok: true } | { ok: false; reason: string };
  encodeMessage(m: Message): Uint8Array;
}

const err = (status: number, code: string, message: string): Res => ({ status, json: { error: { code, message } } });

const lastPrune = new WeakMap<BoardStore, number>();

/** Prune, but at most once per PRUNE_INTERVAL_SECONDS per store (and so per instance). */
async function pruneThrottled(deps: Deps): Promise<void> {
  const last = lastPrune.get(deps.store);
  if (last !== undefined && deps.now >= last && deps.now - last < PRUNE_INTERVAL_SECONDS) return;
  lastPrune.set(deps.store, deps.now);
  await deps.store.prune(deps.now);
}

const readLimited = (req: Req, deps: Deps): Res | null =>
  deps.limiter.hit(`ipread:${req.ip}`, LIMITS_GW.readsPerMinute, 60, deps.now)
    ? null
    : err(429, 'rate_limited', 'Too many requests from this connection. Wait a minute and try again.');

const HEX32 = /^[0-9a-fA-F]{32}$/;
const utf8 = new TextEncoder();

function wireList(messages: Message[], deps: Deps): string[] {
  return messages.map((m) => Buffer.from(deps.encodeMessage(m)).toString('base64url'));
}

export async function handleBundle(req: Req, deps: Deps): Promise<Res> {
  if (req.method !== 'POST') return err(405, 'method', 'Use POST for bundles.');
  if (deps.env.BOARD_READ_ONLY === '1') return err(503, 'read_only', 'The board is read-only right now. Try again later.');
  // Size is checked before anything is parsed.
  if ((req.contentLength ?? 0) > MAX_BODY_BYTES || (req.body?.length ?? 0) > MAX_BODY_BYTES) {
    return err(413, 'too_large', 'That bundle is too large (64 KiB at most).');
  }
  if (!req.body || req.body.length === 0) return err(400, 'empty', 'The request had no bundle in it.');
  if (!deps.limiter.hit(`ipreq:${req.ip}`, LIMITS_GW.ipRequestsPerMinute, 60, deps.now)) {
    return err(429, 'rate_limited', 'Too many uploads from this connection. Wait a minute and try again.');
  }

  let decoded: DecodeResult;
  try {
    decoded = deps.decodeBundle(req.body, deps.now, LIMITS_GW.entriesPerUpload);
  } catch {
    decoded = { ok: false, reason: 'decode' };
  }
  if (!decoded.ok) return err(400, 'bad_bundle', `That bundle could not be read (${decoded.reason}).`);

  const accepted: string[] = [];
  const duplicate: string[] = [];
  const rejected: { id: string | null; reason: string }[] = [];

  try {
    await pruneThrottled(deps);
    const entries = decoded.entries.slice(0, LIMITS_GW.entriesPerUpload);
    for (const { message } of decoded.entries.slice(LIMITS_GW.entriesPerUpload)) {
      rejected.push({ id: typeof message?.id === 'string' ? message.id : null, reason: 'upload_cap' });
    }
    for (const { message } of entries) {
      const id = typeof message?.id === 'string' ? message.id : null;
      // One IP charge per message, before any work is done on it.
      if (!deps.limiter.hit(`ip:${req.ip}`, LIMITS_GW.ipPerMinute, 60, deps.now)) {
        rejected.push({ id, reason: 'rate_limited' });
        continue;
      }
      if (!decoded.verified) {
        let v: ReturnType<Deps['verifyMessage']>;
        try {
          v = deps.verifyMessage(message, deps.now);
        } catch {
          v = { ok: false, reason: 'format' };
        }
        if (!v.ok) {
          rejected.push({ id, reason: v.reason });
          continue;
        }
      }
      // Gateway-specific rules (the core rules ran in the decoder).
      if (message.expiresAt <= deps.now) {
        rejected.push({ id: message.id, reason: 'expired' });
        continue;
      }
      if (message.createdAt > deps.now + MAX_SKEW_SECONDS) {
        rejected.push({ id: message.id, reason: 'future' });
        continue;
      }
      const maxLife = deps.maxLifetimeSeconds(message.kind);
      if (maxLife === undefined || message.expiresAt > deps.now + maxLife) {
        rejected.push({ id: message.id, reason: maxLife === undefined ? 'kind' : 'lifetime' });
        continue;
      }
      const author = toHex(message.publicKey);
      if (!deps.limiter.hit(`author:${author}`, LIMITS_GW.authorPerMinute, 60, deps.now)) {
        rejected.push({ id: message.id, reason: 'rate_limited' });
        continue;
      }
      if ((await deps.store.liveCountByAuthor(author, deps.now)) >= LIMITS_GW.liveMessagesPerAuthor) {
        rejected.push({ id: message.id, reason: 'author_cap' });
        continue;
      }
      ((await deps.store.put(message, deps.now)) === 'stored' ? accepted : duplicate).push(message.id);
    }
  } catch {
    return err(503, 'store_unavailable', 'The board could not save messages just now. Try again later.');
  }
  return { status: 200, json: { accepted, duplicate, rejected, dropped: decoded.dropped ?? 0 } };
}

export async function handleBoard(req: Req, deps: Deps): Promise<Res> {
  if (req.method !== 'GET') return err(405, 'method', 'Use GET for the board.');
  const limited = readLimited(req, deps);
  if (limited) return limited;
  const { tag, place } = req.query;
  try {
    await pruneThrottled(deps);
    if (tag !== undefined) {
      if (!HEX32.test(tag)) return err(400, 'bad_tag', 'A tag is 32 hexadecimal characters.');
      const found = await deps.store.byTag(tag.toLowerCase(), PAGE_SIZE);
      // Defence in depth: a tag lookup only ever returns sealed messages.
      return { status: 200, json: { messages: wireList(found.filter((m) => m.tag !== null && deps.now < m.expiresAt), deps) } };
    }
    if (place !== undefined && utf8.encode(place).length > 48) return err(400, 'bad_place', 'That place name is too long.');
    const drillOnly = deps.env.BOARD_PUBLIC_REAL !== '1';
    const found = await deps.store.publicByPlace(place ?? null, drillOnly, deps.now, PAGE_SIZE);
    const shown = found.filter((m) => isPublicEntry(m, drillOnly) && deps.now < m.expiresAt);
    return { status: 200, json: { drillOnly, messages: wireList(shown, deps) } };
  } catch {
    return err(503, 'store_unavailable', 'The board could not be read just now. Try again later.');
  }
}

export async function handlePull(req: Req, deps: Deps): Promise<Res> {
  if (req.method !== 'GET') return err(405, 'method', 'Use GET for pull.');
  const limited = readLimited(req, deps);
  if (limited) return limited;
  const since = req.query.since;
  if (since !== undefined && (since.length > 128 || !/^[0-9a-f-]*$/.test(since))) {
    return err(400, 'bad_cursor', 'That cursor is not valid.');
  }
  try {
    await pruneThrottled(deps);
    const { messages, cursor } = await deps.store.since(since ? since : null, PAGE_SIZE);
    const live = messages.filter((m) => m.tag !== null && deps.now < m.expiresAt);
    return { status: 200, json: { messages: wireList(live, deps), cursor } };
  } catch {
    return err(503, 'store_unavailable', 'The board could not be read just now. Try again later.');
  }
}
