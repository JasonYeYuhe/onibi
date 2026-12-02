// Identity: a 32-byte seed (supplied by the caller, core has no randomness) becomes an Ed25519 key pair
// and a FidoNet-style display address. The address is flavour only and is never used for trust.
import { ed25519 } from '@noble/curves/ed25519.js';
import { sha256 } from '@noble/hashes/sha2.js';
import type { Identity } from './types';

export function addressFromPublicKey(publicKey: Uint8Array): string {
  const h = sha256(publicKey);
  const zone = 1 + ((h[0] as number) % 6);
  const net = 1 + ((((h[1] as number) << 8) | (h[2] as number)) % 999);
  const node = 1 + ((((h[3] as number) << 8) | (h[4] as number)) % 99);
  return `${zone}:${net}/${node}`;
}

/** Throws RangeError when the seed is not 32 bytes (caller misuse). */
export function identityFromSeed(seed: Uint8Array): Identity {
  if (seed.length !== 32) throw new RangeError('seed must be 32 bytes');
  const secretKey = Uint8Array.from(seed);
  const publicKey = ed25519.getPublicKey(secretKey);
  return { secretKey, publicKey, address: addressFromPublicKey(publicKey) };
}
