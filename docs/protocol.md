# Onibi wire protocol, version 1

This describes what the code in `src/core` does today. When the code and this file disagree, the code wins and this file is a bug. Any wire change updates this file in the same change.

All integers are unsigned. Sizes are bytes unless stated. Text is UTF-8.

## Layers

```
message (signed, CBOR array)        src/core/message.ts
  -> bundle entry [hops, message]   src/core/bundle.ts
    -> bundle (CBOR, optional deflate, 1 flag byte)
      -> frames (header, payload slice, CRC-32)   src/core/framing.ts
        -> base45 text, one QR code per frame      src/core/bytes.ts
```

## Message

A message is a CBOR array with fixed positions (no maps), so the encoding has exactly one canonical form. Encoder settings: no records, no tagged byte strings (`tagUint8Array: false`), so byte strings are plain CBOR major type 2.

| Index | Field | Type | Rule |
|---|---|---|---|
| 0 | version | uint | `1`. Any other value is rejected with `version`. |
| 1 | kind code | uint | Numeric code from the kind registry. Unknown code is rejected with `kind`. |
| 2 | createdAt | uint32 | Unix seconds. When the verifier is given a clock, at most 3600 s (`MAX_SKEW_SECONDS`) after it, else `future`. |
| 3 | expiresAt | uint32 | Unix seconds. Must be greater than createdAt and at most `maxLifetimeSeconds` of the kind after it. |
| 4 | drill | uint | `0` or `1`. |
| 5 | name | text or null | At most 32 bytes. |
| 6 | place | text or null | At most 48 bytes. |
| 7 | publicKey | bytes(32) | Ed25519 public key of the author. |
| 8 | tag | bytes(16) or null | Lookup tag of a sealed message, else null. |
| 9 | payload | text or bytes | Text when tag is null; `iv ‖ ciphertext ‖ gcmTag` bytes when tag is set. |
| 10 | signature | bytes(64) | Only in the wire form. Not part of the signed bytes. |

Elements 0 to 9 form the **signed array**. The **wire message** is the same array with the signature appended (11 elements).

- Signed bytes: CBOR encoding of the signed array.
- ID: `hex(SHA-256(signedBytes)[0..16])`, 32 lowercase hex characters. It is derived, never transmitted.
- Signature: `Ed25519(secretKey, "onibi/1" ‖ signedBytes)`. The domain prefix is the 7 ASCII bytes `6f6e6962692f31`. The prefix keeps a signature from being replayed in any other protocol that signs the same bytes.
- Public body: at most 360 bytes **and** at most 280 Unicode code points. No lone surrogates in any text field.
- Sealed payload: at least 28 and at most 388 bytes (360 + 28).
- A sealed message of a kind with `allowSealed = false` is rejected with `kind`. The kind's own `validate` runs last.
- One encoded message is at most 1024 bytes; anything longer is rejected before parsing.
- `decodeMessage` re-encodes the parsed message and requires byte equality with the input, so every single bit flip is detected (non-canonical encodings fail with `format`).

Verification failures: `format`, `version`, `kind`, `size`, `time`, `signature`, `id`, `future`.

`future` is the only failure that depends on the receiver's clock. Core has no clock, so it is checked only when the caller passes `now` to `verifyWire`, `verifyMessage`, `decodeMessage` or `decodeBundle`. `settle` (store) and `selectBundle` always drop or skip messages with `createdAt > now + 3600`; `ingestFromBundle` does so when given `now`. The gateway applies the same rule.

Signatures are verified with Ed25519 `zip215: false` (strict RFC 8032 encodings): a small-order public key cannot be used to forge a signature.

Hops, `receivedAt` and the delivered flag are **not** part of the message. They describe one device's copy and are never signed.

### Kinds shipped

| id | code | priority | max lifetime | sealed |
|---|---|---|---|---|
| safe | 1 | 50 | 259200 s (3 d) | yes |
| need | 2 | 90 | 172800 s (2 d) | yes |
| notice | 3 | 30 | 259200 s (3 d) | no |
| reply | 4 | 60 | 259200 s (3 d) | yes |

Codes are never reused or renumbered. The registry in `src/kinds/registry.ts` is the source of truth; this table can go stale.

### Sealed (family) messages

`src/core/seal.ts`. The passphrase is NFKC-normalised and trimmed, so full-width and half-width input agree.

1. `master = PBKDF2-HMAC-SHA-256(passphrase, salt = "onibi/1/family", 200000 iterations, 32 bytes)`
2. `tag = SHA-256("onibi/tag" ‖ master)[0..16]`
3. `key = SHA-256("onibi/key" ‖ master)`, used as an AES-256-GCM key
4. `payload = iv(12 random bytes) ‖ AES-GCM(key, iv, plaintext) ‖ gcmTag(16)`

