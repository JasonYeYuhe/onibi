// Test helpers shared by core tests. Not exported from the barrel and not used by app code.
import fc from 'fast-check';
import type { KindInfo, KindLookup } from './kinds';
import { identityFromSeed } from './identity';
import { createMessage } from './message';
import type { Identity, Message } from './types';
import { LIMITS } from './types';

// A stand-in for the generated registry: core cannot import src/kinds. Mirrors the shipped kinds' shape.
const notEmpty = (f: { payload: string | Uint8Array }): string | null => (f.payload.length === 0 ? 'empty' : null);
const INFOS: KindInfo[] = [
  { id: 'safe', code: 1, priority: 50, maxLifetimeSeconds: 259200, allowSealed: true, validate: notEmpty },
  { id: 'need', code: 2, priority: 90, maxLifetimeSeconds: 172800, allowSealed: true, validate: notEmpty },
  { id: 'notice', code: 3, priority: 30, maxLifetimeSeconds: 259200, allowSealed: false, validate: notEmpty },
];
export const kinds: KindLookup = {
  byId: (id) => INFOS.find((k) => k.id === id),
  byCode: (code) => INFOS.find((k) => k.code === code),
};
export const KIND_IDS = ['safe', 'need', 'notice'] as const;

export const identityArb: fc.Arbitrary<Identity> = fc
  .uint8Array({ minLength: 32, maxLength: 32 })
  .map((seed) => identityFromSeed(seed));

const enc = new TextEncoder();
/** Cut a string to the body limits (360 bytes, 280 code points) on a code point boundary. */
export function clipBody(s: string): string {
  let out = '';
  let bytes = 0;
  let chars = 0;
  for (const c of s) {
    const b = enc.encode(c).length;
    if (bytes + b > LIMITS.bodyBytes || chars + 1 > LIMITS.bodyChars) break;
    out += c;
    bytes += b;
    chars++;
  }
  return out;
}

export const wellFormed = (s: string): string => s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');

/** Arbitrary Unicode (full code point range, combining marks, no lone surrogates), clipped to the body limit. */
export const bodyArb: fc.Arbitrary<string> = fc.oneof(
  fc.string({ unit: 'binary', maxLength: 300 }).map((s) => clipBody(wellFormed(s))),
  fc.string({ unit: 'grapheme', maxLength: 300 }).map(clipBody),
  fc.constant(''),
);

/** A body of exactly the maximum length for each script: 280 ASCII, 120 Japanese (360 B), 90 emoji (360 B). */
export const MAX_BODIES = {
  ascii: 'a'.repeat(LIMITS.bodyChars),
  japanese: '無'.repeat(120),
  emoji: '🔥'.repeat(90),
} as const;

export const smallTextArb = (maxBytes: number): fc.Arbitrary<string> =>
  fc.string({ unit: 'grapheme', maxLength: maxBytes }).map((s) => {
    let out = '';
    for (const c of s) {
      if (enc.encode(out + c).length > maxBytes) break;
      out += c;
    }
    return out;
  });

export interface Sample {
  identity: Identity;
  message: Message;
}

/** A valid message for any registered kind (non-empty body so every kind accepts it). */
export const messageArb: fc.Arbitrary<Message> = fc
  .record({
    identity: identityArb,
    kind: fc.constantFrom(...KIND_IDS),
    createdAt: fc.integer({ min: 0, max: 2_000_000_000 }),
    drill: fc.boolean(),
    name: fc.option(smallTextArb(LIMITS.nameBytes), { nil: null }),
    place: fc.option(smallTextArb(LIMITS.placeBytes), { nil: null }),
    body: bodyArb.filter((b) => b.length > 0),
    life: fc.double({ min: 0, max: 1, noNaN: true }),
  })
  .map(({ identity, kind, createdAt, drill, name, place, body, life }) => {
    const max = kinds.byId(kind)!.maxLifetimeSeconds;
    const expiresAt = createdAt + 1 + Math.floor(life * (max - 1));
    return createMessage(identity, { kind, createdAt, expiresAt, drill, name, place, tag: null, payload: body }, kinds);
  });
