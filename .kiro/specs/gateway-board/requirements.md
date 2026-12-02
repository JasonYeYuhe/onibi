# Gateway and board — requirements

Scope: `api/` (Vercel serverless functions) and the Dengonban board screen. Depends on the wire format in `.kiro/specs/core-protocol` and imports `src/core` for verification.

## Requirements (EARS)
1. WHEN a client POSTs a bundle to `/api/bundle`, THE gateway SHALL decode it with the core decoder, verify every message itself (signature, ID, size, time, kind), store the valid ones through `BoardStore`, and answer with accepted and rejected IDs and reasons. It SHALL never trust a client-supplied flag.
2. THE request body SHALL be at most 64 KiB; a larger body SHALL get 413 before parsing.
3. THE gateway SHALL rate-limit writes per IP and per author key, and cap live messages per author key.
4. WHEN a client GETs `/api/board?tag=<hex>`, THE gateway SHALL return the sealed messages with that tag. THE server SHALL store only tag and ciphertext for family messages and SHALL never see a passphrase.
5. WHEN a client GETs `/api/board?place=<text>` or no filter, THE gateway SHALL return public (unsealed) messages of kind `notice` only, newest first, at most 50, plus, while the board is in drill mode, unsealed drill-flagged messages of any kind.
6. WHEN a client GETs `/api/pull?since=<cursor>`, THE gateway SHALL return up to 50 sealed messages newer than the cursor so online phones can carry replies into a blackout.
7. By default (drill mode) THE public board SHALL show only unsealed drill-flagged messages (any kind); an environment switch `BOARD_PUBLIC_REAL=1` SHALL instead show unsealed notices, drill or not. Unsealed non-notice messages (`safe`, `need`, `reply`) SHALL NOT appear on the board outside drill mode. Drill messages SHALL be kept apart and expire after at most 24 hours.
8. WHERE `BOARD_READ_ONLY=1`, THE gateway SHALL reject writes with 503 and a plain message.
9. THE board screen SHALL render message text as text only; SHALL let a family member enter a passphrase, derive the tag locally, fetch, decrypt locally, and reply (sealed with the same passphrase, signed by a browser identity).
10. Responses SHALL be JSON with wire messages as base64url of the encoded message; errors SHALL carry a short code and a human sentence.
11. `BoardStore` SHALL be an interface with an in-memory implementation for tests and one durable implementation chosen on a short spike (Vercel Blob first).
