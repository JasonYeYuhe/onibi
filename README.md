# Onibi 鬼火

**When the network dies, the messages walk.**

Onibi is an offline-first web app for communication blackouts. Phones hand signed messages to each other by showing and scanning animated QR codes. Messages hop from person to person until one carrier reaches signal and delivers them to a public board (the *Dengonban*, 伝言板), where family can find them and reply. There is no account, no install and no radio pairing; the only permission is the camera.

It resurrects FidoNet-style store-and-forward networking (1984) for disaster response: phones are the nodes, people are the links, QR codes are the modems.

Built with [Kiro](https://kiro.dev) for Kiroween 2026, in the Resurrection category. Licence: MIT.

- Live app: https://onibi-eta.vercel.app
- Video: `TODO(human)` add the YouTube link after upload
- Repository: https://github.com/JasonYeYuhe/onibi

## Try it in 30 seconds (for judges)

1. **Laptop only: Two Lanterns.** Open https://onibi-eta.vercel.app and press "Light the lanterns". Two virtual phones appear in one tab. Write a message on Phone A, press Pass, and watch Phone B receive it. The frames really are drawn as QR pixels and read back by the production decoder; no network is used. "Load drill data" fills the lanterns with five fictional DRILL messages so nothing has to be typed.
2. **The board.** Open the Board screen (Dengonban). Public notices show by place. For a family message, type its passphrase (合言葉) into the family box: the passphrase derives the lookup tag on your device and the message is decrypted locally. `TODO(human)`: seed one family message on the live board and write its passphrase here; the live board was empty when this README was written.
3. **Two phones.** Open the same URL on two phones while online (once), switch both to airplane mode, then use Pass on one and Catch on the other. Step-by-step checklist: [docs/PHONE_TEST.md](docs/PHONE_TEST.md). On iPhone, use Safari.

Language switch (English / 日本語) is in Settings.

## Setup

Requires Node.js and npm (the repo is tested with npm; the lock file is `package-lock.json`).

```
npm ci
npm run dev
```

Scripts (`package.json`):

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server (copies the self-hosted ZXing WASM first) |
| `npm run build` | `tsc --noEmit` then `vite build` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest: unit and property tests |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run build:vercel` | Build plus the esbuild bundles of the serverless functions in `api/` |

The gateway reads environment variables listed in [.env.example](.env.example): `BOARD_STORE` (`memory` or `blob`), `BLOB_READ_WRITE_TOKEN`, `BOARD_READ_ONLY`, `BOARD_PUBLIC_REAL`. No secret is stored in the repository.

## Architecture

The core is a pure TypeScript library with no DOM, network, storage, clock or randomness of its own. The phone app, Two Lanterns and the gateway all run the same verified code.

```
src/core        message, identity, store (merge, expiry, eviction), bundle codec, framing, seal
src/kinds       message kinds behind one contract (generated registry)
src/transports  QR frames <-> pixels, camera and WASM decoder
src/storage     IndexedDB for the store and the identity
src/app         engine ("Lantern"), sync, gateway client, routing
src/ui          React screens, Ghost and Flame, Two Lanterns
src/i18n        en.json and ja.json, identical keys
api, server     gateway and board (Vercel serverless functions behind a BoardStore interface)
```

Dependency direction: `core` <- `transports`, `storage` <- `app`, `ui`; `api` imports `core` to verify. Details: [.kiro/steering/structure.md](.kiro/steering/structure.md).

```mermaid
flowchart LR
  K[Kindle: write and sign] --> S[(Store on phone A)]
  S -->|bundle, CBOR, deflate, frames, base45| Q[Animated QR codes]
  Q -->|camera, ZXing WASM| S2[(Store on phone B)]
  S2 -->|carried as the owner walks| S3[(Store on carrier C)]
  S3 -->|POST bundle when online| G[Gateway: verifies every signature]
  G --> B[(Board)]
  B -->|lookup by tag or place| F[Family reads on the board]
  F -->|sealed reply| B
  B -->|pull when online| S3
```

## The protocol in 10 lines

Full description with a worked example: [docs/protocol.md](docs/protocol.md).

1. A message is a CBOR array with fixed positions (version, kind, createdAt, expiresAt, drill flag, name, place, public key, tag, payload), signed with Ed25519 over `"onibi/1"` plus the signed bytes.
2. The message ID is the first 16 bytes of the SHA-256 of the signed bytes. Hop count and receive time are per-copy and never signed.
3. Public body: at most 360 bytes and 280 characters. Sealed payload: at most 388 bytes.
4. A store is a grow-only set keyed by ID; merging keeps the lower hop count; expired messages are pruned; over capacity (200) the lowest under a total order (priority, then newest, then ID) are evicted.
5. A bundle is `[1, [[hops, message], ...]]` in CBOR, deflated when that is smaller, at most 512 entries.
6. A bundle is cut into frames of at most 640 bytes with bundle id, index, total and CRC-32.
7. Each frame is base45 text, one QR code in alphanumeric mode. One frame is a static code; several loop as an animation, received in any order.
8. Family messages: a passphrase goes through PBKDF2-SHA-256 (200,000 iterations) to a lookup tag and an AES-256-GCM key, both derived on the device.
9. The gateway decodes with the same core code, verifies every message, enforces size, clock and rate limits, and stores only what is valid.
10. A reply is another sealed message; any online phone pulls it and carries it back.

## Tests

Counts from `npm test` on 2026-12-03: 235 passed, 7 skipped (28 test files ran, 1 skipped). The skipped ones are the Vercel Blob store contract tests, which need a Blob token. There are 11 Playwright tests (`npm run test:e2e`, counted by `grep`, not run for this README).

- **Unit tests** sit next to the source as `*.test.ts`.
- **Property-based tests** (fast-check) are `*.pbt.test.ts`:
  - P1 store merge is commutative, associative, idempotent (`src/core/store.pbt.test.ts`)
  - P2 no valid unexpired message is lost under capacity
  - P3 eviction commutes with merge; P3b eviction keeps exactly the top `cap`
  - P4 pruning commutes with merge
  - P5 `decode(encode(x)) = x` for messages and bundles (`message.pbt.test.ts`, `bundle.pbt.test.ts`)
  - P6 frames reassemble from any permutation with duplicates and never complete from two bundles (`framing.pbt.test.ts`)
  - P7 a corrupted frame is rejected and never alters a bundle
  - P8 every single bit flip of a signed message fails verification (also run exhaustively)
  - P9 the ID is a pure function of the signed fields
  - P10 bundle selection respects budget, expiry, drill mode and order (`bundle.pbt.test.ts`)
  - P11 the largest valid message in ASCII, Japanese and emoji fits one frame
  - P12 family seal round trip; wrong passphrase fails; tag is deterministic (`seal.pbt.test.ts`)
  - P13 hop count after ingest is the minimum seen
  - P14 real QR round trip: frame to QR matrix to pixels to the production ZXing decoder (`src/transports/qr/roundtrip.pbt.test.ts`)
  - P15 every registered kind satisfies the kind contract (`src/kinds/contract.pbt.test.ts`)
  - Engine properties in `src/app/engine.pbt.test.ts`
- **End-to-end** (`tests/e2e`): Two Lanterns exchange, sealed messages, routes in both languages, accessibility basics, and an offline test (service worker active, precache holds the WASM, network off, reload, full exchange, no request to a third-party origin).

## Security model and limitations

Read this before relying on Onibi.

- **One online visit first.** The page must have been opened once while online; after that it works offline. Browsers can evict an unused page's offline cache. This is a preparedness tool (hence Drill mode), not something to discover during a blackout.
- **Signatures prove the same device wrote a message, not who a person is.** There is no identity verification. Anyone can type any name.
- **Family messages are protected by the passphrase alone.** Anyone who knows it can read them. The server and carriers only see a tag and ciphertext.
- **Mass offline guessing.** The board returns every sealed message with its tag to anyone, and the PBKDF2 salt is fixed, so one guessed passphrase can be tested against all messages at once. Use a long random passphrase (four or more random words). Fixing this needs a wire change (see "Future wire v2" in docs/protocol.md).
- **AES-GCM is not bound to its message.** There is no associated data, so someone can copy a ciphertext into a new message signed with their own key. Holders of the passphrase would read it as coming from the copier. It cannot reveal text they could not already read.
- **Tags link messages.** Messages sharing a passphrase share a tag. There is no forward secrecy and no sender anonymity.
- **Clocks and hops are trusted.** A message dated more than one hour ahead of the receiver's clock is rejected; a phone with a wrong clock can mint messages others see as expired. Hop counts are unsigned and any carrier can set them.
- **Small messages only.** 360 bytes of text, no media.
- **Gateway limits are best effort.** Rate limits are held in memory per serverless instance, so they are not a global guarantee. The board has a 5,000 message cap, a 64-entry verify cap per upload, and by default shows only drill messages and notices.
- **Delivery is never proven by the protocol.** Only a gateway acknowledgement marks a message delivered, and the app says "simulated" in Two Lanterns.
- **Untrusted input.** Messages render as text, never HTML. The app makes no request to third-party origins at runtime; fonts, icons and the WASM decoder are self-hosted. A strict Content-Security-Policy is set in `vercel.json`.

Audits that found real issues are kept in [docs/audits](docs/audits).

## Accessibility

Targets are at least 48 px (checked by an end-to-end test at 44 px minimum), controls are native buttons and links, colour never carries meaning alone, motion stops under `prefers-reduced-motion`, and the page language follows the locale. A read-only review agent produced [docs/audits/a11y-i18n-review.md](docs/audits/a11y-i18n-review.md) and each finding was resolved as fixed, won't fix, or false positive. The animated QR can flash several times a second; its speed is adjustable in Settings. Not tested with a real screen reader: `TODO(human)` if time allows.

## Languages

English and Japanese, with identical keys in `src/i18n/en.json`, `src/i18n/ja.json` and the namespace files under `src/i18n/ns/`. A test checks parity and a hook script (`scripts/check-i18n.mjs`) checks it on save. The Japanese text has not had a native-speaker review.

## Add a message kind

A kind is one spec file in `.kiro/specs/kinds/` (copy `_template.md`). Saving it runs `scripts/scaffold-kind.mjs`, which generates `src/kinds/<id>.ts` and regenerates the registry, and the shared contract test then covers it. See [.kiro/steering/add-a-message-kind.md](.kiro/steering/add-a-message-kind.md). The `roadclosed` kind was added this way.

## How Kiro was used

Everything from the specs onward was built in Kiro (Kiro Crew and Kiro CLI). The honest record is [docs/kiro-log.md](docs/kiro-log.md) and [docs/kiro-evidence.md](docs/kiro-evidence.md); the write-up is [docs/submission/kiro-writeup.md](docs/submission/kiro-writeup.md).

| Kiro feature | Where to look |
|---|---|
| Spec-driven development | `.kiro/specs/core-protocol`, `pwa`, `gateway-board` (requirements, design with correctness properties, tasks) and `.kiro/specs/kinds` |
| Steering | `.kiro/steering/` (product, tech, structure, kiroween always on; `design-language`, `protocol-invariants` file-scoped; `add-a-message-kind` manual) |
| Hooks | `.kiro/hooks/*.json` (IDE format) and the `hooks` block of `.kiro/agents/onibi-builder.json` (the format the CLI actually runs); scripts in `scripts/` |
| Custom agents | `.kiro/agents/` (`protocol-auditor`, `a11y-i18n-reviewer`, `demo-director`, `onibi-builder`) |
| MCP | Playwright and Context7 servers declared in `.kiro/agents/onibi-builder.json` |
| Property-based testing | The `*.pbt.test.ts` files; results in the log |
| Message-kind kit | `.kiro/specs/kinds/`, `scripts/scaffold-kind.mjs`, the steering file above |
| Audits by the agents | [docs/audits/protocol-audit.md](docs/audits/protocol-audit.md), [docs/audits/a11y-i18n-review.md](docs/audits/a11y-i18n-review.md) |
| Powers | Looked at, none adopted; reasons in [docs/kiro-evidence.md](docs/kiro-evidence.md) |

Provenance: this brief ([docs/BRIEF.md](docs/BRIEF.md)) and the first four steering files were drafted before the Kiro session with another assistant; specs, hooks, agents, MCP configuration and all code are Kiro's.

## Licence and notices

MIT, see [LICENSE](LICENSE). Bundled fonts (SIL OFL 1.1) and other non-code assets: [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md).
