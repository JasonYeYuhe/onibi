import { describe, expect, it } from 'vitest';
import type { Lantern } from './engine.types';
import { createGatewayClient } from './gatewayClient';
import { bundleOf, makeServer, publicMessage, sealedMessage } from './gatewayTestkit';
import { catalogs } from '../i18n';
import { AutoSync, reportMessage, syncLantern, syncMessage } from './sync';

/** Just the parts of a Lantern that sync touches. */
function fakeLantern(pendingIds: { bytes: Uint8Array; ids: string[] } | null, cursor: string | null = null) {
  const state = { pending: pendingIds, cursor, delivered: [] as string[], pulled: [] as Uint8Array[], marks: 0 };
  const lantern = {
    pendingUpload: () => state.pending,
    markDelivered: async (ids: string[]) => {
      state.delivered.push(...ids);
      state.marks++;
    },
    pullCursor: () => state.cursor,
    ingestPulled: async (msgs: Uint8Array[], c: string | null) => {
      state.pulled.push(...msgs);
      state.cursor = c;
      return msgs.length;
    },
  } as unknown as Lantern;
  return { lantern, state };
}

describe('syncLantern', () => {
  it('uploads, marks only acknowledged ids as delivered, then pulls replies', async () => {
    const s = makeServer();
    const client = createGatewayClient({ fetch: s.fetch });
    const mine = publicMessage(1);
    const reply = await sealedMessage(2, 'pass', 'hi');
    await client.upload(bundleOf(reply));
    const { lantern, state } = fakeLantern({ bytes: bundleOf(mine), ids: [mine.id, 'f'.repeat(32)] });

    const r = await syncLantern(lantern, client);
    expect(r).toEqual({ state: 'ok', delivered: 1, received: 1 });
    expect(state.delivered).toEqual([mine.id]);
    expect(state.pulled).toHaveLength(1);
    expect(state.cursor).toBeTruthy();
  });

  it('counts a duplicate as delivered (the gateway already has it)', async () => {
    const s = makeServer();
    const client = createGatewayClient({ fetch: s.fetch });
    const m = publicMessage(1);
    await client.upload(bundleOf(m));
    const { lantern, state } = fakeLantern({ bytes: bundleOf(m), ids: [m.id] });
    expect(await syncLantern(lantern, client)).toEqual({ state: 'ok', delivered: 1, received: 0 });
    expect(state.delivered).toEqual([m.id]);
  });

  it('does not mark anything delivered when the gateway rejects it', async () => {
    const s = makeServer({ BOARD_READ_ONLY: '1' });
    const m = publicMessage(1);
    const { lantern, state } = fakeLantern({ bytes: bundleOf(m), ids: [m.id] });
    const r = await syncLantern(lantern, createGatewayClient({ fetch: s.fetch }));
    expect(r).toMatchObject({ state: 'error', error: { status: 503 }, delivered: 0 });
    expect(state.marks).toBe(0);
  });

  it('is offline, and marks nothing, when the network is down', async () => {
    const m = publicMessage(1);
    const { lantern, state } = fakeLantern({ bytes: bundleOf(m), ids: [m.id] });
    const client = createGatewayClient({ fetch: makeServer().fetch, isOnline: () => false });
    expect(await syncLantern(lantern, client)).toEqual({ state: 'offline' });
    expect(state.marks).toBe(0);
  });

  it('keeps what was delivered when the pull then fails', async () => {
    const s = makeServer();
    const m = publicMessage(1);
    const real = createGatewayClient({ fetch: s.fetch });
    const flaky = { ...real, pull: async () => ({ ok: false as const, error: { kind: 'offline' as const } }) };
    const { lantern, state } = fakeLantern({ bytes: bundleOf(m), ids: [m.id] });
    expect(await syncLantern(lantern, flaky)).toMatchObject({ state: 'error', delivered: 1, received: 0 });
    expect(state.delivered).toEqual([m.id]);
  });

  it('pulls several pages and resumes from the stored cursor', async () => {
    const s = makeServer();
    const client = createGatewayClient({ fetch: s.fetch });
    const many = await Promise.all(Array.from({ length: 55 }, (_, i) => sealedMessage(i + 1, 'pass', `m${i}`)));
    await client.upload(bundleOf(...many.slice(0, 28)));
    await client.upload(bundleOf(...many.slice(28)));
    const { lantern, state } = fakeLantern(null);
    expect(await syncLantern(lantern, client)).toEqual({ state: 'ok', delivered: 0, received: 55 });
    expect(await syncLantern(lantern, client)).toEqual({ state: 'ok', delivered: 0, received: 0 });
    expect(state.pulled).toHaveLength(55);
  });
});

