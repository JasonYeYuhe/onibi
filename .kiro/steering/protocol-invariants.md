---
inclusion: fileMatch
fileMatchPattern: "src/core/**/*"
---

# Protocol invariants (read before editing `src/core`)

- `src/core` is pure and deterministic. No DOM, network, storage, clock or randomness: time and random bytes are parameters.
- The message ID covers the signed fields only. The envelope (hops, received-at) never enters the ID or the signature.
- Sizes are bytes, not characters. Japanese is 3 bytes per character in UTF-8.
- Decoders return typed errors, cap lengths before allocating, and never throw on hostile input.
- The store's total order uses signed fields only: priority, then newest, then ID.
- Any wire-format change updates `docs/protocol.md` in the same change and bumps the format version if old data would misparse.
- Every new function with an algebraic law (merge, evict, codec, framing) gets a `*.pbt.test.ts` property test. Log any counterexample that finds a real bug in `docs/kiro-log.md` with the shrunk input.
- A message kind is added by saving a spec under `.kiro/specs/kinds/`, never by hand-editing several files.
