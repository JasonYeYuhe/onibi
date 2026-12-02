// Sealed (family) messages: passphrase -> PBKDF2-SHA-256 -> a 16-byte lookup tag and an AES-GCM key.
// The IV is supplied by the caller (core has no randomness) and prepended to the ciphertext:
//   payload = iv(12) ‖ ciphertext ‖ gcmTag(16)
// A wrong passphrase makes open() return null and reveals nothing else.
import { sha256 } from '@noble/hashes/sha2.js';

export const FAMILY_PBKDF2_ITERATIONS = 200_000;
export const IV_BYTES = 12;
const SALT = new TextEncoder().encode('onibi/1/family');
const LABEL_TAG = new TextEncoder().encode('onibi/tag');
const LABEL_KEY = new TextEncoder().encode('onibi/key');

export interface FamilyKeys {
  /** 16-byte lookup tag, deterministic for a passphrase. */
  tag: Uint8Array;
  key: CryptoKey;
}

const concat = (a: Uint8Array, b: Uint8Array): Uint8Array => {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
};

/**
 * The passphrase is NFKC-normalised and trimmed so full-width and half-width input agree.
 * Always uses FAMILY_PBKDF2_ITERATIONS, so every device derives the same tag. Throws RangeError for an empty passphrase.
 */
export function deriveFamilyKeys(passphrase: string): Promise<FamilyKeys> {
  return derive(passphrase, FAMILY_PBKDF2_ITERATIONS);
}

/** Test-only: fewer iterations so tests run fast. Keys differ from deriveFamilyKeys, so never use it in the app. Not in the barrel. */
export function deriveFamilyKeysForTest(passphrase: string, iterations: number): Promise<FamilyKeys> {
  return derive(passphrase, iterations);
}

async function derive(passphrase: string, iterations: number): Promise<FamilyKeys> {
  const normal = passphrase.normalize('NFKC').trim();
  if (normal.length === 0) throw new RangeError('empty passphrase');
  if (!Number.isInteger(iterations) || iterations < 1) throw new RangeError('bad iterations');
  const subtle = globalThis.crypto.subtle;
  const base = await subtle.importKey('raw', new TextEncoder().encode(normal), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: SALT, iterations }, base, 256);
  const master = new Uint8Array(bits);
  const tag = sha256(concat(LABEL_TAG, master)).slice(0, 16);
  const keyBytes = Uint8Array.from(sha256(concat(LABEL_KEY, master)));
  const key = await subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { tag, key };
}

/** Returns iv ‖ ciphertext ‖ gcmTag. Throws RangeError when the IV is not 12 bytes (caller misuse). */
export async function seal(keys: FamilyKeys, iv: Uint8Array, plaintext: string): Promise<Uint8Array> {
  if (iv.length !== IV_BYTES) throw new RangeError('iv must be 12 bytes');
  const ct = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: Uint8Array.from(iv) }, keys.key, Uint8Array.from(new TextEncoder().encode(plaintext)),
  );
  return concat(iv, new Uint8Array(ct));
}

/** Returns the plaintext, or null for any failure (wrong passphrase, tampering, bad length, bad UTF-8). */
export async function open(keys: FamilyKeys, payload: Uint8Array): Promise<string | null> {
  if (payload.length < IV_BYTES + 16) return null;
  try {
    const pt = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: payload.slice(0, IV_BYTES) }, keys.key, payload.slice(IV_BYTES),
    );
    return new TextDecoder('utf-8', { fatal: true }).decode(pt);
  } catch {
    return null;
  }
}
