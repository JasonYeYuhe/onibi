// Pure helpers behind the board screen: decode what the gateway returned, open family messages locally,
// describe ages. Nothing here touches React or the clock.
import { decodeMessage, deriveFamilyKeys, open, FAMILY_PBKDF2_ITERATIONS, toHex, type Message } from '../../core';
import { deriveFamilyKeysForTest } from '../../core/seal';
import { kindLookup } from '../../kinds/lookup';
import type { GatewayClient, GatewayError } from '../../app/gatewayClient';

export interface Notice {
  id: string;
  kind: string;
  text: string;
  name: string | null;
  place: string | null;
  createdAt: number;
  drill: boolean;
}

export interface FamilyItem {
  id: string;
  kind: string;
  text: string;
  name: string | null;
  createdAt: number;
  drill: boolean;
}

/** Decodes and fully verifies; anything that does not verify is dropped, never shown. */
export function decodeWire(list: Uint8Array[], now: number = Math.floor(Date.now() / 1000)): Message[] {
  const out: Message[] = [];
  for (const bytes of list) {
    const r = decodeMessage(bytes, kindLookup, now);
    if (r.ok) out.push(r.message);
  }
  return out;
}

export type NoticesResult =
  | { status: 'ok'; drillOnly: boolean; notices: Notice[] }
  | { status: 'offline' }
  | { status: 'error'; error: GatewayError };

const failure = (error: GatewayError): { status: 'offline' } | { status: 'error'; error: GatewayError } =>
  error.kind === 'offline' || error.kind === 'timeout' ? { status: 'offline' } : { status: 'error', error };

export async function loadNotices(client: GatewayClient, place?: string, now?: number): Promise<NoticesResult> {
  const r = await client.byPlace(place?.trim() || undefined);
  if (!r.ok) return failure(r.error);
  const notices: Notice[] = decodeWire(r.value.messages, now)
    // Sealed messages are not readable here; they are reached only through a passphrase.
    .filter((m) => m.tag === null && typeof m.payload === 'string')
    .map((m) => ({ id: m.id, kind: m.kind, text: m.payload as string, name: m.name, place: m.place, createdAt: m.createdAt, drill: m.drill }))
    .sort((a, b) => b.createdAt - a.createdAt);
  return { status: 'ok', drillOnly: r.value.drillOnly, notices };
}

export type FamilyResult =
  | { status: 'found'; items: FamilyItem[] }
  /** Nothing opened. A wrong passphrase looks exactly like an empty board. */
  | { status: 'nothing' }
  | { status: 'empty-passphrase' }
  | { status: 'offline' }
  | { status: 'error'; error: GatewayError };

/**
 * Derives the tag locally, fetches by tag, opens each message locally. The passphrase never leaves the phone.
 * `iterations` exists for tests; the app always uses the default, which must match what the engine seals with.
 */
export async function lookupFamily(
  client: GatewayClient,
  passphrase: string,
  iterations: number = FAMILY_PBKDF2_ITERATIONS,
  now?: number,
): Promise<FamilyResult> {
  if (passphrase.normalize('NFKC').trim().length === 0) return { status: 'empty-passphrase' };
  // Only tests pass a different iteration count; the app always takes the first branch.
  const keys = iterations === FAMILY_PBKDF2_ITERATIONS ? await deriveFamilyKeys(passphrase) : await deriveFamilyKeysForTest(passphrase, iterations);
  const r = await client.byTag(toHex(keys.tag));
  if (!r.ok) return failure(r.error);
  const items: FamilyItem[] = [];
  for (const m of decodeWire(r.value, now)) {
    if (m.tag === null || toHex(m.tag) !== toHex(keys.tag) || !(m.payload instanceof Uint8Array)) continue;
    const text = await open(keys, m.payload);
    if (text !== null) items.push({ id: m.id, kind: m.kind, text, name: m.name, createdAt: m.createdAt, drill: m.drill });
  }
  // Newest first: what just arrived is what a family is looking for.
  items.sort((a, b) => b.createdAt - a.createdAt);
  return items.length > 0 ? { status: 'found', items } : { status: 'nothing' };
}

export type Age = { unit: 'now' } | { unit: 'minutes' | 'hours' | 'days'; n: number };

/** Rounded down; a clock a little behind the author's shows "just now", never a negative age. */
export function ageOf(nowSeconds: number, createdAt: number): Age {
  const s = Math.max(0, nowSeconds - createdAt);
  if (s < 60) return { unit: 'now' };
  if (s < 3600) return { unit: 'minutes', n: Math.floor(s / 60) };
  if (s < 86400) return { unit: 'hours', n: Math.floor(s / 3600) };
  return { unit: 'days', n: Math.floor(s / 86400) };
}

/** Key and variables for `t()`. */
export function ageKey(a: Age): { key: string; vars?: { n: number } } {
  return a.unit === 'now' ? { key: 'board.age.now' } : { key: `board.age.${a.unit}`, vars: { n: a.n } };
}

/** One card for many identical copies: the same words, kind, sender, place and drill flag. */
export interface Grouped<T> {
  item: T;
  /** How many copies the board holds; 1 for a unique message. */
  count: number;
}

/**
 * Collapses copies with identical visible content, keeping the newest. Each run of the demo uploads the same
 * drill notices again with new ids (they are new signed messages), so without this the board fills with repeats.
 * Display only: nothing is removed from the board or the store. Input order is kept for the first copy seen.
 */
export function groupSame<T extends { id: string; kind: string; text: string; name: string | null; createdAt: number; place?: string | null; drill?: boolean }>(
  list: readonly T[],
): Grouped<T>[] {
  const out = new Map<string, Grouped<T>>();
  for (const m of list) {
    const key = JSON.stringify([m.kind, m.text, m.name, m.place ?? null, m.drill ?? false]);
    const g = out.get(key);
    if (!g) out.set(key, { item: m, count: 1 });
    else {
      g.count++;
      if (m.createdAt > g.item.createdAt) g.item = m;
    }
  }
  return [...out.values()];
}

/**
 * The script a text is written in: 'ja' when it holds kana or kanji, else 'en'. Used only to put drill notices in the
 * reader's language first; real messages are never hidden by language.
 */
export function scriptOf(text: string): 'ja' | 'en' {
  return /[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]/u.test(text) ? 'ja' : 'en';
}
