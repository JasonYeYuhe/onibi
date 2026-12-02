// Test helper: a `fetch` that runs the real gateway handlers over the in-memory store, so the client is
// tested against the server code instead of against a mock of it. Used by tests only.
import { handleBoard, handleBundle, handlePull, type Deps, type Req, type Res } from '../../api/_lib/handlers';
import { MemoryRateLimiter } from '../../api/_lib/limits';
import { MemoryBoardStore } from '../../api/_lib/store';
import { codec } from '../../api/_lib/wire';
import { createMessage, encodeBundle, identityFromSeed, seal, type Message } from '../core';
import { deriveFamilyKeysForTest } from '../core/seal';
import { kindLookup } from '../kinds/lookup';

export const NOW = 1_800_000_000;
/** Low iteration count so tests stay fast; the app uses the default. */
export const TEST_ITERATIONS = 10;

export function makeServer(env: Record<string, string> = {}) {
  const store = new MemoryBoardStore();
  const deps: Deps = { store, now: NOW, env, limiter: new MemoryRateLimiter(), ...codec };
  const calls: string[] = [];
  const handlers = { '/api/bundle': handleBundle, '/api/board': handleBoard, '/api/pull': handlePull } as const;

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input), 'http://gateway.test');
    calls.push(`${init?.method ?? 'GET'} ${url.pathname}${url.search}`);
    const h = handlers[url.pathname as keyof typeof handlers];
    const body = init?.body ? new Uint8Array(init.body as Uint8Array) : null;
    const req: Req = {
      method: init?.method ?? 'GET',
      query: Object.fromEntries(url.searchParams),
      body,
      ip: '1.1.1.1',
    };
    const res: Res = h ? await h(req, deps) : { status: 404, json: { error: { code: 'nf', message: 'nope' } } };
    return new Response(JSON.stringify(res.json), { status: res.status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;

  return { store, deps, fetch: fetchImpl, calls };
}

export const person = (n: number) => identityFromSeed(new Uint8Array(32).fill(n));

export function publicMessage(n: number, over: { place?: string | null; drill?: boolean; body?: string; name?: string } = {}): Message {
  return createMessage(
    person(n),
    {
      kind: 'notice',
      createdAt: NOW - 60,
      expiresAt: NOW + 3600,
      drill: over.drill ?? true,
      name: over.name ?? 'Aki',
      place: over.place === undefined ? 'School' : over.place,
      tag: null,
      payload: over.body ?? `hello ${n}`,
    },
    kindLookup,
  );
}

export async function sealedMessage(n: number, passphrase: string, text: string, createdAt = NOW - 120): Promise<Message> {
  const keys = await deriveFamilyKeysForTest(passphrase, TEST_ITERATIONS);
  return createMessage(
    person(n),
    {
      kind: 'reply',
      createdAt,
      expiresAt: NOW + 3600,
      drill: false,
      name: `Person${n}`,
      place: null,
      tag: keys.tag,
      payload: await seal(keys, new Uint8Array(12).fill(n), text),
    },
    kindLookup,
  );
}

export const bundleOf = (...messages: Message[]): Uint8Array =>
  encodeBundle({ entries: messages.map((message) => ({ hops: 1, message })) }, kindLookup);
