# PWA — requirements

Scope: `src/transports/qr`, `src/storage`, `src/ui`, `src/app`, `src/i18n`, `public`. Depends on the core interfaces in `src/core/types.ts`.

## Requirements (EARS)
### R1 Offline
1. WHEN the page has loaded once, THE app SHALL work with the network disabled: every script, style, font, icon and the ZXing `.wasm` is precached by the service worker and served from the app origin.
2. THE app SHALL make no request to a third-party origin at runtime.
3. THE app SHALL ask for persistent storage and, when not installed, prompt to add it to the Home Screen.

### R2 Identity and storage
1. THE app SHALL generate a seed on first run (WebCrypto random), keep identity and store in IndexedDB, and rehydrate on start.
2. Settings SHALL offer: language (en, ja), Drill mode, show identity address, wipe all data (with confirmation).

### R3 Kindle
1. THE user SHALL write a message of kind safe, need or notice with optional name and place; the counter SHALL show bytes and characters against the limits; a message over a limit SHALL be refused with a plain explanation.
2. WHERE a passphrase is entered, THE message SHALL be sealed as a family message (kinds that allow it).
3. WHEN Drill mode is on, every created message SHALL carry the drill flag and the UI SHALL label it DRILL.

### R4 Pass and Catch
1. Pass SHALL show one static QR code when the selection fits in one frame, otherwise loop frames at a configurable rate (default 4 frames per second) with a progress indicator.
2. Catch SHALL start the rear camera from a user gesture (`playsinline muted`), decode frames with the `BarcodeDetector` interface (native when present, otherwise self-hosted ZXing WASM), feed the reassembler, show progress, and on completion list what arrived (kind, hops, signature valid) and merge into the store.
3. THE app SHALL hold a screen wake lock during Pass and Catch where supported.
4. IF camera permission is denied, THEN THE app SHALL show a recovery path in plain words, never a dead end.
5. Success and failure SHALL be shown by text and icon as well as colour and motion; no feedback relies on vibration.

### R5 Lantern
1. THE list SHALL show each carried message: kind icon and label, text (or "sealed"), age, hops, signature status, expiry; drill messages SHALL be visibly separate.
2. THE list SHALL never imply delivery: a message is "carried", and "delivered" only after a gateway acknowledgement.

### R6 Two Lanterns
1. THE landing page SHALL host two virtual phones side by side in one tab, each with its own identity and store.
2. Passing between them SHALL use the real codec, render the real QR to a canvas, and decode it with the real decoder from pixels.
3. A "Load drill data" button SHALL fill both with sample DRILL messages.
4. A simulated gateway toggle SHALL be available until the real gateway is wired.

### R7 Guide
1. A lantern-ghost guide SHALL say one sentence per step and deliver errors kindly; it SHALL never block an action.

### R8 Accessibility and i18n
1. WCAG AA contrast, targets at least 48 px, keyboard and screen-reader operation, `prefers-reduced-motion` honoured.
2. Every user-visible string goes through i18n; `en.json` and `ja.json` have identical keys (checked by a test and a hook).
3. Message text renders as text, never as HTML.

### R9 Gateway client
1. WHEN online and enabled, THE app SHALL upload carried messages to `/api/bundle` and pull replies per the gateway spec, and mark acknowledged messages delivered.
