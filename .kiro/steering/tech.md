---
inclusion: always
---
# Onibi — technology

These are defaults. If a default fails a 30-minute spike, switch, and record the decision and the reason in `docs/kiro-log.md`. Check library APIs against current documentation before using them; do not rely on memory for version-specific details.

## Stack
- TypeScript (strict), React, Vite, Tailwind CSS. npm as the package manager (pnpm and bun are not installed on this machine).
- PWA: `vite-plugin-pwa` (Workbox). Every asset the app needs is precached, including WASM and fonts.
- Core protocol: pure TypeScript in `src/core`, no DOM, no network, no storage.
- Crypto: Ed25519 signatures and SHA-256 via the audited `@noble` libraries (synchronous, same behaviour in browser and Node tests). AES-GCM and PBKDF2 via WebCrypto for passphrase-encrypted messages.
- Encoding: CBOR for the wire format, deflate for compression, an alphanumeric-safe encoding (base45-style) inside QR codes.
- QR: generate with a small dependency-free encoder; scan with a WASM ZXing-based decoder behind the standard `BarcodeDetector` interface (native where it exists, WASM elsewhere).
- Storage: IndexedDB. Ask for `navigator.storage.persist()`.
- Gateway and board: Vercel serverless functions in `/api`, behind a `BoardStore` interface with an in-memory implementation for tests. Pick the simplest durable store on the Vercel Hobby plan that can be provisioned from the CLI.
- Tests: Vitest, fast-check for property-based tests, Playwright for end-to-end.
- Hosting: Vercel. Repo: public on GitHub.

## Commands (keep these working at all times)
- `npm run dev`, `npm run build`, `npm run preview`
- `npm run typecheck`, `npm run lint`
- `npm test` (unit and property tests), `npm run test:e2e`

## Quality gates before any push to `main`
Typecheck, lint, unit and property tests all green. The production build works fully offline (verified in a browser with the network disabled).

## Known pitfalls
- iOS Safari has no native `BarcodeDetector`. The WASM decoder must be self-hosted and precached: a decoder that fetches its `.wasm` from a CDN breaks offline, which breaks the whole product.
- Camera: HTTPS only, start from a user gesture, `<video playsinline muted>`, rear camera via `facingMode: "environment"`, handle permission denial with a clear recovery path.
- Keep QR density modest (roughly 400–600 bytes per frame, large modules, high contrast, a quiet zone) so a phone can read another phone's screen in poor light. Use a screen wake lock during transfers.
- Fonts and icons are self-hosted. No request to any third-party origin at runtime.
- No vibration API on iOS: never make haptics the only feedback.
- Japanese text is three bytes per character in UTF-8: measure size limits in bytes, not characters.

## Security rules
- No secrets in the repo. Environment variables only; `.env*` is gitignored; maintain `.env.example`.
- The gateway verifies every signature and size limit itself and never trusts the client. Rate-limit writes.
- The server never sees a family passphrase or plaintext of a family message.
- Messages are untrusted input everywhere: render as text, never as HTML.
