// Store: a grow-only map of messages with per-copy envelopes. All functions are pure (no clock, no randomness).
import type { BundleEntry, Envelope, Message, Store, StoreEntry } from './types';
import { MAX_SKEW_SECONDS } from './message';
import { LIMITS } from './types';

export type PriorityOf = (kind: string) => number;

export function emptyStore(): Store {
  return new Map<string, StoreEntry>();
}

function mergeEnv(a: Envelope, b: Envelope): Envelope {
  return { hops: Math.min(a.hops, b.hops), receivedAt: Math.min(a.receivedAt, b.receivedAt) };
}

function put(into: Map<string, StoreEntry>, entry: StoreEntry): void {
  const cur = into.get(entry.message.id);
  into.set(entry.message.id, cur ? { message: cur.message, env: mergeEnv(cur.env, entry.env) } : entry);
}

/** Add one message copy. A known id keeps the lower hops and the earlier receivedAt. */
export function ingest(store: Store, message: Message, env: Envelope): Store {
  const next = new Map(store);
  put(next, { message, env });
  return next;
}

/** Ingest an entry received in a bundle: the receiver stores hops + 1. */
export function ingestFromBundle(store: Store, entry: BundleEntry, receivedAt: number, now?: number): Store {
  // With a clock, a message created far in the future is not stored (it would outrank everything real).
  if (now !== undefined && entry.message.createdAt > now + MAX_SKEW_SECONDS) return store;
  return ingest(store, entry.message, { hops: entry.hops + 1, receivedAt });
}

export function mergeStores(a: Store, b: Store): Store {
  const next = new Map(a);
  for (const e of b.values()) put(next, e);
  return next;
}

/** Drop messages whose expiresAt is at or before now. */
export function prune(store: Store, now: number): Store {
  const next = new Map<string, StoreEntry>();
  for (const [id, e] of store) if (e.message.expiresAt > now) next.set(id, e);
  return next;
}

/** Total order: priority desc, createdAt desc, id asc. Uses signed fields only. */
export function compareEntries(priorityOf: PriorityOf) {
  return (a: Message, b: Message): number =>
    priorityOf(b.kind) - priorityOf(a.kind) || b.createdAt - a.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Keep the top `cap` entries under the total order. */
export function evict(store: Store, priorityOf: PriorityOf, cap: number = LIMITS.storeCapacity): Store {
  if (store.size <= cap) return store;
  const cmp = compareEntries(priorityOf);
  const kept = [...store.values()].sort((x, y) => cmp(x.message, y.message)).slice(0, Math.max(0, cap));
  return new Map(kept.map((e) => [e.message.id, e]));
}

/** Drop messages created more than `maxSkewSeconds` after now. */
export function dropFuture(store: Store, now: number, maxSkewSeconds: number = MAX_SKEW_SECONDS): Store {
  const next = new Map<string, StoreEntry>();
  for (const [id, e] of store) if (e.message.createdAt <= now + maxSkewSeconds) next.set(id, e);
  return next.size === store.size ? store : next;
}

export function settle(store: Store, now: number, priorityOf: PriorityOf, cap: number = LIMITS.storeCapacity): Store {
  return evict(prune(dropFuture(store, now), now), priorityOf, cap);
}
