# Protocol audit (kiro-cli, protocol-auditor)

- Date: 2026-12-02 23:41:07 JST
- Tool: kiro-cli 3.8.1, agent `protocol-auditor` (workspace agent, now loaded from `.kiro/agents/protocol-auditor.json`; see docs/kiro-evidence.md for why)
- Command: `kiro-cli chat --agent protocol-auditor --no-interactive --trust-tools=read,fs_read --trust-workspace "Audit src/core and api against the specs and report."`
- Wall time: 3m17s. Exit code 0. Output below is verbatim stdout; no tool other than read was trusted.

---

I'll start by listing the source directories and the specs.
I found two high-severity problems: far-future `createdAt` messages are never rejected, and the gateway's write limits can be bypassed. Everything else is medium or low. I changed no files.

The read tool gave me no line numbers, so locations are file plus function or symbol. I can pin exact lines if you want them.

## Findings

| Sev | Location | What is wrong | Suggested fix |
|---|---|---|---|
| High | `src/core/message.ts` `checkRules`; `src/core/store.ts` `ingestFromBundle`, `settle`; `api/_lib/handlers.ts` `handleBundle` | Nothing rejects a far-future `createdAt`. A `need` message (priority 90) with `createdAt` near 2^32 and `expiresAt` up to 2 days later stays valid until about 2096. It sorts first in the total order (priority, then `createdAt` descending), so about 200 such messages evict every real message on every phone that carries them. On the gateway it never expires and sits at the top of the newest-first board. `protocol.md` lists this only as a wrong-clock limitation. | Pass `now` into `settle`, `ingestFromBundle` and `selectBundle`, and drop messages with `createdAt > now + skew` (for example 1 hour). Make the gateway reject them too. Cap the gateway's effective expiry at `now + kind.maxLifetimeSeconds` for all messages, not only drill. |
| High | `api/_lib/handlers.ts` `handleBundle`, `LIMITS_GW` | Limits are easy to bypass, which fails requirement 3. The IP limit counts bundles, not messages, and a bundle can hold 512 entries. The author limit and the 50-message cap are per key, and keys are free. That allows about 15,000 stored messages per minute per IP. There is no global cap. | Charge the IP limiter per message. Cap the entries accepted per upload. Add a global live-message cap with eviction. |
| Medium | `api/_lib/limits.ts` `MemoryRateLimiter.hit` | When the map passes 10,000 keys it calls `windows.clear()`. Author keys are attacker-minted, so one upload of valid messages under many keys resets every counter, including the IP's own. | Evict only expired windows, or use a bounded LRU. Keep IP and author keys in separate maps. |
| Medium | `api/_lib/handlers.ts` `handleBoard`, `handlePull`; `api/_lib/blobStore.ts` `prune`, `listAll` | The GET endpoints have no rate limit. Each GET calls `store.prune`, which lists the whole `e/` prefix in Blob. Anonymous reads can run up Blob operations and latency. | Rate-limit reads. Run `prune` at most once per N seconds per instance, or from a cron job. |
| Medium | `src/core/bundle.ts` `decodeBundle` → `verifyWire`; `api/_lib/handlers.ts` `handleBundle` | A 64 KiB bundle can hold 512 entries, each costing an Ed25519 verification. Then the handler verifies each message a second time through `deps.verifyMessage`. That is up to 1,024 verifications per request, and the limiter counts one hit. | Cap entries per gateway upload. Skip the second verification (the decoder already produced verified messages), or make it check only gateway-specific rules. |
| Medium | `api/_lib/handlers.ts` `handlePull`; `src/core/seal.ts` | `/api/pull` returns every sealed message with its tag to anyone, as the spec requires. The PBKDF2 salt is fixed, so each guessed passphrase gives one tag that can be compared against every message at once. This is mass offline guessing. `protocol.md` mentions brute force only for someone who holds a single message. | Document it as a known limitation. Enforce or generate strong passphrases in the UI, for example 4 or more random words. Consider a higher iteration count or Argon2 in a later wire version. |
| Medium | `src/core/seal.ts` `deriveFamilyKeys`; `src/core/index.ts` | The public barrel exports `deriveFamilyKeys(passphrase, iterations = 200_000)` and accepts any value of 1 or more. Requirement R5.1 says at least 200,000. A caller passing a small value would produce weak keys and tags that don't match other devices. | Export only the one-argument form. Keep the iteration parameter in a test-only module, or throw below 200,000 unless explicitly in test mode. |
| Medium | `api/_lib/handlers.ts` `handleBoard`; `api/_lib/store.ts` `publicByPlace` | The public board filters on `tag === null`, not on kind. Requirement 5 says "public (unsealed) notices". An unsealed `safe` or `need` message with a name, place and body is published too, in drill mode or when `BOARD_PUBLIC_REAL=1`. The `drill` flag is signed but chosen by the author, so any author can get onto the default board by setting it. | Confirm what "notices" means. If it means kind `notice`, filter on that kind in the handler and the stores. Otherwise have the UI refuse to send unsealed `safe` and `need`. |
| Low | `src/core/seal.ts` `seal` | A fresh IV can't be enforced in core. It only checks the IV is 12 bytes. Reusing an IV with the same key breaks AES-GCM. I did not audit the call site, so I can't confirm the app uses 12 fresh random bytes per message. | Check the caller (`crypto.getRandomValues(new Uint8Array(12))` for each seal) and add a test there. |
| Low | `src/core/seal.ts` `seal`, `open` | AES-GCM has no associated data. Anyone can copy a ciphertext and its tag into a new message signed with their own key, kind and expiry. Receivers who hold the passphrase can open it, so the text shows up attributed to the copier. | Use `additionalData = kindCode ‖ publicKey ‖ createdAt`. This changes the wire format, so it needs a version bump. |
| Low | `src/core/message.ts` `cborDecode` | The design asks for CBOR depth and item caps. Only total input size is capped, at 64 KiB. Deep nesting would throw a stack overflow that `try/catch` turns into `undefined`. I did not verify how cbor-x allocates for a huge declared array length. | Add a test with a deeply nested array and one declaring a very large length. Add an explicit depth check if either misbehaves. |
| Low | `src/core/bundle.ts` `decodeBundle` | `inflateSync` is given an output buffer of cap + 1. If fflate throws on overflow, an oversized bundle returns `inflate`, not `size` as `protocol.md` says. Only an output of exactly cap + 1 bytes returns `size`. I haven't confirmed fflate's behaviour. | Test an inflate bomb and align the error code with `protocol.md`. |
| Low | `src/core/bundle.ts` `decodeBundle` | The canonical re-encode check runs only when `rejected === 0`. With any dropped entry, the surviving entries are not checked individually for canonical form. | Accept it and say so in `protocol.md`, or check each entry's bytes. |
| Low | `src/core/framing.ts` `parseFrame` | Frames that are not the last may carry fewer payload bytes than `FRAME_PAYLOAD_MAX`. `protocol.md` says every non-last frame carries exactly that many. | Enforce it in the reassembler, or relax the doc. |
| Low | `docs/protocol.md` Frames section | The doc says 623 payload bytes. The layout (9 + n + 4 ≤ 640) and `FRAME_PAYLOAD_MAX` in the code give 627. By the doc's own rule, the doc is wrong. This also affects the "8 frames" budget text. | Change 623 to 627 and recompute the budget text. |
| Low | `src/core/message.ts` `verifyWire` | As I recall, noble's `ed25519.verify` defaults to `zip215: true`, which accepts small-order public keys. A forged signature under such a key is harmless for real users but not strict RFC 8032. | Check the installed version's docs. Pass `{ zip215: false }` if it applies. |
| Low | `api/_lib/store.ts` `MemoryBoardStore` | Sorting uses `localeCompare`, while the cursor filter uses `>`. The two orders happen to agree for this cursor format, but `localeCompare` depends on the runtime's locale. | Use a plain code-unit comparison. |
| Low | `api/_lib/adapter.ts` `clientIp` | It uses the leftmost `x-forwarded-for` entry. That is safe on Vercel, which overwrites the header, and spoofable anywhere else. | Add a comment, or prefer a platform-set header. |
| Low | `api/` | Only the generated `api/bundle.js`, `board.js` and `pull.js` exist, at about 1.5 MB each and gitignored. The design's thin adapter sources (`api/bundle.ts` and the others) are not in the directory. I audited `_lib`, not the deployed bundles. | Confirm `scripts/build-api.mjs` builds from `adapter.ts`. Check that the build matches this source. |

