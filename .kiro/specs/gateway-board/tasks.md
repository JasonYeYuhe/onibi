# Gateway and board — tasks

- [x] 1. `BoardStore` interface + in-memory store + store contract test suite (shared by every implementation)
- [x] 2. Handlers: bundle, board, pull, with limits, caps and read-only switch (G1 to G6 as tests)
- [x] 3. Vercel adapters in `api/`, `vercel.json`, headers (no-store on API, CSP) (`api/_lib/adapter.ts`, `api/*.js` bundled by `scripts/build-api.mjs`)
- [x] 4. Durable store spike (Vercel Blob); park and record if a human step is needed (`api/_lib/blobStore.ts`, `api/_lib/blobStore.test.ts`)
- [x] 5. Board screen: place list, passphrase lookup, local decrypt, reply
- [x] 6. Client sync (upload on online, pull replies) in the app
- [x] 7. Deploy and verify on the live URL (https://onibi-eta.vercel.app answers 200 and `/api/board?drill=1` returns stored DRILL messages, checked 2026-12-03; `vercel.json`, `scripts/build-api.mjs`)
- [x] 8. Hardening from the protocol audit: per-message IP limiting, entries cap per upload, global live-message cap, read limits, strict Ed25519, far-future rejection on the board (`api/_lib/handlers.ts`, `api/_lib/limits.ts`, `api/_lib/handlers.test.ts`)
- [x] 9. Public board filter driven by the kind contract, so a new kind needs no gateway change (`api/_lib/store.ts` `isPublicKind`, `api/_lib/publicKind.test.ts`)
- [x] 10. Family key API: the passphrase derives the lookup tag on the device; the gateway never sees it (`src/core/seal.ts`, `api/_lib/wire.ts`)
- [x] 11. Demo against the real gateway: Two Lanterns uploads DRILL flames and shows the real board (`tests/e2e/demo-gateway.spec.ts`, `src/ui/lanterns/TwoLanterns.tsx`)
