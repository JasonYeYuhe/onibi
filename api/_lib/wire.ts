// Binds the handlers to the real core codec. The kind lookup is the same adapter the app uses.
import { decodeBundle, encodeMessage, verifyMessage } from '../../src/core';
import { kindLookup } from '../../src/kinds/lookup';
import type { Deps } from './handlers';

export const codec: Pick<Deps, 'decodeBundle' | 'verifyMessage' | 'encodeMessage'> = {
  decodeBundle: (bytes) => {
    const r = decodeBundle(bytes, kindLookup);
    return r.ok ? { ok: true, entries: r.bundle.entries, dropped: r.rejected } : { ok: false, reason: r.error };
  },
  verifyMessage: (m) => {
    const r = verifyMessage(m, kindLookup);
    return r.ok ? { ok: true } : { ok: false, reason: r.reason };
  },
  encodeMessage: (m) => encodeMessage(m, kindLookup),
};