describe('syncMessage', () => {
  it('maps statuses to keys', () => {
    expect(syncMessage({ state: 'offline' }).key).toBe('sync.offline');
    expect(syncMessage({ state: 'ok', delivered: 3, received: 0 })).toEqual({ key: 'sync.delivered', vars: { n: 3 } });
    expect(syncMessage({ state: 'ok', delivered: 0, received: 2 })).toEqual({ key: 'sync.received', vars: { n: 2 } });
    expect(syncMessage({ state: 'ok', delivered: 1, received: 0 }).key).toBe('sync.delivered.one');
    expect(syncMessage({ state: 'ok', delivered: 0, received: 1 }).key).toBe('sync.received.one');
    expect(syncMessage({ state: 'ok', delivered: 0, received: 0 }).key).toBe('sync.nothing');
    expect(syncMessage({ state: 'ok', delivered: 1, received: 1 }).key).toBe('sync.both');
    expect(syncMessage({ state: 'error', error: { kind: 'bad-response' }, delivered: 0, received: 0 }).key).toBe('sync.error');
  });
});

describe('reportMessage and AutoSync report', () => {
  it('words a report as delivered and picked up, never as replies', () => {
    expect(reportMessage({ delivered: 1, pickedUp: 0, at: 0 }).key).toBe('sync.delivered.one');
    expect(reportMessage({ delivered: 0, pickedUp: 2, at: 0 })).toEqual({ key: 'sync.received', vars: { n: 2 } });
    expect(reportMessage({ delivered: 2, pickedUp: 3, at: 0 }).key).toBe('sync.both');
    expect(catalogs.en['sync.received']).toMatch(/sealed messages for other families, to carry on/);
    expect(catalogs.en['sync.received']).not.toMatch(/repl/i);
  });

  it('keeps a report only after a sync that changed something', async () => {
    const s = makeServer();
    const client = createGatewayClient({ fetch: s.fetch });
    const { lantern } = fakeLantern(null);
    const auto = new AutoSync({ lantern, client, now: () => 1234 });
    await auto.syncNow();
    expect(auto.getReport()).toBeNull();
    await client.upload(bundleOf(await sealedMessage(1, 'pass', 'hi')));
    await auto.syncNow();
    expect(auto.getReport()).toEqual({ delivered: 0, pickedUp: 1, at: 1234 });
    await auto.syncNow();
    expect(auto.getReport()?.pickedUp).toBe(1);
  });
});

describe('syncMessage keys', () => {
  it('all exist in both languages', () => {
    const e = { kind: 'bad-response' as const };
    const all = [
      { state: 'idle' }, { state: 'syncing' }, { state: 'offline' },
      { state: 'error', error: e, delivered: 0, received: 0 }, { state: 'error', error: { kind: 'offline' }, delivered: 1, received: 0 },
      { state: 'ok', delivered: 0, received: 0 }, { state: 'ok', delivered: 1, received: 0 }, { state: 'ok', delivered: 2, received: 0 },
      { state: 'ok', delivered: 0, received: 1 }, { state: 'ok', delivered: 0, received: 3 }, { state: 'ok', delivered: 1, received: 1 },
    ] as const;
    for (const s of all) for (const l of ['en', 'ja'] as const) expect(catalogs[l][syncMessage(s).key]).toBeTruthy();
  });
});

describe('AutoSync', () => {
  function rig(visible = true) {
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), { visibilityState: visible ? 'visible' : 'hidden' }) as unknown as Document;
    let tick: (() => void) | null = null;
    let cleared = false;
    const timers = {
      setInterval: (fn: () => void) => ((tick = fn), 1),
      clearInterval: () => {
        cleared = true;
      },
    };
    let pulls = 0;
    const client = { ...createGatewayClient({ fetch: makeServer().fetch }), pull: async () => (pulls++, { ok: true as const, value: { messages: [], cursor: null } }) };
    const { lantern } = fakeLantern(null);
    const auto = new AutoSync({ lantern, client, win, doc, timers });
    return { win, doc, auto, tick: () => tick?.(), pulls: () => pulls, cleared: () => cleared, setVisible: (v: boolean) => ((doc as { visibilityState: string }).visibilityState = v ? 'visible' : 'hidden') };
  }
  const settle = () => new Promise((r) => setTimeout(r, 0));

  it('syncs on start, on online, and on the interval while visible', async () => {
    const t = rig();
    t.auto.start();
    await settle();
    expect(t.pulls()).toBe(1);
    expect(t.auto.getStatus()).toEqual({ state: 'ok', delivered: 0, received: 0 });
    t.win.dispatchEvent(new Event('online'));
    await settle();
    expect(t.pulls()).toBe(2);
    t.tick();
    await settle();
    expect(t.pulls()).toBe(3);
  });

  it('skips the interval while hidden and syncs when the page returns', async () => {
    const t = rig(false);
    t.auto.start();
    await settle();
    const base = t.pulls();
    t.tick();
    await settle();
    expect(t.pulls()).toBe(base);
    t.setVisible(true);
    t.doc.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(t.pulls()).toBe(base + 1);
  });

  it('does not overlap runs, notifies subscribers, and stops cleanly', async () => {
    const t = rig();
    let notified = 0;
    t.auto.subscribe(() => notified++);
    const a = t.auto.syncNow();
    const b = t.auto.syncNow();
    expect(a).toBe(b);
    await a;
    expect(t.pulls()).toBe(1);
    expect(notified).toBe(2);
    t.auto.start();
    t.auto.stop();
    expect(t.cleared()).toBe(true);
    const before = t.pulls();
    t.win.dispatchEvent(new Event('online'));
    await settle();
    expect(t.pulls()).toBe(before);
  });
});
