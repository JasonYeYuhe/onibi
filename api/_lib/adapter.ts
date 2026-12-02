import type { VercelRequest, VercelResponse } from '@vercel/node';
import { codec } from './wire';
import { MAX_BODY_BYTES, type Deps, type Req, type Res } from './handlers';
import { MemoryRateLimiter } from './limits';
import { MemoryBoardStore, type BoardStore } from './store';

// Module-level singletons live as long as the serverless instance.
// shortcut: the memory store and limiter are per instance; BOARD_STORE=blob gives durable storage.
const limiter = new MemoryRateLimiter();
let store: BoardStore | undefined;

async function getStore(): Promise<BoardStore> {
  if (store) return store;
  if (process.env.BOARD_STORE === 'blob') {
    const { BlobBoardStore } = await import('./blobStore');
    store = new BlobBoardStore();
  } else {
    store = new MemoryBoardStore();
  }
  return store;
}

class TooLarge extends Error {}

async function readBody(req: VercelRequest): Promise<Uint8Array | null> {
  if (req.method !== 'POST') return null;
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
    total += buf.length;
    if (total > MAX_BODY_BYTES) throw new TooLarge();
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

/**
 * The leftmost x-forwarded-for entry. Safe on Vercel, which overwrites the header with the real client address;
 * anywhere else the client can set it and so choose its own rate-limit key. Prefer a platform-set header if you move hosts.
 */
function clientIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
  return first || req.socket?.remoteAddress || 'unknown';
}

export function adapt(handler: (req: Req, deps: Deps) => Promise<Res>) {
  return async (req: VercelRequest, res: VercelResponse): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    const declared = Number(req.headers['content-length'] ?? 0);
    let body: Uint8Array | null = null;
    try {
      if (declared > MAX_BODY_BYTES) throw new TooLarge();
      body = await readBody(req);
    } catch (e) {
      if (e instanceof TooLarge) {
        res.status(413).json({ error: { code: 'too_large', message: 'That bundle is too large (64 KiB at most).' } });
        return;
      }
      res.status(400).json({ error: { code: 'bad_request', message: 'The request could not be read.' } });
      return;
    }
    const query: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(req.query)) query[k] = Array.isArray(v) ? v[0] : v;
    try {
      const out = await handler(
        { method: req.method ?? 'GET', query, body, contentLength: declared, ip: clientIp(req) },
        {
          store: await getStore(),
          now: Math.floor(Date.now() / 1000),
          env: process.env,
          limiter,
          ...codec,
        },
      );
      res.status(out.status).json(out.json);
    } catch {
      res.status(500).json({ error: { code: 'internal', message: 'Something went wrong on the board. Try again later.' } });
    }
  };
}
