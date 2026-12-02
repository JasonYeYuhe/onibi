# Core protocol — design

## Layout (`src/core`)
`types.ts` shared types · `bytes.ts` hex/base45/CRC-32 · `identity.ts` · `message.ts` (build, encode, decode, verify) · `kinds.ts` (contract + registry interface; implementations in `src/kinds`) · `store.ts` · `bundle.ts` (select, encode, decode) · `framing.ts` (split, text codec, reassembler) · `seal.ts` (passphrase crypto) · `index.ts` barrel.

Libraries: `@noble/curves/ed25519`, `@noble/hashes/sha2`, `cbor-x`, `fflate`, WebCrypto (`globalThis.crypto.subtle`) for PBKDF2 and AES-GCM.

## Data model
Signed fields, as a CBOR array with fixed positions (no maps, so encoding is canonical):
`[version=1, kindCode, createdAt, expiresAt, drill(0|1), name|null, place|null, publicKey(32 bytes), tag(16 bytes)|null, payload]`
`payload` is a UTF-8 string when `tag` is null, and bytes (`iv ‖ ciphertext ‖ gcmTag`) when it is set.
Wire message: the same array with the 64-byte signature appended as element 10.
`id = hex(sha256(signedBytes)[0..16])`; `signature = ed25519(sk, "onibi/1" ‖ signedBytes)`.
Envelope: `{ hops: number, receivedAt: number }` kept beside the message in the store, never in the signed bytes.

Bundle (CBOR): `[1, [[hops, wireMessage], ...]]`. Compressed form: first byte `0` raw or `1` deflate, then the bytes. Frame: `[ver 1B][bundleId 4B][index u16][total u16][payload ≤ 627B][crc32 u32]`, base45 text.

## Key interfaces
```ts
type Kind = 'safe' | 'need' | 'notice';            // extended by the kind registry
interface SignedFields { version: 1; kind: string; createdAt: number; expiresAt: number; drill: boolean;
  name: string | null; place: string | null; publicKey: Uint8Array; tag: Uint8Array | null; payload: string | Uint8Array }
interface Message extends SignedFields { id: string; signature: Uint8Array }
interface Envelope { hops: number; receivedAt: number }
type Store = ReadonlyMap<string, { message: Message; env: Envelope }>;
type VerifyResult = { ok: true; message: Message } | { ok: false; reason: 'format'|'version'|'kind'|'size'|'time'|'signature'|'id' };
```
Functions: `identityFromSeed(seed)`, `createMessage(identity, fields)`, `encodeMessage`, `decodeMessage(bytes): VerifyResult`, `verifyMessage`, `emptyStore`, `ingest`, `mergeStores`, `prune(store, now)`, `evict(store, cap)`, `settle(store, now, cap)`, `selectBundle(store, now, budget, {drill})`, `encodeBundle`, `decodeBundle`, `splitFrames(bytes, bundleId)`, `frameToText`, `textToFrame`, `createReassembler()`, `deriveFamilyKeys(passphrase)`, `seal`, `open`.

## Correctness properties (fast-check, `*.pbt.test.ts`)
Numbers follow `docs/BRIEF.md` section 6.
- P1 `mergeStores` commutative, associative, idempotent.
- P2 merge under capacity loses no valid unexpired message.
- P3 `evict(merge(evict(A),B)) = evict(merge(A,B))`.
- P4 `prune` commutes with merge.
- P5 `decodeBundle(encodeBundle(b)) = b`: empty bodies, maximum bodies, arbitrary Unicode (including lone-surrogate-free full-range code points and combining marks).
- P6 reassembly from any permutation with any duplication gives the original; frames from two bundles never complete a bundle.
- P7 a frame with any single corrupted byte is rejected and never alters an assembled bundle.
- P8 flipping any single bit of an encoded signed message makes `decodeMessage` fail (or yields a different valid message only if it re-signs, which is impossible without the key).
- P9 `id` is a pure function of signed fields; envelope never affects it.
- P10 `selectBundle` stays within budget, excludes expired, follows total order.
- P11 every valid maximum-length message in any script encodes to exactly one frame.
- P12 `open(seal(x, p), p) = x`; wrong passphrase fails; `tag(p)` deterministic.
- P13 hop count never decreases along a path; stored value is the minimum seen.
- P14 (transport, in `src/transports/qr`) frame → QR matrix → pixels → production decoder → same frame.
- P15 every registered kind passes the kind contract suite.

## Error handling
All decoders return typed results. Hostile input: length caps before allocation; inflate with an output cap; CBOR depth and item caps.

## Decisions
- Single message needs no protocol change: a bundle of one message. Keeps one code path.
- Hop count sits in the bundle, not the message, so relaying never invalidates a signature.
- `have-digest` (P2 item 15) is out of scope; the wrapper format reserves the version byte for it.

## Changes during build
Where the implementation deliberately differs from the design above.
- **`decodeBundle` verifies and drops.** It verifies every entry itself (one Ed25519 check per message) and drops failures, returning the count as `rejected`, instead of failing the whole bundle. It takes the receiver's clock and an entry cap (`src/core/bundle.ts`, `decodeBundle(bytes, kinds, now?, verifyLimit)`).
- **Far-future rule.** The design had no clock check. The protocol audit (`docs/audits/protocol-audit.md`) showed a far-future `createdAt` could outlive everything and evict real messages. Now `createdAt > now + MAX_SKEW_SECONDS` (3,600 s) fails with `future` (`src/core/message.ts`), `selectBundle` skips such messages, and the gateway applies the same rule. Tested in `src/core/harden.test.ts`.
- **Strict signatures and fixed key cost.** Ed25519 verification is strict, and the family key derivation uses 200,000 PBKDF2 iterations with no caller override (`src/core/seal.ts`).
- **Public kinds are those that cannot be sealed.** The design listed `notice` as the public kind. A kind is public exactly when `allowSealed` is false (`src/kinds/contract.ts`, `isPublicKind` in `api/_lib/store.ts`).
- **Kinds come from a kit, not a hand-edited union.** `Kind` is no longer the literal `'safe' | 'need' | 'notice'`. Each kind is a spec under `.kiro/specs/kinds/`, scaffolded by `scripts/scaffold-kind.mjs` into `src/kinds/<id>.ts` and the generated `src/kinds/registry.ts`. Five kinds ship: safe, need, notice, reply, roadclosed.
- **Frame size is a setting.** The design fixed the frame payload at 627 bytes. `splitFrames` takes a size, and the user chooses 320, 480 or 627 bytes (`src/app/engine.ts`, `src/app/engine.types.ts`, `src/core/framing.sizes.pbt.test.ts`).
- **Hooks live in agent JSON for the CLI.** `.kiro/hooks/*.json` files do not fire under kiro-cli 3.8.1; the CLI reads hooks from `.kiro/agents/*.json` (`.kiro/agents/onibi-builder.json`, `scripts/hook-when.mjs`). The IDE-format files are kept. See `docs/kiro-evidence.md`.
- **P11 is parameterised by frame size.** `src/core/framing.sizes.pbt.test.ts` checks that a frame never exceeds the chosen size and that bytes that fit make one frame; a maximum message fits one frame at 627 bytes, and smaller settings may split it across frames.