The tag lets a receiver find family messages without trying every key. It is deterministic per passphrase, so anyone who sees the tag can tell that two messages share a passphrase. The server and carriers see only the tag and ciphertext. A wrong passphrase makes `open` return null.

## Bundle

A bundle is the unit of one exchange: a CBOR array `[1, [entry, ...]]` where each entry is `[hops, wireMessage]`.

- `hops` is the **sender's** hop count, 0 to 65535. The receiver stores `hops + 1`.
- At most 512 entries. The decompressed bundle is at most 65536 bytes.
- Stored form: one flag byte followed by the body. Flag `0` means raw CBOR, flag `1` means raw deflate (RFC 1951, no zlib header) of the CBOR. The encoder picks deflate only when it is strictly smaller.
- Decoding verifies every message. Entries whose message fails are dropped and counted as `rejected`. If nothing was dropped, re-encoding must reproduce the input exactly, so one bundle has one byte form.
- Decompression is bounded: the output buffer is one byte larger than the cap, and exceeding it is an error (`size`). This blocks decompression bombs. Input that is not valid deflate is `inflate`.
- Canonical form is checked only when no entry was dropped. When some entries fail verification, the surviving entries are accepted without a per-entry canonical check (each message is still verified, and a message's own canonical form is only enforced by `decodeMessage`). The signature and ID do not depend on the bundle's byte form, so this cannot make a bad message valid.
- An optional verify limit bounds signature work: entries past the limit are counted in `rejected` without being verified (the gateway uses 64).
- Errors: `empty`, `flag`, `size`, `inflate`, `format`, `version`.

### Selection

`selectBundle(store, now, budget, {drill})` takes messages in total order (priority descending, createdAt descending, id ascending), skipping expired messages, messages of the other drill mode and unknown kinds. The budget counts uncompressed CBOR entry bytes. An entry that does not fit is skipped and smaller later ones may still be taken.

The engine uses a budget of 5000 bytes for Pass (8 frames of payload, 8 × 627, minus 16 bytes of headroom) and 65472 bytes for the gateway upload.

## Frames

A bundle is cut into frames of at most 640 bytes. Layout, big-endian:

```
offset  size  field
0       1     frame version (1)
1       4     bundle id (random, same in every frame of one bundle)
5       2     index (0-based)
7       2     total (1 to 256)
9       n     payload slice (at most 627 bytes)
9+n     4     CRC-32 (IEEE, reflected 0xEDB88320) over bytes 0 to 8+n
```

- All frames except the last are full. The sender picks the frame size: 320, 480 or 627 bytes in total (payload 307, 467 or 614), or 640 (payload 627, the maximum, default of `splitFrames`). `parseFrame` rejects a non-last frame with any other payload length with `size`; the frame size is not signalled, receivers accept all of them. A bundle needs at most 256 frames (the Pass budget of about 5000 bytes needs 17 frames at 320).
- The reassembler locks onto the first frame's bundle id and total. Frames with another id or total are `foreign`; a repeat of an index is `duplicate`; a frame failing parse, version, CRC or index checks is `rejected`.
- The bundle id is only a session label. It is not a secret and carries no authentication; integrity of the content comes from the message signatures.

### Text form

Each frame is encoded with base45 (RFC 9285, alphabet `0-9 A-Z space $ % * + - . / :`) so it fits a QR code in alphanumeric mode. Two bytes become three characters, a trailing byte becomes two. A text longer than `ceil(640 * 3 / 2) + 2` characters is refused. The decoder rejects characters outside the alphabet, a length of 1 mod 3 and out-of-range groups.

A bundle that fits in one frame is shown as a single static QR code; otherwise the frames are shown as an animation and the receiver may start at any frame.

## Limits

| Name | Value |
|---|---|
| bodyBytes | 360 |
| bodyChars | 280 |
| nameBytes | 32 |
| placeBytes | 48 |
| frameBytes | 640 |
| bundleBytes (decompressed) | 65536 |
| storeCapacity | 200 |
| message bytes on the wire | 1024 |
| entries per bundle | 512 |
| frames per bundle | 256 |

## Store rules (not wire, but part of the behaviour peers rely on)

- A known ID keeps the lower hops and the earlier receivedAt.
- Expired messages (`expiresAt <= now`) are dropped.
- Over capacity, the lowest entries under the total order are evicted.
- The engine stores drill and real messages together and tags them by the signed `drill` flag. It only offers messages of the current mode in Pass and upload.
- Drill messages made by the engine live at most 24 hours.

## Worked example

Generated by `npx tsx scripts/protocol-example.ts`. Seed is 32 bytes of `07`, kind `safe`, drill, name `Aki`, place `Hotaru Hall`, body `We are safe.`, createdAt 1800000000, expiresAt 1800003600.

```
publicKey     ea4a6c63e29c520abef5507b132ec5f9954776aebebe7b92421eea691446d22c
signed bytes  (78 bytes)
  8a                          array(10)
  01                          version 1
  01                          kind code 1 (safe)
  1a 6b49d200                 createdAt 1800000000
  1a 6b49e010                 expiresAt 1800003600
  01                          drill
  63 416b69                   name "Aki"
  6b 486f746172752048616c6c   place "Hotaru Hall"
  5820 ea4a...d22c            publicKey (32 bytes)
  f6                          tag null
  6c 57652061726520736166652e payload "We are safe."
id            8b740bcf7cc9a194b33b97e0d8996adb
signature     60d427f943d5502cf8323e38926f8ac0a208475741a10960f99e3aac7f38b9a87fcb38411ca33fb9be485a57aaf7e6b2159c97a63aedbda919e23786b570d608
wire message  (144 bytes) 8b + the signed elements + 5840 + signature
bundle        (150 bytes) 00 | 82 01 81 82 00 <wire message>
                          flag 0 (raw), [1, [[0, message]]]
frame         (163 bytes) 01 deadbeef 0000 0001 <bundle> 5eea6edc
                          version 1, bundle id deadbeef, index 0, total 1, CRC-32
```

The frame as base45 text (what the QR code holds):

```
SA0I/LT9U000V50QJGYGG430W50DF3/E9Q00FPDUES+707C8WED3793WE6LET34AECGVDB74HI9ASCDYJ5G1P0V7PF3-5%OVO1944MS3O2MI*+3ZCD+.8ZU5FVDDZCGECDZCHQEN.CT%5A68- Q1NVN/Q$U5$F6$67O4E*FO421H1B5GKUBC60KE LV77PDL4VPIA8VSKULNR69W3BCFV4NM$ZJT0LL2U:GL-QSF1H-BER21TST+4
```

## Versioning

- The message version (element 0) and bundle version (first element) are both `1`. A decoder rejects any other value, so a future version needs a new decoder, not silent acceptance.
- The frame version byte is separate, also `1`.
- Adding a kind needs a new code and no wire change. Changing field positions, the domain prefix, the ID rule or a limit that shrinks is a version bump.

## Known limitations

- No forward secrecy and no sender anonymity: the public key is in every message, and the sealed tag links messages that share a passphrase.
- A passphrase can be brute-forced offline by anyone holding a sealed message. PBKDF2 with 200000 iterations slows this but a short passphrase is weak.
- Mass offline guessing: `/api/pull` returns every sealed message with its tag to anyone, and the PBKDF2 salt is fixed, so one guessed passphrase gives one tag that is compared against all messages at once. Use a long random passphrase (four or more random words). A per-family salt or a memory-hard function needs a wire change (see Future wire v2).
- Sealed payloads carry no associated data: AES-GCM does not bind the ciphertext to the message that carries it. Anyone can copy a ciphertext and tag into a new message signed with their own key, and holders of the passphrase will read it as coming from the copier. Re-attribution cannot show text the passphrase holders could not already read.
- Time is trusted from the device clock. A phone with a wrong clock can mint messages that others see as expired. A createdAt more than one hour ahead of the receiver's clock is rejected (`future`) wherever a clock is available; a sender whose clock runs more than an hour fast will not be accepted by the gateway.
- The 4-byte bundle id can collide when two phones show different bundles to one camera; the reassembler then reports `foreign` for the mismatch in total, but equal ids with equal totals would mix frames and fail at decode (the bundle is dropped, no bad message is accepted).
- Hops are unsigned and unauthenticated: a carrier can set any value.
- Delivery is never proven by the protocol; only a gateway acknowledgement marks a message delivered.

## Gateway rules (not wire)

- At most 64 entries are looked at per upload; the rest are reported as `upload_cap` (or counted in `dropped`).
- Per IP: 30 upload requests per minute, 120 messages per minute (charged per message), 120 reads per minute. Per author key: 20 messages per minute and 50 live messages. Counters for IPs and authors live in separate maps.
- `createdAt` must not be more than 3600 s ahead of the gateway clock (`future`), and `expiresAt` must not be later than `now + maxLifetimeSeconds` of the kind (`lifetime`). Drill messages are also dropped after 24 hours.
- The board holds at most 5000 live messages; past that the oldest ingested are evicted first (the Blob store does this during its prune sweep).
- The sweep for expired messages runs at most once per 30 seconds per instance.
- The public list returns unsealed messages only: notices, plus, while the board is in drill mode (default), unsealed drill messages of any kind. With `BOARD_PUBLIC_REAL=1` it returns unsealed notices (drill or not).

## Future wire v2 (not implemented)

- Bind the sealed payload to its message: use AES-GCM additional data `kindCode ‖ publicKey ‖ createdAt`.
- A per-family salt or a memory-hard KDF against mass offline guessing.
- Both change the wire format and need a version bump.
