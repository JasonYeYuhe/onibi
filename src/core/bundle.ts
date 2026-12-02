// Bundle: select messages for one exchange, and encode/decode them.
// Bundle (CBOR): [1, [[hops, wireMessage], ...]]. Compressed form: flag byte (0 raw, 1 raw deflate) then bytes.
// Hop semantics: an entry carries the SENDER's hops; the receiver stores hops + 1 (done by store ingest).
import { deflateSync, inflateSync } from 'fflate';
import type { KindLookup } from './kinds';
import { cborDecode, cborEncode, MAX_SKEW_SECONDS, verifyWire, wireValue } from './message';
import type { Bundle, BundleEntry, Store } from './types';
import { LIMITS } from './types';

export const BUNDLE_VERSION = 1;
export const MAX_HOPS = 65535;
/** Most entries accepted in one bundle. A valid message needs well over 128 bytes, so 64 KiB holds far fewer. */
export const MAX_ENTRIES = 512;

export type BundleError = 'empty' | 'flag' | 'size' | 'inflate' | 'format' | 'version';
export type BundleResult =
  | { ok: true; bundle: Bundle; /** Entries dropped because the message inside failed verification. */ rejected: number }
  | { ok: false; error: BundleError };

const entryValue = (e: BundleEntry, kinds: KindLookup): unknown[] => [e.hops, wireValue(e.message, kinds)];

/** Encoded size in bytes of one bundle entry (CBOR, before compression). */
export function entrySize(e: BundleEntry, kinds: KindLookup): number {
  return cborEncode(entryValue(e, kinds)).length;
}

/**
 * Pick messages in total order (priority desc, createdAt desc, id asc), skipping expired ones and messages of
 * the other drill mode, while the summed entry size stays within `budget`. An entry that does not fit is
 * skipped and later, smaller ones may still be taken, so the result is a subsequence of the total order.
 */
export function selectBundle(store: Store, now: number, budget: number, opts: { drill: boolean }, kinds: KindLookup): Bundle {
  const candidates = [...store.values()].filter(
    (e) => e.message.expiresAt > now && e.message.createdAt <= now + MAX_SKEW_SECONDS && e.message.drill === opts.drill && kinds.byId(e.message.kind) !== undefined,
  );
  const prio = (k: string): number => kinds.byId(k)?.priority ?? 0;
  candidates.sort(
    (a, b) =>
      prio(b.message.kind) - prio(a.message.kind) ||
      b.message.createdAt - a.message.createdAt ||
      (a.message.id < b.message.id ? -1 : a.message.id > b.message.id ? 1 : 0),
  );
  const entries: BundleEntry[] = [];
  let used = 0;
  for (const c of candidates) {
    if (entries.length >= MAX_ENTRIES) break;
    const entry: BundleEntry = { hops: Math.min(c.env.hops, MAX_HOPS), message: c.message };
    const size = entrySize(entry, kinds);
    if (used + size > budget) continue;
    used += size;
    entries.push(entry);
  }
  return { entries };
}

/** Throws RangeError when an entry has an unknown kind (caller misuse). */
export function encodeBundle(bundle: Bundle, kinds: KindLookup): Uint8Array {
  const raw = cborEncode([BUNDLE_VERSION, bundle.entries.map((e) => entryValue(e, kinds))]);
  const packed = deflateSync(raw, { level: 9 });
  const useDeflate = packed.length < raw.length;
  const body = useDeflate ? packed : raw;
  const out = new Uint8Array(body.length + 1);
  out[0] = useDeflate ? 1 : 0;
  out.set(body, 1);
  return out;
}

const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Never throws. Verifies every message; entries whose message fails are dropped and counted in `rejected`.
 * `now` (optional) also rejects messages created more than MAX_SKEW_SECONDS in the future.
 * `verifyLimit` (optional) verifies only the first N entries; later ones are counted in `rejected` unverified,
 * which bounds the signature work a hostile upload can cause.
 */
export function decodeBundle(bytes: Uint8Array, kinds: KindLookup, now?: number, verifyLimit: number = MAX_ENTRIES): BundleResult {
  if (bytes.length === 0) return { ok: false, error: 'empty' };
  if (bytes.length > LIMITS.bundleBytes + 1) return { ok: false, error: 'size' };
  const flag = bytes[0];
  const body = bytes.subarray(1);
  let raw: Uint8Array;
  if (flag === 0) raw = body;
  else if (flag === 1) {
    try {
      // The output buffer is one byte over the cap: filling it means the data is too big.
      raw = inflateSync(body, { out: new Uint8Array(LIMITS.bundleBytes + 1) });
    } catch {
      return { ok: false, error: 'inflate' };
    }
  } else return { ok: false, error: 'flag' };
  if (raw.length > LIMITS.bundleBytes) return { ok: false, error: 'size' };

  const value = cborDecode(raw);
  if (!Array.isArray(value) || value.length !== 2 || !Array.isArray(value[1])) return { ok: false, error: 'format' };
  if (value[0] !== BUNDLE_VERSION) return { ok: false, error: typeof value[0] === 'number' ? 'version' : 'format' };
  const items = value[1] as unknown[];
  if (items.length > MAX_ENTRIES) return { ok: false, error: 'size' };

  const entries: BundleEntry[] = [];
  let rejected = 0;
  for (const item of items) {
    if (!Array.isArray(item) || item.length !== 2) return { ok: false, error: 'format' };
    const hops = item[0];
    if (typeof hops !== 'number' || !Number.isInteger(hops) || hops < 0 || hops > MAX_HOPS) return { ok: false, error: 'format' };
    if (entries.length + rejected >= verifyLimit) {
      rejected++;
      continue;
    }
    const r = verifyWire(item[1], kinds, now);
    if (r.ok) entries.push({ hops, message: r.message });
    else rejected++;
  }
  // Canonical check: when nothing was dropped, re-encoding must reproduce the input exactly, so one bundle
  // has one byte form.
  if (rejected === 0) {
    const again = cborEncode([BUNDLE_VERSION, entries.map((e) => entryValue(e, kinds))]);
    if (!same(again, raw)) return { ok: false, error: 'format' };
  }
  return { ok: true, bundle: { entries }, rejected };
}

/**
 * Frame payload capacity (frameBytes minus 13 bytes of frame header and CRC). A one-message bundle must
 * not exceed this; bundle.test.ts asserts the largest valid message stays within it.
 */
export const MAX_SINGLE_MESSAGE_BUNDLE_BYTES = LIMITS.frameBytes - 13;
