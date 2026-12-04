// The engine is the integration spine: one framework-free class per phone ("Lantern") that glues
// src/core, src/kinds and persistence. The real app uses one; Two Lanterns uses two in one tab.
// UI code talks only to this interface. See .kiro/specs/pwa/design.md.
import type { Message, Identity } from '../core/types';

export interface Env {
  /** Unix seconds. */
  now(): number;
  random(n: number): Uint8Array;
}

/** Persistence port. IndexedDB implementation for the app, in-memory for tests and Two Lanterns. */
export interface Persistence {
  load(): Promise<PersistedState | null>;
  save(state: PersistedState): Promise<void>;
  wipe(): Promise<void>;
}

export interface PersistedState {
  seed: Uint8Array;
  /** Entries of the store, so it can be rebuilt with core `ingest`. */
  entries: { message: Message; hops: number; receivedAt: number }[];
  settings: LanternSettings;
  /** Message IDs the gateway has acknowledged. */
  delivered: string[];
  /** Cursor for pulling replies from the gateway. */
  pullCursor: string | null;
}

export interface LanternSettings {
  locale: 'en' | 'ja';
  drill: boolean;
  /** Frames per second for animated Pass. */
  fps: number;
  /** Total bytes per QR frame: 320 (large code), 480 (medium) or 627 (small code, fewest frames). */
  frameBytes: 320 | 480 | 627;
  /** Name and place remembered between messages. */
  name: string;
  place: string;
}

export interface KindleInput {
  kind: string;
  body: string;
  name?: string;
  place?: string;
  /** When set, the message is sealed as a family message. */
  passphrase?: string;
}

export type KindleResult =
  | { ok: true; message: Message }
  | { ok: false; reason: 'empty' | 'too-long-bytes' | 'too-long-chars' | 'name-too-long' | 'place-too-long' | 'kind' | 'sealed-not-allowed' };

/** What the Lantern screen shows for one carried flame. */
export interface LanternItem {
  id: string;
  kind: string;
  /** Text for public messages; null when sealed (shown as "sealed"). */
  text: string | null;
  sealed: boolean;
  /** Hex of the family tag for sealed flames, null for public ones. Read from the message; no passphrase involved. */
  familyTag: string | null;
  drill: boolean;
  name: string | null;
  place: string | null;
  createdAt: number;
  expiresAt: number;
  hops: number;
  receivedAt: number;
  /** Always true for anything in the store: the engine verifies before storing. */
  signatureValid: boolean;
  /** Written on this phone. */
  mine: boolean;
  /** True only after a gateway acknowledgement. Never implied. */
  delivered: boolean;
}

export interface PassPlan {
  /** Frame texts (base45). One entry means a static QR code. */
  frames: string[];
  messageCount: number;
  messageIds: string[];
}

export type CatchEvent =
  | { status: 'progress'; have: number; total: number }
  | { status: 'ignored'; reason: 'duplicate' | 'foreign' | 'bad-frame' }
  | { status: 'complete'; received: ReceivedSummary };

export interface ReceivedSummary {
  /** New messages merged into the store. */
  added: LanternItem[];
  /** Already known. */
  known: number;
  /** Entries dropped for failing verification. */
  rejected: number;
}

export interface Lantern {
  readonly identity: Identity;
  settings(): LanternSettings;
  updateSettings(patch: Partial<LanternSettings>): Promise<void>;
  kindle(input: KindleInput): Promise<KindleResult>;
  /** Items in the store, drill and real kept apart by the caller via `drill`. Newest first. */
  items(): LanternItem[];
  /** Try to open a sealed message with a passphrase. Null when it does not open. */
  openSealed(id: string, passphrase: string): Promise<string | null>;
  /** Build the frames for the current mode (drill or real). Empty plan when nothing to carry. */
  preparePass(): PassPlan;
  /** Start receiving one bundle. Feed it frame texts from the camera or from Two Lanterns. */
  startCatch(): { accept(frameText: string): CatchEvent; reset(): void };
  /** Messages not yet acknowledged by a gateway, as encoded bundle bytes ready to upload. Null if none. */
  pendingUpload(): { bytes: Uint8Array; ids: string[] } | null;
  markDelivered(ids: string[]): Promise<void>;
  /** Ingest wire messages pulled from the gateway (replies). Returns how many were new. */
  ingestPulled(encodedMessages: Uint8Array[], cursor: string | null): Promise<number>;
  pullCursor(): string | null;
  /** Subscribe to any change in items or settings. Returns an unsubscribe function. */
  subscribe(fn: () => void): () => void;
  wipe(): Promise<void>;
}

export interface LanternFactory {
  create(env: Env, persistence: Persistence): Promise<Lantern>;
}
