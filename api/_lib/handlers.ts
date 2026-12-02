import type { Message } from '../../src/core/types';
import type { RateLimiter } from './limits';
import { toHex, type BoardStore } from './store';

export const MAX_BODY_BYTES = 64 * 1024;
export const PAGE_SIZE = 50;
export const LIMITS_GW = {
  ipPerMinute: 30,
  authorPerMinute: 20,
  liveMessagesPerAuthor: 50,
} as const;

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
  | { ok: true; entries: { hops: number; message: Message }[]; /** Entries the decoder already dropped as invalid (their IDs are unknown). */ dropped?: number }
  | { ok: false; reason: string };

export interface Deps {
  store: BoardStore;
  /** Unix seconds. */
  now: number;
  env: Record<string, string | undefined>;
  limiter: RateLimiter;
  /** Injected core codec (see wire.ts). Must not trust anything the client claims. */
  decodeBundle(bytes: Uint8Array): DecodeResult;
  /** Core verification: signature, id, size, time, kind. */
  verifyMessage(m: Message, now: number): { ok: true } | { ok: false; reason: string };
  encodeMessage(m: Message): Uint8Array;
}

const err = (status: number, code: string, message: string): Res => ({ status, json: { error: { code, message } } });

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
  if (!deps.limiter.hit(`ip:${req.ip}`, LIMITS_GW.ipPerMinute, 60, deps.now)) {
    return err(429, 'rate_limited', 'Too many uploads from this connection. Wait a minute and try again.');
  }

  let decoded: DecodeResult;
  try {
    decoded = deps.decodeBundle(req.body);
  } catch {
    decoded = { ok: false, reason: 'decode' };
  }
  if (!decoded.ok) return err(400, 'bad_bundle', `That bundle could not be read (${decoded.reason}).`);

  const accepted: string[] = [];
  const duplicate: string[] = [];
  const rejected: { id: string | null; reason: string }[] = [];

  try {
    await deps.store.prune(deps.now);
    for (const { message } of decoded.entries) {
      let v: ReturnType<Deps['verifyMessage']>;
      try {
        v = deps.verifyMessage(message, deps.now);
      } catch {
        v = { ok: false, reason: 'format' };
      }
      if (!v.ok) {
        rejected.push({ id: typeof message?.id === 'string' ? message.id : null, reason: v.reason });
        continue;
      }
      if (message.expiresAt <= deps.now) {
        rejected.push({ id: message.id, reason: 'expired' });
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
  const { tag, place } = req.query;
  try {
    await deps.store.prune(deps.now);
    if (tag !== undefined) {
      if (!HEX32.test(tag)) return err(400, 'bad_tag', 'A tag is 32 hexadecimal characters.');
      const found = await deps.store.byTag(tag.toLowerCase(), PAGE_SIZE);
      // Defence in depth: a tag lookup only ever returns sealed messages.
      return { status: 200, json: { messages: wireList(found.filter((m) => m.tag !== null && deps.now < m.expiresAt), deps) } };
    }
    if (place !== undefined && utf8.encode(place).length > 48) return err(400, 'bad_place', 'That place name is too long.');
    const drillOnly = deps.env.BOARD_PUBLIC_REAL !== '1';
    const found = await deps.store.publicByPlace(place ?? null, drillOnly, deps.now, PAGE_SIZE);
    const shown = found.filter((m) => m.tag === null && (!drillOnly || m.drill) && deps.now < m.expiresAt);
    return { status: 200, json: { drillOnly, messages: wireList(shown, deps) } };
  } catch {
    return err(503, 'store_unavailable', 'The board could not be read just now. Try again later.');
  }
}

export async function handlePull(req: Req, deps: Deps): Promise<Res> {
  if (req.method !== 'GET') return err(405, 'method', 'Use GET for pull.');
  const since = req.query.since;
  if (since !== undefined && (since.length > 128 || !/^[0-9a-f-]*$/.test(since))) {
    return err(400, 'bad_cursor', 'That cursor is not valid.');
  }
  try {
    await deps.store.prune(deps.now);
    const { messages, cursor } = await deps.store.since(since ? since : null, PAGE_SIZE);
    const live = messages.filter((m) => m.tag !== null && deps.now < m.expiresAt);
    return { status: 200, json: { messages: wireList(live, deps), cursor } };
  } catch {
    return err(503, 'store_unavailable', 'The board could not be read just now. Try again later.');
  }
}
