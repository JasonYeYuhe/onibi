# Social post: facts only

Rules from docs/SUBMISSION_CHECKLIST.md: the public post must start with `#KiroweenHackathon26`, say what you like best about Kiro and how it changed your approach, and be in your own words. This file lists facts; it is not the post.

## Links
- App: https://onibi-eta.vercel.app
- Repository: https://github.com/JasonYeYuhe/onibi (MIT)
- Video (2:16): https://youtu.be/5bpZeBeQWF0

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

## Build facts (as of 2026-12-04, commit `6a618bd`)
- `npm test`: 284 passed, 7 skipped (Blob tests that need a token), 36 test files ran (2026-12-05, PR #19).
- 15 numbered correctness properties tested with fast-check (P1 to P15), in 9 `*.pbt.test.ts` files with 76 passing cases; 24 Playwright tests, all passing.
- 5 message kinds (`safe`, `need`, `notice`, `reply`, `roadclosed`); `roadclosed` was added through the kind kit.
- Four custom agents in `.kiro/agents/`, six hook files in `.kiro/hooks/` (plus the hooks inside the `onibi-builder` agent, which are the ones kiro-cli runs), three specs plus five kind specs, seven steering files. All 45 spec tasks are ticked after a drift check (11 had been unticked for work that existed, 9 finished tasks had no spec).
- Two MCP servers (Playwright and Context7) declared in the `onibi-builder` agent.
- The protocol-auditor agent found two high-severity bugs that no test covered; fixed test-first (9 of 12 new core tests and 13 new gateway tests failed before the fix).
- The demo-director agent checked the video script and found two false shots; it also stated a wrong commit hash as fact, which was caught.
- An independent review of screenshots found five P1 problems that 276 tests had missed, among them a sync line that said "Received 2 replies" when the phone had only picked up sealed messages to carry.
- New since the first draft: update banner (no silent service-worker swap), install prompt, frame size setting (320, 480, 627 bytes) with scan and code detail panels, lazy-loaded decoder (main bundle 482,751 to 445,868 bytes; `docs/perf.md`).
- Kiro surfaces used: Crew and CLI. Not used: IDE, Web.
- About 135 credits spent by Crew workers, as in the log's "Credits so far" line, counted part-way through the build. Later rounds are not counted and the lead's own usage is not visible.
- Repository history starts 2026-12-02; the live board holds only DRILL notices and sealed messages.
- Not done: a test with two physical phones. Done instead (5 December, 02:05-02:18 JST): an emulated run on the live site with two browser profiles and a recorded, shaken, blurred camera feed; the scanner read the code 1.8 s after the camera started, and a 25-message pass of 10 frames was caught in 3.3 s.

## Hashtags and handles
- Required first token: `#KiroweenHackathon26`.
