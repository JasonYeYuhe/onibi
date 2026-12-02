// Binds the handlers to the real core codec. The kind lookup is the same adapter the app uses.
import { decodeBundle, encodeMessage, verifyMessage } from '../../src/core';
import { kindLookup } from '../../src/kinds/lookup';
import type { Deps } from './handlers';

export const codec: Pick<Deps, 'decodeBundle' | 'verifyMessage' | 'encodeMessage' | 'maxLifetimeSeconds'> = {
  // decodeBundle verifies every message it returns (signature, id, size, time, kind, createdAt not in the future).
  decodeBundle: (bytes, now, maxEntries) => {
    const r = decodeBundle(bytes, kindLookup, now, maxEntries);
    return r.ok ? { ok: true, verified: true, entries: r.bundle.entries, dropped: r.rejected } : { ok: false, reason: r.error };
  },
  maxLifetimeSeconds: (kind) => kindLookup.byId(kind)?.maxLifetimeSeconds,
  verifyMessage: (m, now) => {
    const r = verifyMessage(m, kindLookup, now);
    return r.ok ? { ok: true } : { ok: false, reason: r.reason };
  },
  encodeMessage: (m) => encodeMessage(m, kindLookup),
};
