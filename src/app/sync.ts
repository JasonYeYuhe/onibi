// Sync between a Lantern and the gateway: upload what is pending, mark what the gateway acknowledged,
// pull replies. Only an acknowledgement from the gateway ever marks a flame delivered.
import type { GatewayClient, GatewayError } from './gatewayClient';
import type { Lantern } from './engine.types';

/** What a sync that changed something did, and when (epoch ms). The UI shows it only on Lantern and Board. */
export interface SyncReport {
  delivered: number;
  /** Sealed flames pulled from the board for this phone to carry. They are not replies. */
  pickedUp: number;
  at: number;
}

export type SyncStatus =
  | { state: 'idle' }
  | { state: 'syncing' }
  | { state: 'offline' }
  /** The gateway or the network failed part-way. `delivered` and `received` count what did get through. */
  | { state: 'error'; error: GatewayError; delivered: number; received: number }
  | { state: 'ok'; delivered: number; received: number };

/** Pages pulled per sync, so one run cannot loop forever against a busy board. */
const MAX_PULL_PAGES = 5;

const isOffline = (e: GatewayError) => e.kind === 'offline' || e.kind === 'timeout';

export async function syncLantern(lantern: Lantern, client: GatewayClient): Promise<SyncStatus> {
  let delivered = 0;
  let received = 0;
  const stop = (error: GatewayError): SyncStatus =>
    isOffline(error) && delivered === 0 && received === 0 ? { state: 'offline' } : { state: 'error', error, delivered, received };

  const pending = lantern.pendingUpload();
  if (pending) {
    const up = await client.upload(pending.bytes);
    if (!up.ok) return stop(up.error);
    const acked = new Set([...up.value.accepted, ...up.value.duplicate]);
    const ids = pending.ids.filter((id) => acked.has(id));
    if (ids.length > 0) {
      await lantern.markDelivered(ids);
      delivered = ids.length;
    }
  }

  let cursor = lantern.pullCursor();
  for (let page = 0; page < MAX_PULL_PAGES; page++) {
    const r = await client.pull(cursor);
    if (!r.ok) return stop(r.error);
    if (r.value.messages.length === 0) break;
    received += await lantern.ingestPulled(r.value.messages, r.value.cursor);
    if (r.value.cursor === cursor) break;
    cursor = r.value.cursor;
  }
  return { state: 'ok', delivered, received };
}

/** The i18n key and variables for a report line. */
export function reportMessage(r: SyncReport): { key: string; vars: Record<string, number> } {
  if (r.delivered > 0 && r.pickedUp > 0) return { key: 'sync.both', vars: { delivered: r.delivered, received: r.pickedUp } };
  if (r.delivered > 0) return { key: r.delivered === 1 ? 'sync.delivered.one' : 'sync.delivered', vars: { n: r.delivered } };
  return { key: r.pickedUp === 1 ? 'sync.received.one' : 'sync.received', vars: { n: r.pickedUp } };
}

/** The i18n key (namespace `sync`) and variables that describe a status. */
export function syncMessage(s: SyncStatus): { key: string; vars?: Record<string, number> } {
  switch (s.state) {
    case 'idle':
      return { key: 'sync.idle' };
    case 'syncing':
      return { key: 'sync.syncing' };
    case 'offline':
      return { key: 'sync.offline' };
    case 'error':
      return { key: isOffline(s.error) ? 'sync.interrupted' : 'sync.error', vars: { delivered: s.delivered, received: s.received } };
    case 'ok':
      if (s.delivered > 0 && s.received > 0) return { key: 'sync.both', vars: { delivered: s.delivered, received: s.received } };
      if (s.delivered > 0) return { key: s.delivered === 1 ? 'sync.delivered.one' : 'sync.delivered', vars: { n: s.delivered } };
      if (s.received > 0) return { key: s.received === 1 ? 'sync.received.one' : 'sync.received', vars: { n: s.received } };
      return { key: 'sync.nothing' };
  }
}

export interface AutoSyncOptions {
  lantern: Lantern;
  client: GatewayClient;
  intervalMs?: number;
  /** Where `online` events arrive. `window` by default. */
  win?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  /** Page visibility. `document` by default. */
  doc?: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
  now?: () => number;
  timers?: { setInterval(fn: () => void, ms: number): unknown; clearInterval(h: unknown): void };
}

/**
 * Runs `syncLantern` when the browser comes online, when the page becomes visible, and every 30 s while it
 * is visible. Runs never overlap. `subscribe` and `getStatus` fit `useSyncExternalStore`.
 */
export class AutoSync {
  private status: SyncStatus = { state: 'idle' };
  private report: SyncReport | null = null;
  private listeners = new Set<() => void>();
  private running: Promise<SyncStatus> | null = null;
  private handle: unknown = null;
  private started = false;
  private readonly opts: AutoSyncOptions;

  constructor(opts: AutoSyncOptions) {
    this.opts = opts;
  }

  private get win() {
    return this.opts.win ?? globalThis.window;
  }
  private get doc() {
    return this.opts.doc ?? globalThis.document;
  }
  private visible = () => this.doc?.visibilityState !== 'hidden';

  getStatus = (): SyncStatus => this.status;

  /** The last sync in this session that delivered or picked up something; null until one does. */
  getReport = (): SyncReport | null => this.report;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private set(s: SyncStatus) {
    this.status = s;
    this.listeners.forEach((l) => l());
  }

  /** Sync now. A call while a run is in flight joins that run. */
  syncNow = (): Promise<SyncStatus> => {
    if (this.running) return this.running;
    this.set({ state: 'syncing' });
    const run = syncLantern(this.opts.lantern, this.opts.client)
      .catch((): SyncStatus => ({ state: 'error', error: { kind: 'bad-response' }, delivered: 0, received: 0 }))
      .then((s) => {
        this.running = null;
        if ((s.state === 'ok' || s.state === 'error') && (s.delivered > 0 || s.received > 0)) {
          this.report = { delivered: s.delivered, pickedUp: s.received, at: (this.opts.now ?? Date.now)() };
        }
        this.set(s);
        return s;
      });
    this.running = run;
    return run;
  };

  private onOnline = () => void this.syncNow();
  private onVisibility = () => {
    if (this.visible()) void this.syncNow();
  };
  private onTick = () => {
    if (this.visible()) void this.syncNow();
  };

  start(): void {
    if (this.started) return;
    this.started = true;
    this.win?.addEventListener('online', this.onOnline);
    this.doc?.addEventListener('visibilitychange', this.onVisibility);
    const timers = this.opts.timers ?? { setInterval: (f, ms) => setInterval(f, ms), clearInterval: (h) => clearInterval(h as number) };
    this.handle = timers.setInterval(this.onTick, this.opts.intervalMs ?? 30_000);
    void this.syncNow();
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    this.win?.removeEventListener('online', this.onOnline);
    this.doc?.removeEventListener('visibilitychange', this.onVisibility);
    (this.opts.timers ?? { clearInterval: (h: unknown) => clearInterval(h as number) }).clearInterval(this.handle);
    this.handle = null;
  }
}
