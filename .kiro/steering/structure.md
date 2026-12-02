---
inclusion: always
---
# Onibi — project structure

```
/
├─ .kiro/           specs, steering, hooks, agents, settings. Never gitignored.
├─ src/
│  ├─ core/         pure protocol library: message, identity, store (merge, expiry, eviction),
│  │                bundle codec, framing, priority, crypto wrappers
│  ├─ transports/   qr (frames ↔ QR, camera decode), memory (tests and simulator), gateway (HTTP)
│  ├─ storage/      IndexedDB persistence for the store and the identity
│  ├─ kinds/        message kinds, each behind the kind contract (fields, priority, validation, strings, icon)
│  ├─ sim/          optional (P2): Ghost Town simulator engine, seeded, deterministic, depends on core only
│  ├─ ui/           React screens and components
│  ├─ i18n/         en.json and ja.json with identical keys
│  └─ app/          routing, PWA registration, state wiring
├─ api/             Vercel serverless functions: gateway and board
├─ tests/e2e/       Playwright
├─ docs/            BRIEF.md, protocol.md, kiro-log.md, submission/
└─ public/          manifest, icons, self-hosted fonts and wasm
```

## Rules
- Dependency direction: `core` ← `transports`, `storage`, `sim` ← `ui`, `app`. `api` imports `core` for verification. Nothing in `core` imports from outside `core`.
- `core` has no DOM, network, storage, clock or randomness of its own: time and randomness are passed in, so every function is deterministic and property-testable.
- Unit tests sit next to the source as `*.test.ts`; property-based tests as `*.pbt.test.ts`.
- Every user-visible string goes through i18n. A key added to one locale is added to the other in the same change.
- The wire format is versioned. Any change to it updates `docs/protocol.md` in the same change.
- One spec per area under `.kiro/specs/`: core protocol, PWA, gateway and board.
- A new message kind is added through its spec template and hook, never by hand-editing several files.
