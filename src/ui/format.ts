// Pure display helpers. They return an i18n key plus a count so the caller translates; no clock inside.

export const byteCount = (s: string): number => new TextEncoder().encode(s).length;
/** Code points, matching the core's rule (an emoji is one character). */
export const charCount = (s: string): number => [...s].length;

export interface Phrase {
  key: string;
  n: number;
}

const MIN = 60;
const HOUR = 3600;
const DAY = 86400;

function span(prefix: string, seconds: number): Phrase {
  const s = Math.max(0, Math.floor(seconds));
  if (s < MIN) return { key: `${prefix}.now`, n: 0 };
  if (s < HOUR) return { key: `${prefix}.min`, n: Math.floor(s / MIN) };
  if (s < DAY) return { key: `${prefix}.hour`, n: Math.floor(s / HOUR) };
  return { key: `${prefix}.day`, n: Math.floor(s / DAY) };
}

/** "just now", "3 min ago", "2 h ago", "1 d ago". Times in unix seconds. */
export function relativeAge(createdAt: number, now: number): Phrase {
  return span('lantern.age', now - createdAt);
}

/** "expires in 5 h", or `lantern.expiry.gone` once past. */
export function expiryPhrase(expiresAt: number, now: number): Phrase {
  if (expiresAt <= now) return { key: 'lantern.expiry.gone', n: 0 };
  return span('lantern.expiry', expiresAt - now);
}

export function hopsPhrase(hops: number): Phrase {
  return { key: hops === 1 ? 'lantern.hops.one' : 'lantern.hops.other', n: hops };
}

export type Level = 'ok' | 'warn' | 'over';

/** Level of a used/limit counter: warn from 90 %. */
export function counterLevel(used: number, limit: number): Level {
  if (used > limit) return 'over';
  return used >= limit * 0.9 ? 'warn' : 'ok';
}

/** Wraps untrusted text in Unicode bidi isolates so a name cannot reorder the text around it. */
export const isolate = (s: string): string => `\u2068${s}\u2069`;
