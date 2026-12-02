# PWA — design

## Structure
- `src/transports/qr/`: `encode.ts` (frame text → QR matrix via `uqr`, alphanumeric mode, ECC M) · `render.ts` (matrix → canvas/ImageData with quiet zone) · `decoder.ts` (BarcodeDetector facade over `zxing-wasm/reader` with `wasmBinary` from a self-hosted URL) · `camera.ts` (getUserMedia, scan loop) · `player.ts` (frame loop timing).
- `src/storage/`: `idb.ts` small IndexedDB wrapper; `persist.ts` identity + store.
- `src/app/`: `AppState` (React context over a reducer; core calls happen in thunks that take `now` and `random` from the environment), router (hash router so static hosting needs no rewrites), `sw` registration via `vite-plugin-pwa`.
- `src/ui/`: screens Landing, Lantern, Kindle, Pass, Catch, Board, About, Settings; components Ghost, Flame, QrView, Scanner, Counter.
- `src/i18n/`: `en.json`, `ja.json`, tiny `t(key, vars)`; locale in IndexedDB settings.

## Decisions
- Hash routing: no server rewrites, works from the service worker with no navigation edge cases.
- The decoder is called the same way by Catch and by Two Lanterns, so a Two Lanterns pass proves the production path.
- ZXing `.wasm` is copied to `public/zxing/` at build time and listed in the Workbox precache; `prepareZXingModule` is given a `locateFile` pointing at it.
- Styling: Tailwind v4 with CSS variables for the palette (near-black `#0b0f14`, bone `#e8e4d8`, ghost-fire `#7fe0c8`, ember `#ff8a3d`), fonts self-hosted in `public/fonts`.

## Correctness properties owned here
- P14 real QR round trip (frame → matrix → pixels → ZXing → same frame) in `src/transports/qr/roundtrip.pbt.test.ts`, run against maximum-size frames and random frames.
- i18n parity: identical key sets.
- A Playwright test runs Two Lanterns with the network blocked after load.

## Spike results (2 Dec 2026, `scripts/qr-spike.mjs`, Node + zxing-wasm 3.1.8 + uqr 0.1.3)
Random alphanumeric payloads, 4 px modules plus 4-module quiet zone, perfect pixels: every size from 300 to 2400 characters decoded at ECC L, M and Q. At ECC M, 600 characters is version 15 (77 modules) and 900 characters is version 19 (93 modules). A 640-byte frame is about 854 base45 characters, near version 18 to 19 at ECC M. Perfect-pixel results do not predict phone cameras: frame size and rate are tuned by Jason's two-phone test (milestone M2). Default plan: ECC M, frame payload at most 640 bytes, 3 to 4 frames per second, adjustable in Settings.

### Spike results: version, size and noisy decode (W2, `scripts/qr-noise-spike.mjs`)
ECC M, random base45-alphabet text, 4-module quiet zone. Noisy trials: render at N px per module, 1 px (3x3) box blur, then noise. 50 trials per cell, decoded with zxing-wasm `tryHarder`.

| chars (bytes) | QR version | modules per side |
|---|---|---|
| 400 (~300) | 12 | 65 |
| 600 (~450) | 15 | 77 |
| 860 (~640) | 19 | 93 |

| noise model | 2 px | 3 px | 4 px | sizes |
|---|---|---|---|---|
| none (clean pixels) | 10/10 | 10/10 | 10/10 | 10-trial check |
| blur only | 0/10 | 10/10 | 10/10 | 10-trial check |
| blur + 10% of pixels replaced by random gray (as briefed) | 0/50 | 0/50 | 0/50 | 400, 600, 860 chars |
| blur + additive uniform noise ±60 on every pixel | 0/50 | 44-49/50 | 44-47/50 | 400, 600, 860 chars |
| blur + additive uniform noise ±100 on every pixel | 0/50 | 1-5/50 | 2-3/50 | 400, 600, 860 chars |

Reading: 2 px per module fails as soon as blur is added. 3 px survives blur and moderate noise at every size. Salt-and-pepper noise on 10% of pixels defeats ZXing's binarizer at every scale; it is harsher than phone sensor noise, which is closer to the additive model. Decision: render at the largest integer scale that fits the screen, never below 3 px per module on the sender's screen (an 860-char frame is 93 modules plus quiet zone = 101 modules, 303+ device pixels; a 390 px wide phone at DPR 3 allows 11 px per module). The receiver should decode from a camera frame of 1280x720 or better. Real phone behaviour is confirmed at milestone M2.
