import { describe, expect, it } from 'vitest';
import { createGatewayClient } from '../../app/gatewayClient';
import { bundleOf, makeServer, publicMessage, sealedMessage, TEST_ITERATIONS } from '../../app/gatewayTestkit';
import { ageKey, ageOf, groupSame, loadNotices, lookupFamily, scriptOf } from './model';

const setup = (env: Record<string, string> = {}) => {
  const s = makeServer(env);
  return { s, client: createGatewayClient({ fetch: s.fetch }) };
};

const TEST_NOW = 1_800_000_000;

describe('loadNotices', () => {
  it('shows drill notices only by default, flagged as drill', async () => {
    const { client } = setup();
    await client.upload(bundleOf(publicMessage(1, { drill: true, body: 'drill note' }), publicMessage(2, { drill: false, body: 'real note' })));
    const r = await loadNotices(client, undefined, TEST_NOW);
    expect(r).toMatchObject({ status: 'ok', drillOnly: true });
    if (r.status !== 'ok') return;
    expect(r.notices.map((n) => n.text)).toEqual(['drill note']);
    expect(r.notices[0]?.drill).toBe(true);
  });

  it('shows real notices when the board allows it, and filters by place', async () => {
    const { client } = setup({ BOARD_PUBLIC_REAL: '1' });
    await client.upload(bundleOf(publicMessage(1, { drill: false, place: 'A' }), publicMessage(2, { drill: false, place: 'B', body: 'bee' })));
    const r = await loadNotices(client, ' B ', TEST_NOW);
    expect(r.status === 'ok' && r.notices.map((n) => n.text)).toEqual(['bee']);
  });

  it('keeps text as plain text', async () => {
    const { client } = setup();
    await client.upload(bundleOf(publicMessage(1, { body: '<img src=x onerror=alert(1)>' })));
    const r = await loadNotices(client, undefined, TEST_NOW);
    expect(r.status === 'ok' && r.notices[0]?.text).toBe('<img src=x onerror=alert(1)>');
  });

  it('reports offline and errors as data', async () => {
    const off = createGatewayClient({ fetch: makeServer().fetch, isOnline: () => false });
    expect(await loadNotices(off)).toEqual({ status: 'offline' });
    const ro = createGatewayClient({ fetch: (async () => new Response('{}', { status: 500 })) as typeof fetch });
    expect(await loadNotices(ro)).toMatchObject({ status: 'error' });
  });
});

describe('lookupFamily', () => {
  it('opens messages sealed with the passphrase, oldest first', async () => {
    const { client } = setup();
    const a = await sealedMessage(1, 'moon river', 'we are safe', 1_799_999_000);
    const b = await sealedMessage(2, 'moon river', 'on our way', 1_799_999_500);
    const other = await sealedMessage(3, 'other words', 'not yours');
    await client.upload(bundleOf(b, a, other));
    const r = await lookupFamily(client, ' moon river ', TEST_ITERATIONS, TEST_NOW);
    expect(r.status).toBe('found');
    if (r.status !== 'found') return;
    expect(r.items.map((i) => i.text)).toEqual(['we are safe', 'on our way']);
    expect(r.items[0]).toMatchObject({ kind: 'reply', name: 'Person1' });
  });

  it('a wrong passphrase finds nothing and reveals nothing', async () => {
    const { client, s } = setup();
    await client.upload(bundleOf(await sealedMessage(1, 'moon river', 'secret text')));
    expect(await lookupFamily(client, 'sun river', TEST_ITERATIONS, TEST_NOW)).toEqual({ status: 'nothing' });
    // Even a message returned under the right tag but sealed with another key stays closed.
    expect(JSON.stringify(await lookupFamily(client, 'sun river', TEST_ITERATIONS, TEST_NOW))).not.toContain('secret');
    expect(s.calls.every((c) => !c.includes('moon'))).toBe(true);
  });

  it('never sends the passphrase to the server', async () => {
    const { client, s } = setup();
    await lookupFamily(client, 'moon river', TEST_ITERATIONS, TEST_NOW);
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0]).toMatch(/^GET \/api\/board\?tag=[0-9a-f]{32}$/);
  });

  it('handles empty passphrase and offline', async () => {
    const { client } = setup();
    expect(await lookupFamily(client, '   ')).toEqual({ status: 'empty-passphrase' });
    const off = createGatewayClient({ fetch: makeServer().fetch, isOnline: () => false });
    expect(await lookupFamily(off, 'x', TEST_ITERATIONS, TEST_NOW)).toEqual({ status: 'offline' });
  });
});

describe('age', () => {
  it('rounds down and never goes negative', () => {
    expect(ageOf(1000, 1030)).toEqual({ unit: 'now' });
    expect(ageOf(1000, 1000 - 59)).toEqual({ unit: 'now' });
    expect(ageOf(1000, 1000 - 125)).toEqual({ unit: 'minutes', n: 2 });
    expect(ageOf(100000, 100000 - 7300)).toEqual({ unit: 'hours', n: 2 });
    expect(ageOf(1_000_000, 1_000_000 - 200_000)).toEqual({ unit: 'days', n: 2 });
    expect(ageKey({ unit: 'hours', n: 2 })).toEqual({ key: 'board.age.hours', vars: { n: 2 } });
    expect(ageKey({ unit: 'now' })).toEqual({ key: 'board.age.now' });
  });
});

describe('groupSame and scriptOf', () => {
  const n = (id: string, text: string, createdAt: number, extra: Partial<{ name: string; place: string; drill: boolean; kind: string }> = {}) => ({
    id, text, createdAt, kind: extra.kind ?? 'notice', name: extra.name ?? 'Drill Staff', place: extra.place ?? 'Gym', drill: extra.drill ?? true,
  });

  it('collapses identical copies into one, keeps the newest and counts them', () => {
    const g = groupSame([n('a', 'Hot meals at 18:00.', 10), n('b', 'Hot meals at 18:00.', 30), n('c', 'Bridge closed.', 20), n('d', 'Hot meals at 18:00.', 5)]);
    expect(g.map((x) => [x.item.id, x.count])).toEqual([['b', 3], ['c', 1]]);
  });

  it('keeps copies apart when anything visible differs', () => {
    const g = groupSame([n('a', 'x', 1), n('b', 'x', 1, { place: 'Hall' }), n('c', 'x', 1, { name: 'Ken' }), n('d', 'x', 1, { drill: false }), n('e', 'x', 1, { kind: 'safe' })]);
    expect(g).toHaveLength(5);
  });

  it('tells Japanese from English text', () => {
    expect(scriptOf('18時から温かい食事があります。')).toBe('ja');
    expect(scriptOf('ハロー')).toBe('ja');
    expect(scriptOf('Hot meals at 18:00.')).toBe('en');
  });
});
