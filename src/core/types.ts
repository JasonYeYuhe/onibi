// Shared types for the Onibi core protocol. See .kiro/specs/core-protocol/design.md.
// This file is the fixed interface other areas (transports, gateway, UI) build against.

/** Kind ids are strings so a new kind needs no change here; the registry in src/kinds is the source of truth. */
export type Kind = string;

export interface SignedFields {
  version: 1;
  kind: Kind;
  /** Unix seconds. */
  createdAt: number;
  /** Unix seconds. */
  expiresAt: number;
  drill: boolean;
  name: string | null;
  place: string | null;
  /** Ed25519 public key, 32 bytes. */
  publicKey: Uint8Array;
  /** 16-byte lookup tag for sealed (family) messages, otherwise null. */
  tag: Uint8Array | null;
  /** UTF-8 text when tag is null; iv ‖ ciphertext ‖ gcm tag bytes when tag is set. */
  payload: string | Uint8Array;
}

export interface Message extends SignedFields {
  /** 32 hex characters: first 16 bytes of SHA-256 over the canonical signed encoding. */
  id: string;
  /** Ed25519 signature, 64 bytes. */
  signature: Uint8Array;
}

/** Unsigned per-copy data. Never part of the ID. */
export interface Envelope {
  hops: number;
  /** Unix seconds when this device first received the message. */
  receivedAt: number;
}

export interface StoreEntry {
  message: Message;
  env: Envelope;
}

export type Store = ReadonlyMap<string, StoreEntry>;

export type VerifyFailure = 'format' | 'version' | 'kind' | 'size' | 'time' | 'signature' | 'id' | 'future';

export type VerifyResult = { ok: true; message: Message } | { ok: false; reason: VerifyFailure };

export interface Identity {
  secretKey: Uint8Array;
  publicKey: Uint8Array;
  /** FidoNet-style flavour address like "2:512/37". Never used for trust. */
  address: string;
}

export interface BundleEntry {
  hops: number;
  message: Message;
}

export interface Bundle {
  entries: BundleEntry[];
}

/** Limits shared by core, UI and gateway. Sizes are bytes unless noted. */
export const LIMITS = {
  bodyBytes: 360,
  bodyChars: 280,
  nameBytes: 32,
  placeBytes: 48,
  frameBytes: 640,
  /** Hard cap on a decompressed bundle. */
  bundleBytes: 64 * 1024,
  storeCapacity: 200,
} as const;
