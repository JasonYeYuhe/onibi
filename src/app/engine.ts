// The Lantern engine: one phone's protocol state, glued to core, kinds and persistence.
// Framework-free. See engine.types.ts for the contract and docs/protocol.md for the wire format.
import {
  LIMITS, createMessage, createReassembler, decodeBundle, decodeMessage, deriveFamilyKeys, encodeBundle, encodeMessage,
  FRAME_PAYLOAD_MAX, frameToText, identityFromSeed, ingest, ingestFromBundle, open, selectBundle, seal,
  settle, splitFrames, emptyStore, compareEntries, entrySize, MAX_ENTRIES,
} from '../core';
import type { Bundle, Identity, Message, Store, StoreEntry } from '../core';
import { FRAME_SIZES } from '../core/framing';
import { kindLookup } from '../kinds/lookup';
import type {
  CatchEvent, Env, KindleInput, KindleResult, Lantern, LanternFactory, LanternItem, LanternSettings, PassPlan,
  PersistedState, Persistence,
} from './engine.types';

export const DEFAULT_SETTINGS: LanternSettings = { locale: 'en', drill: false, fps: 4, frameBytes: 480, name: '', place: '' };

/** Drill messages never live longer than this, whatever the kind allows. */
export const DRILL_MAX_LIFETIME = 24 * 3600;
/** Pass carries at most about 8 frames of payload; a little headroom for the CBOR array header and flag byte. */
export const PASS_BUDGET = FRAME_PAYLOAD_MAX * 8 - 16;
/** Upload bundles stay under the decompressed bundle cap. */
const UPLOAD_BUDGET = LIMITS.bundleBytes - 64;

const utf8 = new TextEncoder();
const byteLen = (s: string): number => utf8.encode(s).length;
const charLen = (s: string): number => [...s].length;
const hexEq = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
const priorityOf = (kind: string): number => kindLookup.byId(kind)?.priority ?? 0;

/** A Lantern plus `flush`, which resolves when every queued save has finished (for tests and shutdown). */
export type LanternEngine = Lantern & { flush(): Promise<void> };

