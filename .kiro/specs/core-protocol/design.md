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
