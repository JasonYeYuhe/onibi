# Onibi 鬼火

**When the network dies, the messages walk.**

Onibi is an offline-first web app for communication blackouts. Phones hand signed messages to each other by showing and scanning animated QR codes. Messages hop from person to person until one carrier reaches signal and delivers them to a public board (the *Dengonban*, 伝言板), where family can find them and reply. There is no account, no install and no radio pairing; the only permission is the camera.

It resurrects FidoNet-style store-and-forward networking (1984) for disaster response: phones are the nodes, people are the links, QR codes are the modems.

Built with [Kiro](https://kiro.dev) for Kiroween 2026, in the Resurrection category. Licence: MIT.

- Live app: https://onibi-eta.vercel.app
- Video (2:16): https://youtu.be/5bpZeBeQWF0
- Repository: https://github.com/JasonYeYuhe/onibi

## Try it in 30 seconds (for judges)

1. **Laptop only: Two Lanterns.** Open https://onibi-eta.vercel.app. Two virtual phones are on the first screen, in one tab.
   1. Press "Load drill data". Phone A gets five fictional DRILL flames, so nothing has to be typed. One of them is sealed with the public demo passphrase `onibi-demo`.
   2. Press "Pass to Phone B". The frames are drawn as QR pixels and read back by the production decoder; no network is used for this step.
   3. Press "Phone A reaches signal: upload to the real board". This sends the DRILL flames to the live gateway, which verifies every signature. Only DRILL flames are ever sent from the demo.
   4. Press "Open the board" and, in the Family messages box, type `onibi-demo` and press "Look up". The sealed drill flame opens on your device; you can reply from there.
2. **The board.** The Board screen (Dengonban) shows public notices by place. For a family message, the passphrase (合言葉) derives the lookup tag on your device and the message is decrypted locally; the server only holds ciphertext. A reply goes back to the board and reaches a shelter only when a phone with signal picks it up and carries it in.
3. **Two phones.** Open the same URL on two phones while online (once), switch both to airplane mode, then use Pass on one and Catch on the other. Step-by-step checklist: [docs/PHONE_TEST.md](docs/PHONE_TEST.md). On iPhone, use Safari. The result with two physical phones is still open: no such test was run before the deadline. An emulated two-browser run with a recorded, shaken and blurred camera feed passed (see "Security model and limitations").

Also in the app:

- **Install prompt.** Lantern shows a one-time card, and Settings has a permanent entry, asking you to add Onibi to the home screen before a blackout (a button on Chromium and Android, the Share steps on iPhone Safari). It also offers to ask the browser to keep the app's data.
- **Update banner.** A new version never replaces the page under you. The service worker waits, and a banner offers "Update now" or "Later", so an update cannot cut a QR transfer in half.
- **Code size and speed.** Settings has "Code size" (320, 480 or 627 bytes per frame; the default is 480) and "Animated Pass speed" (2 to 8 frames per second; the default is 4). Pass has a "Code details" panel and Catch has a "Scan details" panel, with torch and zoom where the camera allows. These exist to tune real phones.
- **Performance.** Load times on a throttled profile, bundle sizes and the memory check are in [docs/perf.md](docs/perf.md).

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

Counts, produced on 2026-12-05 on the family-reply fix (PR #19):

| Command | Result |
|---|---|
| `npm test` (Vitest) | 284 passed, 7 skipped, in 36 test files that ran (37 files, 1 skipped). The skipped 7 are the Vercel Blob store contract tests, which need a Blob token. |
| property tests: `npx vitest run --reporter=json --outputFile=out.json`, counting the passed cases in files named `*.pbt.test.ts` | 9 files, 76 passing test cases (30 of them are the per-kind cases of P15). fast-check runs 100 inputs per property unless a test sets `numRuns`. |
| `npm run build && npm run test:e2e` (Playwright, Chromium) | 24 tests in 6 files, all passing (2026-12-05). |
| `npm run typecheck`, `npm run lint` | clean |
| kinds in `src/kinds/registry.ts` | 5: `safe`, `need`, `notice`, `reply`, `roadclosed` |
| `.kiro/` | 4 custom agents (`protocol-auditor`, `a11y-i18n-reviewer`, `demo-director`, `onibi-builder`), 6 hook files plus the `hooks` block in `onibi-builder.json`, 7 steering files, 3 specs and 5 kind specs plus a template, 45 of 45 spec tasks ticked |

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
  - Frame size setting: frames never exceed the chosen size, and reassembly works at every size in any order (`src/core/framing.sizes.pbt.test.ts`)
  - P12 family seal round trip; wrong passphrase fails; tag is deterministic (`seal.pbt.test.ts`)
  - P13 hop count after ingest is the minimum seen
  - P14 real QR round trip: frame to QR matrix to pixels to the production ZXing decoder (`src/transports/qr/roundtrip.pbt.test.ts`)
  - P15 every registered kind satisfies the kind contract (`src/kinds/contract.pbt.test.ts`)
  - Engine properties in `src/app/engine.pbt.test.ts`
- **End-to-end** (`tests/e2e`): Two Lanterns exchange, sealed messages, routes in both languages, accessibility basics, the demo upload to a stubbed gateway, a performance and memory check, and an offline test (service worker active, precache holds the WASM, network off, reload, full exchange, no request to a third-party origin).

## Security model and limitations

Read this before relying on Onibi.

- **No real-phone camera result yet.** The QR path is proven with perfect and blurred pixels through the production decoder, not with two phones. The frame sizes and speeds are therefore defaults to be tuned, which is what the Settings controls and [docs/PHONE_TEST.md](docs/PHONE_TEST.md) are for. No test with two physical phones was run before the deadline. An emulated run was done instead on 5 December 2026, 02:05-02:18 JST, on the live site with Playwright Chromium: two browser profiles at 390x844 with the network off; Phone B's camera was fed a 1280x720 recording of Phone A's screen with a tilt of about 3 degrees, hand shake, blur and noise. The app's scanner read A's static code 1.8 s after the camera started; B delivered it; a third browser looked it up with the passphrase and replied; B pulled the reply and passed 25 messages in a loop of 10 frames, and A, still offline, caught all of them in 3.3 s and opened the reply. This is emulation, not two real cameras.
- **One online visit first.** The page must have been opened once while online; after that it works offline. Browsers can evict an unused page's offline cache. This is a preparedness tool (hence Drill mode), not something to discover during a blackout.
- **Signatures prove the same device wrote a message, not who a person is.** There is no identity verification. Anyone can type any name.
- **Family messages are protected by the passphrase alone.** Anyone who knows it can read them. The server and carriers only see a tag and ciphertext.
- **Mass offline guessing.** The board returns every sealed message with its tag to anyone, and the PBKDF2 salt is fixed, so one guessed passphrase can be tested against all messages at once. Use a long random passphrase (four or more random words). Fixing this needs a wire change (see "Future wire v2" in docs/protocol.md).
- **AES-GCM is not bound to its message.** There is no associated data, so someone can copy a ciphertext into a new message signed with their own key. Holders of the passphrase would read it as coming from the copier. It cannot reveal text they could not already read.
- **Tags link messages.** Messages sharing a passphrase share a tag. There is no forward secrecy and no sender anonymity.
- **Clocks and hops are trusted.** A message dated more than one hour ahead of the receiver's clock is rejected; a phone with a wrong clock can mint messages others see as expired. Hop counts are unsigned and any carrier can set them.
- **Small messages only.** 360 bytes of text, no media.
- **Gateway limits are best effort.** Rate limits are held in memory per serverless instance, so they are not a global guarantee. The board has a 5,000 message cap, a 64-entry verify cap per upload, and by default shows only drill messages and notices.
- **Delivery is never proven by the protocol.** Only a gateway acknowledgement marks a message delivered, and Two Lanterns labels rows "Delivered (simulated)" for the simulated strip and "Delivered to the board (drill)" only after the live board acknowledged them. The sync line on Lantern and Board only appears after a sync that delivered or picked up something, and it says "Also took N sealed messages for other families, to carry on", never "replies", because every online phone pulls all sealed messages to carry them.
- **Untrusted input.** Messages render as text, never HTML. The app makes no request to third-party origins at runtime; fonts, icons and the WASM decoder are self-hosted. A strict Content-Security-Policy is set in `vercel.json`.

Audits that found real issues are kept in [docs/audits](docs/audits).

## Accessibility

Targets are at least 48 px by design (an end-to-end test enforces 44 px), controls are native buttons and links, colour never carries meaning alone, motion stops under `prefers-reduced-motion`, and the page language follows the locale. A read-only review agent produced [docs/audits/a11y-i18n-review.md](docs/audits/a11y-i18n-review.md) and each finding was resolved as fixed, won't fix, or false positive. The animated QR can flash several times a second; its speed is adjustable in Settings. Not tested with a real screen reader.

## Languages

English and Japanese, with identical keys in `src/i18n/en.json`, `src/i18n/ja.json` and the namespace files under `src/i18n/ns/`. A test checks parity and a hook script (`scripts/check-i18n.mjs`) checks it on save. The Japanese text has not had a native-speaker review.

## Add a message kind

A kind is one spec file in `.kiro/specs/kinds/` (copy `_template.md`). Saving it runs `scripts/scaffold-kind.mjs`, which generates `src/kinds/<id>.ts` and regenerates the registry, and the shared contract test then covers it. See [.kiro/steering/add-a-message-kind.md](.kiro/steering/add-a-message-kind.md). The `roadclosed` kind was added this way.

## How Kiro was used

Everything from the specs onward was built in Kiro (Kiro Crew and Kiro CLI). The honest record is [docs/kiro-log.md](docs/kiro-log.md) and [docs/kiro-evidence.md](docs/kiro-evidence.md); the write-up is [docs/submission/kiro-writeup.md](docs/submission/kiro-writeup.md).

| Kiro feature | Where to look |
|---|---|
| Spec-driven development | `.kiro/specs/core-protocol`, `pwa`, `gateway-board` (requirements, design with correctness properties, tasks) and `.kiro/specs/kinds`. A drift check on 2026-12-03 found 11 unticked tasks for work that existed and 9 finished tasks no spec listed; each `design.md` now ends with "Changes during build" |
| Steering | `.kiro/steering/` (product, tech, structure, kiroween always on; `design-language`, `protocol-invariants` file-scoped; `add-a-message-kind` manual) |
| Hooks | `.kiro/hooks/*.json` (IDE format) and the `hooks` block of `.kiro/agents/onibi-builder.json` (the format the CLI actually runs); scripts in `scripts/` |
| Custom agents | `.kiro/agents/` (`protocol-auditor`, `a11y-i18n-reviewer`, `demo-director`, `onibi-builder`) |
| MCP | Playwright and Context7 servers declared in `.kiro/agents/onibi-builder.json` |
| Property-based testing | The `*.pbt.test.ts` files; results in the log |
| Message-kind kit | `.kiro/specs/kinds/`, `scripts/scaffold-kind.mjs`, the steering file above |
| Audits by the agents | [docs/audits/protocol-audit.md](docs/audits/protocol-audit.md), [docs/audits/a11y-i18n-review.md](docs/audits/a11y-i18n-review.md), and [docs/audits/demo-director.md](docs/audits/demo-director.md) (the `demo-director` agent checked the video script against the code and found two false shots; it also made one false claim itself, a commit hash, which was caught and corrected) |
| Independent review | A worker that had not seen the build reviewed screenshots of the live site; it found five P1 problems that the 276 automated tests of that day had not (log: "independent stranger review") |
| Powers | Looked at, none adopted; reasons in [docs/kiro-evidence.md](docs/kiro-evidence.md) |

Provenance: this brief ([docs/BRIEF.md](docs/BRIEF.md)) and the first four steering files were drafted before the Kiro session with another assistant; specs, hooks, agents, MCP configuration and all code are Kiro's.

## Licence and notices

MIT, see [LICENSE](LICENSE). Bundled fonts (SIL OFL 1.1) and other non-code assets: [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md).
