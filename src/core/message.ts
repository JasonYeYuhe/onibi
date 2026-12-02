// Message: build, sign, encode, decode and verify. See .kiro/specs/core-protocol/design.md.
// Signed fields are a CBOR array with fixed positions (no maps), so the encoding is canonical:
//   [version, kindCode, createdAt, expiresAt, drill(0|1), name|null, place|null, publicKey, tag|null, payload]
// The wire message is the same array with the 64-byte signature appended as element 10.
// id = hex(sha256(signedBytes)[0..16]); signature = ed25519(sk, "onibi/1" ‖ signedBytes).
import { ed25519 } from '@noble/curves/ed25519.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { Encoder } from 'cbor-x';
import { toHex } from './bytes';
import type { KindInfo, KindLookup } from './kinds';
import type { Identity, Message, SignedFields, VerifyResult } from './types';
import { LIMITS } from './types';

export const DOMAIN_PREFIX = new TextEncoder().encode('onibi/1');
/** AES-GCM IV (12) + GCM tag (16): the overhead a sealed payload adds to its plaintext. */
export const SEALED_OVERHEAD = 28;
/** Sealed payload size bounds in bytes. */
export const SEALED_PAYLOAD_MAX = LIMITS.bodyBytes + SEALED_OVERHEAD;
/** Hard cap on one encoded message; anything longer is rejected before parsing. */
export const MESSAGE_BYTES_MAX = 1024;
const U32_MAX = 0xffffffff;
/** How far ahead of the receiver's clock a message's createdAt may be (clock drift allowance). */
export const MAX_SKEW_SECONDS = 3600;

// tagUint8Array:false writes plain CBOR byte strings (no tag 64) in browsers and Node alike.
const cbor = new Encoder({ useRecords: false, mapsAsObjects: false, tagUint8Array: false, variableMapSize: false });

/** Canonical CBOR of a value, copied out of the encoder's shared buffer. */
export function cborEncode(value: unknown): Uint8Array {
  return Uint8Array.from(cbor.encode(value));
}

/** Decode CBOR; returns undefined for malformed input. Never throws. */
export function cborDecode(bytes: Uint8Array): unknown {
  try {
    return cbor.decode(bytes);
  } catch {
    return undefined;
  }
}

const utf8 = new TextEncoder();
const byteLen = (s: string): number => utf8.encode(s).length;
const charLen = (s: string): number => [...s].length;

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const wellFormed = (v: string | null): boolean => v === null || !LONE_SURROGATE.test(v);

const isU32 = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= U32_MAX;
const isBytes = (v: unknown, len?: number): v is Uint8Array =>
  v instanceof Uint8Array && (len === undefined || v.length === len);
const isStrOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string';

function signedArray(f: SignedFields, code: number): unknown[] {
  return [f.version, code, f.createdAt, f.expiresAt, f.drill ? 1 : 0, f.name, f.place, f.publicKey, f.tag, f.payload];
}

/** Canonical signed bytes. Throws RangeError when the kind is unknown (caller misuse). */
export function signedBytes(f: SignedFields, kinds: KindLookup): Uint8Array {
  const kind = kinds.byId(f.kind);
  if (!kind) throw new RangeError(`unknown kind: ${f.kind}`);
  return cborEncode(signedArray(f, kind.code));
}

const idOf = (signed: Uint8Array): string => toHex(sha256(signed).subarray(0, 16));
const toSign = (signed: Uint8Array): Uint8Array => {
  const out = new Uint8Array(DOMAIN_PREFIX.length + signed.length);
  out.set(DOMAIN_PREFIX, 0);
  out.set(signed, DOMAIN_PREFIX.length);
  return out;
};

/** Size, time and kind-rule checks on already well-typed fields. */
function checkRules(f: SignedFields, kind: KindInfo): 'size' | 'time' | 'kind' | 'format' | null {
  // A lone surrogate cannot survive UTF-8, so the text would change on the wire.
  if (!wellFormed(f.name) || !wellFormed(f.place) || (typeof f.payload === 'string' && !wellFormed(f.payload))) return 'format';
  if (f.name !== null && byteLen(f.name) > LIMITS.nameBytes) return 'size';
  if (f.place !== null && byteLen(f.place) > LIMITS.placeBytes) return 'size';
  if (f.tag === null) {
    const s = f.payload as string;
    if (byteLen(s) > LIMITS.bodyBytes || charLen(s) > LIMITS.bodyChars) return 'size';
  } else {
    const p = f.payload as Uint8Array;
    if (p.length > SEALED_PAYLOAD_MAX) return 'size';
    if (p.length < SEALED_OVERHEAD) return 'format';
  }
  if (f.expiresAt <= f.createdAt || f.expiresAt - f.createdAt > kind.maxLifetimeSeconds) return 'time';
  if (f.tag !== null && !kind.allowSealed) return 'kind';
  if (kind.validate(f) !== null) return 'kind';
  return null;
}

