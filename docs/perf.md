# Performance notes

Measured 2026-12-03 on the production build (`npm run build`, `vite preview` on 127.0.0.1), Chromium via Playwright, Apple laptop.
Profile: CPU 4x slowdown (`Emulation.setCPUThrottlingRate`), "Fast 3G" (`Network.emulateNetworkConditions`: 562.5 ms latency, 1.6 Mbit/s down, 750 kbit/s up, the DevTools preset values times 0.9).

## Build output

| File | Raw | gzip -9 |
|---|---:|---:|
| assets/index-*.js (app) | 445,868 | 142,294 |
| assets/reader-*.js (ZXing glue, lazy) | 36,851 | 12,528 |
| assets/index-*.css | 22,783 | 5,220 |
| assets/workbox-window-*.js | 5,653 | 2,250 |
| zxing/zxing_reader.wasm (lazy) | 946,307 | 409,302 |
| fonts/*.woff2 (4 files) | 56,944 | n/a (already compressed) |
| icons (4 PNG + SVG) | 15,166 | 13,236 |
| index.html, manifest, sw.js, workbox-*.js | 18,829 | 7,088 |

Precache: 21 entries, about 1,530 KiB on 2026-12-04 (the WASM is about 63 % of it).

## Change made

`src/transports/qr/decoder.ts` imported `zxing-wasm/reader` statically, which put the ZXing glue (37 KB raw) in the main bundle. It is now a dynamic `import()` inside `createDecoder`, so the glue is its own chunk. The `.wasm` was already fetched only when a decoder is created (Catch, or a Two Lanterns pass). Both files stay in the Workbox precache, so offline use is unchanged (`tests/e2e/offline.spec.ts` passes). Main bundle: 482,751 to 445,868 bytes raw, 157,264 to 142,294 gzip.

## Load times (throttled)

| Load | Heading visible | FCP | DCL | Bytes over network | Requests | WASM fetched |
|---|---:|---:|---:|---:|---:|---|
| First (no service worker) | 2,395 ms | 2,016 ms | 1,991 ms | 207 KB | 9 | no |
| Second (worker just installed) | 128 ms | 52 ms | 39 ms | 1 KB | 9 | no |
| Third (worker in control) | 75 ms | 60 ms | 35 ms | 1 KB | 9 | no |

"Heading visible" is the time from navigation start until the "Two Lanterns" heading is on screen (the page is usable). The first load number is the cost of the app shell alone; the service worker then precaches the remaining 1.3 MB (mostly the WASM) in the background, which on Fast 3G takes several more seconds. A user who opens the app once with signal has everything for offline use after that.

## Memory (Two Lanterns, 20 passes)

`tests/e2e/perf.spec.ts`: one warm-up pass, forced GC, then 20 passes (kindle on A, pass to B), forced GC. `performance.memory.usedJSHeapSize`: 9.5 MB before, 9.5 MB after, growth 0.0 MB. No leak. Caveat: Chromium rounds `performance.memory` values unless launched with `--enable-precise-memory-info`, so growth under a few hundred KB would not show. The 20 MB threshold in the test is the bar the task set.

## IndexedDB write rate

- Catch: `accept()` in `src/app/engine.ts` does not persist per frame. It persists once when a bundle completes (`receive()` calls `persist()` once). The Catch screen's progress display is throttled to `UI_UPDATE_MS` and does not touch storage. So the 8 Hz frame rate gives 0 writes during a transfer and 1 at the end.
- Saves are serialised through one promise queue, each writing the whole state under one key (`src/storage/idb.ts`). Shortcut: whole-state writes, upgrade to per-entry records if a store of hundreds of flames makes the write slow.
- Measured in the real app (`perf.spec.ts`): one kindled flame followed by 2 s idle gives 2 `put` calls. Two Lanterns uses in-memory persistence, so it shows 0 puts over 20 passes by design.
- Not measured: a real camera Catch on a phone. The count above comes from the code path, not from a camera session.