## Checks that passed

1. **Signed fields.** `signedArray` in `message.ts` covers all ten fields: version, kind code, `createdAt`, `expiresAt`, drill, name, place, public key, tag and payload. The ID hashes those bytes and the signature covers the same bytes with the prefix. Hops and `receivedAt` live only in `Envelope` and are never encoded into the message. The ID is recomputed on decode, and `verifyMessage` also compares it against the stored `id` (reason `id`).
2. **Verification.** `verifyWire` and `checkRules` do the following:
   - Check the `onibi/1` prefix, UTF-8 byte limits for name, place and body, and the 280 code-point limit.
   - Reject lone surrogates and enforce the lifetime and `allowSealed` rules.
   - Run the sealed payload bounds of 28 to 388 bytes and the kind's `validate` last.
   - `decodeMessage` caps input at 1024 bytes and requires a canonical re-encode.
   - The largest sealed message by my arithmetic is about 616 bytes as a one-entry bundle, which fits in one frame.
3. **Purity of `src/core`.** I found no clock, `Math.random`, DOM, network or storage in the non-test files. `seal.ts` uses WebCrypto only for PBKDF2 and AES-GCM. `testkit.ts` imports fast-check and is outside the barrel.
4. **Decoders.** Typed errors and caps:
   - `decodeBundle` checks input size before inflating and caps inflated size at 64 KiB + 1.
   - It caps entries at 512 and hops at 65,535.
   - `textToFrame` checks text length before base45 decoding.
   - `parseFrame` checks size, CRC and index.
   - `base45Decode` and `fromHex` return typed failures, and the reassembler holds at most 256 parts.
   - On the gateway, the body is capped at 64 KiB before parsing, both from `Content-Length` and while streaming. Decode failures return 400 and a store failure returns 503.
5. **Sealed messages.** PBKDF2 uses 200,000 iterations by default (see the medium finding on the parameter). The IV is caller-supplied and checked for 12 bytes. `open` returns `null` on every failure. `api/_lib` never receives a passphrase or plaintext. The only inputs are bundles, a 32-hex `tag` and a `place`, and no code logs or echoes them.
6. **Gateway trust.** `handleBundle` reads no client flag. It decodes with the core decoder, then verifies each message again, and `drill` comes from the signed field. The `BOARD_*` switches come from the environment. The tag and pull responses filter to sealed messages, and the default board filters to drill messages (G2, G3).

## Not audited
- `*.test.ts` files, the specs for kinds and PWA, `scripts/` and `src/app`/`src/ui`.
- `api/*.js` bundles.
- Whether tests actually cover G1 to G6.
