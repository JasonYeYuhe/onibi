# Core protocol — requirements

Scope: `src/core`, the pure library every other part of Onibi runs on. Source of truth for scope and cut order: `docs/BRIEF.md` sections 4 to 6. Terms: a *flame* is a signed message; a *lantern* is the store a phone carries.

## Glossary
- **Message**: the signed fields plus an Ed25519 signature.
- **Envelope**: unsigned per-copy data (hops, received-at). Never affects the message ID.
- **Store**: the set of messages one device carries, keyed by message ID.
- **Bundle**: a selection of messages sent in one exchange.
- **Frame**: one QR-sized chunk of a bundle.
- **Sealed message**: a family message whose body is AES-GCM ciphertext under a passphrase-derived key and carries a lookup tag.

## Requirements (EARS)

### R1 Identity
1. WHEN the app is given 32 bytes of seed, THE core SHALL derive an Ed25519 key pair and a FidoNet-style display address (`zone:net/node`) from the public-key hash.
2. THE address SHALL NOT be used for any trust decision.
3. THE core SHALL NOT generate randomness itself; the caller passes seed bytes.

### R2 Message
1. A message SHALL carry: version, kind, created-at, expires-at (Unix seconds), drill flag, optional author name, optional place, author public key, optional tag, and a payload (text body, or ciphertext when a tag is present).
2. THE message ID SHALL be the first 16 bytes of SHA-256 over the canonical CBOR encoding of the signed fields, shown as 32 hex characters.
3. THE signature SHALL be Ed25519 over a domain prefix (`onibi/1`) followed by the canonical encoding.
4. WHEN verifying, THE core SHALL recompute the ID and check the signature, size limits, kind validity, and that `expires-at > created-at` and the lifetime does not exceed the kind's maximum.
5. Limits SHALL be measured in bytes: body at most 360 bytes UTF-8 and at most 280 Unicode characters; name at most 32 bytes; place at most 48 bytes. The largest valid encoded message SHALL fit in one frame (R6.5).
6. Unknown kinds or versions SHALL fail verification with a typed reason, never throw.

### R3 Store
1. THE store SHALL be a grow-only map from ID to message plus envelope.
2. Merging two copies of one message SHALL keep the lower hop count and the earlier received-at.
3. Expired messages SHALL be pruned relative to a passed-in `now`.
4. THE store SHALL have a bounded capacity K (default 200). WHEN over capacity, it SHALL keep the top K under a total order: kind priority (high first), then created-at (newest first), then ID (ascending) as tie-break. The order SHALL use signed fields only.
5. All store operations SHALL be pure: no clock, no randomness, no storage.

### R4 Bundles
1. WHEN selecting a bundle, THE core SHALL pick messages in total order, skipping expired ones, whose summed encoded size is within a byte budget.
2. WHEN a message is ingested from a bundle, THE receiver SHALL store hops + 1.
3. Drill messages SHALL never be selected into a non-drill session and the reverse (selection takes a `drill` mode).

### R5 Sealed (family) messages
1. Given a passphrase, THE core SHALL derive deterministically a 16-byte lookup tag and a 256-bit AES-GCM key (PBKDF2-SHA-256, at least 200,000 iterations, fixed app salt).
2. Sealing SHALL use a caller-supplied 12-byte IV and prepend it to the ciphertext.
3. WHEN opened with a wrong passphrase, THE core SHALL return a failure and reveal nothing about the plaintext.

### R6 Wire
1. Bundle → CBOR → raw deflate (stored raw when that is smaller, flagged) → frames.
2. Each frame SHALL carry: format version, bundle ID (4 bytes), index, total, payload, CRC-32 over all preceding bytes.
3. Total frame size SHALL be at most 640 bytes; text form is base45 (alphanumeric-safe) so a QR code uses alphanumeric mode.
4. THE reassembler SHALL accept frames in any order, ignore duplicates and frames of other bundles once locked to one, reject frames whose checksum fails, and report progress (`have`, `total`).
5. EVERY valid single message at maximum length in any script SHALL encode to a one-frame bundle.
6. Decoding malformed or hostile input SHALL return a typed error and SHALL NOT throw, loop, or allocate more than a fixed cap (decompressed bundle at most 64 KiB).

### R7 Kinds
1. Message kinds SHALL sit behind one contract: `id`, numeric `code`, `priority`, `maxLifetimeSeconds`, `allowSealed`, `validate(message)`, strings in en and ja, `icon`.
2. Adding a kind SHALL require changing only its own file under `src/kinds/` and the generated registry; shared property tests SHALL run against every registered kind (property 15).
3. Initial kinds: `safe`, `need`, `notice`.

### R8 Determinism
1. Every `src/core` function SHALL be deterministic given its arguments. Time and randomness are parameters.
