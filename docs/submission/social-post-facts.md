# Social post: facts only

Rules from docs/SUBMISSION_CHECKLIST.md: the public post must start with `#KiroweenHackathon26`, say what you like best about Kiro and how it changed your approach, and be in your own words. This file lists facts; it is not the post.

## Links
- App: https://onibi-eta.vercel.app
- Repository: https://github.com/JasonYeYuhe/onibi (MIT)
- Video: `TODO(human)`

## Product facts
- Pitch line: "When the network dies, the messages walk."
- Category: Resurrection. Dead technology revived: FidoNet-style store-and-forward networking (1984).
- Offline-first PWA; phones pass signed messages by animated QR codes; the first carrier with signal uploads to a public board (Dengonban, 伝言板).
- No account, no install, no pairing; the only permission is the camera.
- Ed25519 signatures; family messages sealed on the device with a passphrase (PBKDF2 200,000 iterations, AES-256-GCM); the server holds only ciphertext.
- Two Lanterns: two virtual phones in one tab for laptop-only testing.
- Drill mode labels practice messages DRILL.
- English and Japanese.
- Limits: 360 bytes of text per message, frame at most 640 bytes, QR version 19 (93 modules) for a maximum frame.

## Build facts (as of 2026-12-03)
- `npm test`: 235 passed, 7 skipped (Blob tests that need a token), 28 test files ran.
- 15 numbered correctness properties tested with fast-check (P1 to P15); 11 Playwright tests.
- Four custom agents in `.kiro/agents/`, six hook files in `.kiro/hooks/`, three specs plus five kind specs under `.kiro/specs/`, seven steering files.
- Two MCP servers (Playwright and Context7) declared in the `onibi-builder` agent.
- The protocol-auditor agent found two high-severity bugs that no test covered; fixed test-first (9 of 12 new core tests and 13 new gateway tests failed before the fix).
- Kiro surfaces used: Crew and CLI. Not used: IDE, Web.
- About 135 credits spent by Crew workers up to the end of the log (the lead's own usage is not visible).
- Repository history starts 2026-12-02.

## Hashtags and handles
- Required first token: `#KiroweenHackathon26`.
- `TODO(human)`: any other tags or handles you choose.