export async function createLantern(
  env: Env,
  persistence: Persistence,
  defaults: Partial<LanternSettings> = {},
): Promise<LanternEngine> {
  const loaded = await persistence.load();
  let seed = loaded?.seed ?? env.random(32);
  let identity: Identity = identityFromSeed(seed);
  let settings: LanternSettings = { ...DEFAULT_SETTINGS, ...defaults, ...loaded?.settings };
  // Settings saved by an older build lack frameBytes; a damaged value falls back to the default too.
  if (!(FRAME_SIZES as readonly number[]).includes(settings.frameBytes)) settings.frameBytes = DEFAULT_SETTINGS.frameBytes;
  let delivered = new Set<string>(loaded?.delivered ?? []);
  let cursor: string | null = loaded?.pullCursor ?? null;
  let store: Store = emptyStore();
  // Entries from disk are trusted only after verification: a damaged or tampered database must not poison the store.
  for (const e of loaded?.entries ?? []) {
    const r = decodeMessage(encodeWire(e.message), kindLookup);
    if (r.ok && r.message.id === e.message.id) store = ingest(store, r.message, { hops: e.hops, receivedAt: e.receivedAt });
  }
  store = settle(store, env.now(), priorityOf);

  const listeners = new Set<() => void>();
  let queue: Promise<void> = Promise.resolve();

  const snapshot = (): PersistedState => ({
    seed,
    entries: [...store.values()].map((e) => ({ message: e.message, hops: e.env.hops, receivedAt: e.env.receivedAt })),
    settings,
    delivered: [...delivered],
    pullCursor: cursor,
  });
  const persist = (): Promise<void> => {
    const state = snapshot();
    queue = queue.then(() => persistence.save(state)).catch(() => undefined);
    return queue;
  };
  const notify = (): void => listeners.forEach((fn) => fn());
  /** After every mutation: settle, persist, notify. */
  const commit = async (): Promise<void> => {
    store = settle(store, env.now(), priorityOf);
    const saved = persist();
    notify();
    await saved;
  };

  const toItem = (m: Message, hops: number, receivedAt: number): LanternItem => ({
    id: m.id,
    kind: m.kind,
    text: m.tag === null ? (m.payload as string) : null,
    sealed: m.tag !== null,
    familyTag: m.tag === null ? null : Array.from(m.tag, (b) => b.toString(16).padStart(2, '0')).join(''),
    drill: m.drill,
    name: m.name,
    place: m.place,
    createdAt: m.createdAt,
    expiresAt: m.expiresAt,
    hops,
    receivedAt,
    signatureValid: true,
    mine: hexEq(m.publicKey, identity.publicKey),
    delivered: delivered.has(m.id),
  });
  /**
   * What is not on the board yet goes first: flames written here, then flames caught from another phone. What came
   * from the board or was delivered to it fills the space left. Each group keeps the core total order (priority,
   * newest, id), so needs lead inside a group. Without this, sealed replies pulled from the board (priority 60)
   * filled the whole Pass and a `safe` (50) written a moment later was left out (outside check, 5 December 2026).
   */
  const selectGrouped = (budget: number, includeOnBoard: boolean): Bundle => {
    const now = env.now();
    const groups: Map<string, StoreEntry>[] = [new Map(), new Map(), new Map()];
    for (const [id, e] of store) {
      const g = delivered.has(id) ? 2 : hexEq(e.message.publicKey, identity.publicKey) ? 0 : 1;
      if (g < 2 || includeOnBoard) groups[g]!.set(id, e);
    }
    const entries: Bundle['entries'] = [];
    let used = 0;
    for (const g of groups) {
      if (g.size === 0) continue;
      for (const entry of selectBundle(g, now, budget - used, { drill: settings.drill }, kindLookup).entries) {
        if (entries.length >= MAX_ENTRIES) break;
        entries.push(entry);
        used += entrySize(entry, kindLookup);
      }
    }
    return { entries };
  };

  const itemOf = (id: string): LanternItem | null => {
    const e = store.get(id);
    return e ? toItem(e.message, e.env.hops, e.env.receivedAt) : null;
  };

  const lantern: LanternEngine = {
    get identity() {
      return identity;
    },
    settings: () => ({ ...settings }),
    async updateSettings(patch) {
      settings = { ...settings, ...patch };
      if (!(FRAME_SIZES as readonly number[]).includes(settings.frameBytes)) settings.frameBytes = DEFAULT_SETTINGS.frameBytes;
      await commit();
    },

    async kindle(input: KindleInput): Promise<KindleResult> {
      const kind = kindLookup.byId(input.kind);
      if (!kind) return { ok: false, reason: 'kind' };
      const wantsSeal = input.passphrase !== undefined && input.passphrase !== '';
      if (wantsSeal && !kind.allowSealed) return { ok: false, reason: 'sealed-not-allowed' };
      // A passphrase of only spaces cannot be turned into a key; report it as an empty message, not a public one.
      if (wantsSeal && input.passphrase!.normalize('NFKC').trim() === '') return { ok: false, reason: 'empty' };
      if (input.body.trim() === '') return { ok: false, reason: 'empty' };
      if (byteLen(input.body) > LIMITS.bodyBytes) return { ok: false, reason: 'too-long-bytes' };
      if (charLen(input.body) > LIMITS.bodyChars) return { ok: false, reason: 'too-long-chars' };
      const name = input.name?.trim() ? input.name.trim() : null;
      const place = input.place?.trim() ? input.place.trim() : null;
      if (name !== null && byteLen(name) > LIMITS.nameBytes) return { ok: false, reason: 'name-too-long' };
      if (place !== null && byteLen(place) > LIMITS.placeBytes) return { ok: false, reason: 'place-too-long' };

      const now = env.now();
      const life = settings.drill ? Math.min(kind.maxLifetimeSeconds, DRILL_MAX_LIFETIME) : kind.maxLifetimeSeconds;
      let tag: Uint8Array | null = null;
      let payload: string | Uint8Array = input.body;
      if (wantsSeal) {
        const keys = await deriveFamilyKeys(input.passphrase!);
        tag = keys.tag;
        payload = await seal(keys, env.random(12), input.body);
      }
      let message: Message;
      try {
        message = createMessage(
          identity,
          { kind: kind.id, createdAt: now, expiresAt: now + life, drill: settings.drill, name, place, tag, payload },
          kindLookup,
        );
      } catch {
        // The kind's own validation (or malformed text such as a lone surrogate) refused the message.
        return { ok: false, reason: 'kind' };
      }
      store = ingest(store, message, { hops: 0, receivedAt: now });
      await commit();
      return { ok: true, message };
    },

    items() {
      // Time passes without mutations: expire lazily so a stale flame is never shown. (Found by the property test.)
      store = settle(store, env.now(), priorityOf);
      // The store's own total order (priority, then newest, then id), so urgent needs lead and same-second
      // messages never swap places between renders.
      const cmp = compareEntries(priorityOf);
      return [...store.values()]
        .sort((a, b) => cmp(a.message, b.message))
        .map((e) => toItem(e.message, e.env.hops, e.env.receivedAt));
    },

    async openSealed(id, passphrase) {
      const m = store.get(id)?.message;
      if (!m || m.tag === null || passphrase.normalize('NFKC').trim() === '') return null;
      const keys = await deriveFamilyKeys(passphrase);
      if (!hexEq(keys.tag, m.tag)) return null;
      return open(keys, m.payload as Uint8Array);
    },

    preparePass(): PassPlan {
      const bundle = selectGrouped(PASS_BUDGET, true);
      if (bundle.entries.length === 0) return { frames: [], messageCount: 0, messageIds: [] };
      const frames = splitFrames(encodeBundle(bundle, kindLookup), env.random(4), settings.frameBytes).map(frameToText);
      return { frames, messageCount: bundle.entries.length, messageIds: bundle.entries.map((e) => e.message.id) };
    },

    startCatch() {
      let re = createReassembler();
      return {
        accept(frameText: string): CatchEvent {
          const r = re.acceptText(frameText);
          switch (r.status) {
            case 'accepted': {
              const p = re.progress();
              return { status: 'progress', have: p.have, total: p.total };
            }
            case 'duplicate':
              return { status: 'ignored', reason: 'duplicate' };
            case 'foreign':
              return { status: 'ignored', reason: 'foreign' };
            case 'rejected':
              return { status: 'ignored', reason: 'bad-frame' };
            case 'complete': {
              // The engine does not await persistence here: accept() is synchronous. `flush()` waits for it.
              const summary = receive(r.bytes);
              return { status: 'complete', received: summary };
            }
          }
        },
        reset() {
          re = createReassembler();
        },
      };
    },

    pendingUpload() {
      // selectBundle (inside selectGrouped) already drops expired messages.
      const bundle = selectGrouped(UPLOAD_BUDGET, false);
      if (bundle.entries.length === 0) return null;
      return { bytes: encodeBundle(bundle, kindLookup), ids: bundle.entries.map((e) => e.message.id) };
    },

    async markDelivered(ids) {
      for (const id of ids) if (store.has(id)) delivered.add(id);
      await commit();
    },

    async ingestPulled(encoded, nextCursor) {
      const now = env.now();
      let added = 0;
      for (const bytes of encoded) {
        const r = decodeMessage(bytes, kindLookup, now);
        if (!r.ok || r.message.expiresAt <= now) continue;
        if (!store.has(r.message.id)) added++;
        // A message that came off the gateway has been through at least one hop.
        store = ingest(store, r.message, { hops: 1, receivedAt: now });
        // It is on the board by definition: never upload it again, and let what is not on the board go first.
        if (store.has(r.message.id)) delivered.add(r.message.id);
      }
      cursor = nextCursor;
      await commit();
      return added;
    },

    pullCursor: () => cursor,

    subscribe(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },

    async wipe() {
      await queue;
      await persistence.wipe();
      seed = env.random(32);
      identity = identityFromSeed(seed);
      settings = { ...DEFAULT_SETTINGS, ...defaults };
      store = emptyStore();
      delivered = new Set();
      cursor = null;
      notify();
    },

    flush: () => queue,
  };

  /**
   * Merge a reassembled bundle. Rules:
   * - entries are verified by decodeBundle; failures count as rejected
   * - already expired entries are dropped and count as rejected
   * - drill and real entries are both stored; the UI filters by `drill`, and Pass only offers the current mode
   * - entries that merge but are evicted straight away (store full of higher priority) are neither added nor known
   */
  function receive(bytes: Uint8Array): { added: LanternItem[]; known: number; rejected: number } {
    const now = env.now();
    const d = decodeBundle(bytes, kindLookup, now);
    if (!d.ok) return { added: [], known: 0, rejected: 1 };
    let rejected = d.rejected;
    let known = 0;
    const fresh: string[] = [];
    for (const entry of d.bundle.entries) {
      if (entry.message.expiresAt <= now) {
        rejected++;
        continue;
      }
      if (store.has(entry.message.id)) known++;
      else if (!fresh.includes(entry.message.id)) fresh.push(entry.message.id);
      store = ingestFromBundle(store, entry, now, now);
    }
    store = settle(store, now, priorityOf);
    void persist();
    const added = fresh.map(itemOf).filter((i): i is LanternItem => i !== null);
    notify();
    return { added, known, rejected };
  }

  return lantern;
}

function encodeWire(m: Message): Uint8Array {
  try {
    return encodeMessage(m, kindLookup);
  } catch {
    return new Uint8Array(0); // unknown kind: decodeMessage rejects the empty input
  }
}

export const lanternFactory: LanternFactory = { create: createLantern };
