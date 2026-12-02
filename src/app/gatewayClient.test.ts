import { describe, expect, it } from 'vitest';
import { decodeMessage, toHex } from '../core';
import { kindLookup } from '../kinds/lookup';
import { createGatewayClient, fromBase64Url } from './gatewayClient';
import { bundleOf, makeServer, publicMessage, sealedMessage } from './gatewayTestkit';

const ids = (bytes: Uint8Array[]) =>
  bytes.map((b) => {
    const r = decodeMessage(b, kindLookup);
    if (!r.ok) throw new Error('bad wire message');
    return r.message.id;
  });

describe('gateway client against the real handlers', () => {
  it('uploads a bundle and reads it back from the board', async () => {
    const s = makeServer();
    const c = createGatewayClient({ fetch: s.fetch });
    const m = publicMessage(1);
    const up = await c.upload(bundleOf(m));
    expect(up).toEqual({ ok: true, value: { accepted: [m.id], duplicate: [], rejected: [], dropped: 0 } });
    const again = await c.upload(bundleOf(m));
    expect(again.ok && again.value.duplicate).toEqual([m.id]);
    const board = await c.byPlace();
    expect(board.ok && board.value.drillOnly).toBe(true);
    expect(board.ok && ids(board.value.messages)).toEqual([m.id]);
  });

  it('filters the board by place', async () => {
    const s = makeServer();
    const c = createGatewayClient({ fetch: s.fetch });
    const a = publicMessage(1, { place: 'School' });
    const b = publicMessage(2, { place: 'Harbour' });
    await c.upload(bundleOf(a, b));
    const r = await c.byPlace('Harbour');
    expect(r.ok && ids(r.value.messages)).toEqual([b.id]);
  });

  it('looks up sealed messages by tag and pulls them with a cursor', async () => {
    const s = makeServer();
    const c = createGatewayClient({ fetch: s.fetch });
    const m = await sealedMessage(3, 'moon river', 'we are safe');
    await c.upload(bundleOf(m));
    const tag = toHex(m.tag as Uint8Array);
    const byTag = await c.byTag(tag);
    expect(byTag.ok && ids(byTag.value)).toEqual([m.id]);
    const none = await c.byTag('00'.repeat(16));
    expect(none).toEqual({ ok: true, value: [] });

    const p = await c.pull(null);
    expect(p.ok && ids(p.value.messages)).toEqual([m.id]);
    const cursor = p.ok ? p.value.cursor : null;
    expect(cursor).toBeTruthy();
    const next = await c.pull(cursor);
    expect(next).toEqual({ ok: true, value: { messages: [], cursor } });
  });

  it('pull on an empty board gives a null cursor', async () => {
    const c = createGatewayClient({ fetch: makeServer().fetch });
    expect(await c.pull(null)).toEqual({ ok: true, value: { messages: [], cursor: null } });
  });

  it('turns server errors into typed http errors', async () => {
    const c = createGatewayClient({ fetch: makeServer().fetch });
    const bad = await c.byTag('not-hex');
    expect(bad).toMatchObject({ ok: false, error: { kind: 'http', status: 400, code: 'bad_tag' } });
    const junk = await c.upload(new Uint8Array([0xff, 1, 2]));
    expect(junk).toMatchObject({ ok: false, error: { kind: 'http', status: 400, code: 'bad_bundle' } });
    const ro = createGatewayClient({ fetch: makeServer({ BOARD_READ_ONLY: '1' }).fetch });
    expect(await ro.upload(bundleOf(publicMessage(1)))).toMatchObject({ ok: false, error: { status: 503, code: 'read_only' } });
  });

  it('gets a typed 413 for an oversized bundle', async () => {
    const c = createGatewayClient({ fetch: makeServer().fetch });
    const big = await c.upload(new Uint8Array(70 * 1024));
    expect(big).toMatchObject({ ok: false, error: { kind: 'http', status: 413, code: 'too_large' } });
  });

  it('never throws: network failure is a typed offline result', async () => {
    const boom = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    const c = createGatewayClient({ fetch: boom });
    expect(await c.byPlace()).toEqual({ ok: false, error: { kind: 'offline' } });
    expect(await c.upload(new Uint8Array([1]))).toEqual({ ok: false, error: { kind: 'offline' } });
    expect(await c.pull(null)).toEqual({ ok: false, error: { kind: 'offline' } });
    expect(await c.byTag('00'.repeat(16))).toEqual({ ok: false, error: { kind: 'offline' } });
  });

  it('does not touch the network when the browser says it is offline', async () => {
    const s = makeServer();
    const c = createGatewayClient({ fetch: s.fetch, isOnline: () => false });
    expect(await c.byPlace()).toEqual({ ok: false, error: { kind: 'offline' } });
    expect(s.calls).toEqual([]);
  });

  it('times out a request that never answers', async () => {
    const hang = ((_u: unknown, init?: RequestInit) =>
      new Promise((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))) as typeof fetch;
    const c = createGatewayClient({ fetch: hang, timeoutMs: 20 });
    expect(await c.byPlace()).toEqual({ ok: false, error: { kind: 'timeout' } });
  });

  it('treats unexpected bodies as bad-response', async () => {
    const reply = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
    expect(await createGatewayClient({ fetch: reply({ nope: 1 }) }).byPlace()).toEqual({ ok: false, error: { kind: 'bad-response' } });
    expect(await createGatewayClient({ fetch: reply({ messages: ['***'] }) }).byTag('0'.repeat(32))).toEqual({ ok: false, error: { kind: 'bad-response' } });
    const html = (async () => new Response('<html>', { status: 502 })) as typeof fetch;
    expect(await createGatewayClient({ fetch: html }).pull(null)).toMatchObject({ ok: false, error: { kind: 'http', status: 502, code: 'unknown' } });
  });

  it('uses the base URL', async () => {
    const s = makeServer();
    await createGatewayClient({ fetch: s.fetch, baseUrl: 'https://example.test' }).byPlace('A B');
    expect(s.calls).toEqual(['GET /api/board?place=A+B']);
  });
});

describe('fromBase64Url', () => {
  it('decodes unpadded base64url and rejects junk', () => {
    expect(fromBase64Url('_-8')).toEqual(new Uint8Array([0xff, 0xef]));
    expect(fromBase64Url('')).toEqual(new Uint8Array());
    expect(fromBase64Url('a+b')).toBeNull();
    expect(fromBase64Url('abcde')).toBeNull();
  });
});