/**
 * Verify a decoded wire array (11 elements). Checks shape, version, kind, size, time, signature and
 * recomputes the id. When `now` is given, a createdAt more than `maxSkewSeconds` ahead of it fails with `future`
 * (core has no clock, so the caller supplies one). Does not check that the bytes it came from were canonical; decodeMessage does.
 */
export function verifyWire(value: unknown, kinds: KindLookup, now?: number, maxSkewSeconds: number = MAX_SKEW_SECONDS): VerifyResult {
  if (!Array.isArray(value) || value.length !== 11) return { ok: false, reason: 'format' };
  const [version, code, createdAt, expiresAt, drill, name, place, publicKey, tag, payload, signature] = value as unknown[];
  if (typeof version !== 'number' || !Number.isInteger(version)) return { ok: false, reason: 'format' };
  if (version !== 1) return { ok: false, reason: 'version' };
  if (typeof code !== 'number' || !Number.isInteger(code)) return { ok: false, reason: 'format' };
  if (
    !isU32(createdAt) || !isU32(expiresAt) || (drill !== 0 && drill !== 1) ||
    !isStrOrNull(name) || !isStrOrNull(place) || !isBytes(publicKey, 32) ||
    !(tag === null || isBytes(tag, 16)) || !isBytes(signature, 64)
  ) {
    return { ok: false, reason: 'format' };
  }
  if (tag === null ? typeof payload !== 'string' : !isBytes(payload)) return { ok: false, reason: 'format' };
  const kind = kinds.byCode(code);
  if (!kind) return { ok: false, reason: 'kind' };
  const fields: SignedFields = {
    version: 1, kind: kind.id, createdAt, expiresAt, drill: drill === 1, name, place,
    publicKey: Uint8Array.from(publicKey), tag: tag === null ? null : Uint8Array.from(tag),
    payload: typeof payload === 'string' ? payload : Uint8Array.from(payload as Uint8Array),
  };
  const rule = checkRules(fields, kind);
  if (rule) return { ok: false, reason: rule };
  if (now !== undefined && createdAt > now + maxSkewSeconds) return { ok: false, reason: 'future' };
  const signed = cborEncode(signedArray(fields, code));
  let valid = false;
  try {
    valid = ed25519.verify(signature, toSign(signed), publicKey, { zip215: false });
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: 'signature' };
  return { ok: true, message: { ...fields, id: idOf(signed), signature: Uint8Array.from(signature) } };
}

/** The wire array for a message. Throws RangeError when the kind is unknown (caller misuse). */
export function wireValue(m: Message, kinds: KindLookup): unknown[] {
  const kind = kinds.byId(m.kind);
  if (!kind) throw new RangeError(`unknown kind: ${m.kind}`);
  return [...signedArray(m, kind.code), m.signature];
}

export function encodeMessage(m: Message, kinds: KindLookup): Uint8Array {
  return cborEncode(wireValue(m, kinds));
}

/** Decode and fully verify. Rejects non-canonical encodings, so any bit flip is detected. Never throws. */
export function decodeMessage(bytes: Uint8Array, kinds: KindLookup, now?: number, maxSkewSeconds?: number): VerifyResult {
  if (bytes.length === 0 || bytes.length > MESSAGE_BYTES_MAX) return { ok: false, reason: 'format' };
  const value = cborDecode(bytes);
  const r = verifyWire(value, kinds, now, maxSkewSeconds);
  if (!r.ok) return r;
  const again = encodeMessage(r.message, kinds);
  if (again.length !== bytes.length || again.some((b, i) => b !== bytes[i])) return { ok: false, reason: 'format' };
  return r;
}

/** Verify a Message object: recompute everything from its signed fields and compare the stored id. */
export function verifyMessage(m: Message, kinds: KindLookup, now?: number, maxSkewSeconds?: number): VerifyResult {
  const kind = kinds.byId(m.kind);
  if (!kind) return { ok: false, reason: 'kind' };
  const r = verifyWire([...signedArray(m, kind.code), m.signature], kinds, now, maxSkewSeconds);
  if (!r.ok) return r;
  if (r.message.id !== m.id) return { ok: false, reason: 'id' };
  return r;
}

/** Compute the id of signed fields (pure function of the signed fields only). */
export function messageId(f: SignedFields, kinds: KindLookup): string {
  return idOf(signedBytes(f, kinds));
}

export type NewMessage = Omit<SignedFields, 'version' | 'publicKey'>;

/** Sign a message. Throws RangeError when the fields are invalid (caller misuse; the UI validates first). */
export function createMessage(identity: Identity, fields: NewMessage, kinds: KindLookup): Message {
  const f: SignedFields = { ...fields, version: 1, publicKey: identity.publicKey };
  const signed = signedBytes(f, kinds);
  const signature = ed25519.sign(toSign(signed), identity.secretKey);
  const m: Message = { ...f, id: idOf(signed), signature };
  const r = verifyMessage(m, kinds);
  if (!r.ok) throw new RangeError(`invalid message: ${r.reason}`);
  return m;
}
