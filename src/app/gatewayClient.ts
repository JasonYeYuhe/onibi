// Fetch-based client for the gateway (api/bundle, api/board, api/pull). Never throws: every call returns a
// typed result, so the UI can say "offline" kindly and never imply a delivery that did not happen.
// Wire messages travel as base64url of the encoded message; this client hands them back as raw bytes and
// leaves decoding and verification to core (`decodeMessage`).

export type GatewayError =
  /** No network (or the browser says so). Nothing was sent, or the reply never came back. */
  | { kind: 'offline' }
  | { kind: 'timeout' }
  /** The gateway answered with an error. `code` is its short code, `message` its human sentence. */
  | { kind: 'http'; status: number; code: string; message: string }
  /** The gateway answered, but not with something this client understands. */
  | { kind: 'bad-response' };

export type GatewayResult<T> = { ok: true; value: T } | { ok: false; error: GatewayError };

export interface UploadReport {
  accepted: string[];
  duplicate: string[];
  rejected: { id: string | null; reason: string }[];
  dropped: number;
}

export interface BoardPage {
  /** True while the board shows drill notices only (the default). */
  drillOnly: boolean;
  /** Encoded wire messages, newest first. Not yet verified. */
  messages: Uint8Array[];
}

export interface PullPage {
  messages: Uint8Array[];
  /** Cursor to pass next time, or null when the board has nothing yet. */
  cursor: string | null;
}

export interface GatewayClient {
  /** POST an encoded bundle. */
  upload(bytes: Uint8Array): Promise<GatewayResult<UploadReport>>;
  /** Sealed messages for a family tag (32 hex characters, derived locally). */
  byTag(tagHex: string): Promise<GatewayResult<Uint8Array[]>>;
  /** Public notices, optionally for one place. */
  byPlace(place?: string): Promise<GatewayResult<BoardPage>>;
  /** Sealed messages newer than the cursor. */
  pull(cursor: string | null): Promise<GatewayResult<PullPage>>;
}

export interface GatewayClientOptions {
  /** Origin and path prefix, no trailing slash. Empty string means same origin. */
  baseUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** Quick check before any request. `navigator.onLine === false` by default. */
  isOnline?: () => boolean;
}

const fail = <T>(error: GatewayError): GatewayResult<T> => ({ ok: false, error });
const ok = <T>(value: T): GatewayResult<T> => ({ ok: true, value });

const B64URL = /^[A-Za-z0-9_-]*$/;

export function fromBase64Url(s: string): Uint8Array | null {
  if (!B64URL.test(s) || s.length % 4 === 1) return null;
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

function wireList(v: unknown): Uint8Array[] | null {
  if (!isStrings(v)) return null;
  const out: Uint8Array[] = [];
  for (const s of v) {
    const b = fromBase64Url(s);
    if (!b) return null;
    out.push(b);
  }
  return out;
}

function parseReport(j: unknown): UploadReport | null {
  if (!isObj(j) || !isStrings(j.accepted) || !isStrings(j.duplicate) || !Array.isArray(j.rejected)) return null;
  const rejected = j.rejected.filter(isObj).map((r) => ({
    id: typeof r.id === 'string' ? r.id : null,
    reason: typeof r.reason === 'string' ? r.reason : 'unknown',
  }));
  return { accepted: j.accepted, duplicate: j.duplicate, rejected, dropped: typeof j.dropped === 'number' ? j.dropped : 0 };
}

export function createGatewayClient(opts: GatewayClientOptions = {}): GatewayClient {
  const base = opts.baseUrl ?? '';
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const isOnline = opts.isOnline ?? (() => typeof navigator === 'undefined' || navigator.onLine !== false);

  async function request(path: string, init: RequestInit = {}): Promise<GatewayResult<unknown>> {
    if (!isOnline()) return fail({ kind: 'offline' });
    const doFetch = opts.fetch ?? globalThis.fetch.bind(globalThis);
    const ctl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ctl.abort();
    }, timeoutMs);
    try {
      const res = await doFetch(`${base}${path}`, { ...init, signal: ctl.signal, cache: 'no-store' });
      let json: unknown;
      try {
        json = await res.json();
      } catch {
        json = undefined;
      }
      if (!res.ok) {
        const e = isObj(json) && isObj(json.error) ? json.error : {};
        return fail({
          kind: 'http',
          status: res.status,
          code: typeof e.code === 'string' ? e.code : 'unknown',
          message: typeof e.message === 'string' ? e.message : '',
        });
      }
      return json === undefined ? fail({ kind: 'bad-response' }) : ok(json);
    } catch {
      return fail({ kind: timedOut ? 'timeout' : 'offline' });
    } finally {
      clearTimeout(timer);
    }
  }

  const get = (path: string, params: Record<string, string>) => {
    const q = new URLSearchParams(params).toString();
    return request(q ? `${path}?${q}` : path);
  };

  return {
    async upload(bytes) {
      const r = await request('/api/bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: bytes as BodyInit,
      });
      if (!r.ok) return r;
      const report = parseReport(r.value);
      return report ? ok(report) : fail({ kind: 'bad-response' });
    },

    async byTag(tagHex) {
      const r = await get('/api/board', { tag: tagHex });
      if (!r.ok) return r;
      const messages = isObj(r.value) ? wireList(r.value.messages) : null;
      return messages ? ok(messages) : fail({ kind: 'bad-response' });
    },

    async byPlace(place) {
      const r = await get('/api/board', place ? { place } : {});
      if (!r.ok) return r;
      const messages = isObj(r.value) ? wireList(r.value.messages) : null;
      if (!messages || !isObj(r.value)) return fail({ kind: 'bad-response' });
      return ok({ drillOnly: r.value.drillOnly !== false, messages });
    },

    async pull(cursor) {
      const r = await get('/api/pull', cursor ? { since: cursor } : {});
      if (!r.ok) return r;
      const messages = isObj(r.value) ? wireList(r.value.messages) : null;
      if (!messages || !isObj(r.value) || typeof r.value.cursor !== 'string') return fail({ kind: 'bad-response' });
      return ok({ messages, cursor: r.value.cursor === '' ? null : r.value.cursor });
    },
  };
}
