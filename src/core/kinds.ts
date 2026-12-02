// What core needs to know about message kinds. Core cannot import src/kinds, so the app passes an adapter
// (see src/kinds/lookup.ts) wherever a kind lookup is needed.
import type { SignedFields } from './types';

export interface KindInfo {
  id: string;
  /** Numeric code used on the wire. */
  code: number;
  /** Higher survives eviction and is selected first. */
  priority: number;
  maxLifetimeSeconds: number;
  allowSealed: boolean;
  /** Returns an error key, or null when the fields are acceptable. */
  validate(fields: SignedFields): string | null;
}

export interface KindLookup {
  byId(id: string): KindInfo | undefined;
  byCode(code: number): KindInfo | undefined;
}
