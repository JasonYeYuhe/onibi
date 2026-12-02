# Video script (target 2:40, hard limit 3:00)

Source: docs/BRIEF.md section 12. Total runtime of the shots below: 2:40. Recorded by Jason; nothing here may show a feature that is not in the app. No music (or music you made yourself), no third-party logos. Put narration as on-screen text where possible; cut every wait.

Shot status tags: TRUE = works and a file proves it; RISKY = depends on the real-phone test (docs/PHONE_TEST.md); `TODO(human)` = must be recorded or checked.

| # | Time | Screen | Narration | Notes |
|---|---|---|---|---|
| 1 | 0:00-0:12 | Black screen, one line of white text: "After an earthquake, the towers can stay dark for days." Cut to two real phones on a table, both in airplane mode (status bar visible). Phone A: Kindle a message and press Pass. | "The towers went dark. These phones have no signal. The message walks anyway." | RISKY: needs real phones working (PHONE_TEST.md). Real phones must appear by 0:15. Do not quote disaster figures unless re-read from the MIC source named in BRIEF section 2. |
| 2 | 0:12-0:35 | Simple card: "FidoNet, 1984" left, "Onibi, 2026" right (use the table from the About screen, `src/i18n/ns/about.en.json` keys `about.history.*`, which is TRUE content). Then the Ghost on the landing page. | "In 1984, FidoNet passed mail from node to node, whenever one happened to call the next. Onibi brings that back. The nodes are phones. The phone lines are people." | TRUE: About screen exists (`src/ui/screens/AboutScreen.tsx`). Avoid any logo. |
| 3a | 0:35-0:55 | Phone A, Kindle: choose "safe", type a short line, type a family passphrase. Tap Kindle. The Lantern list shows the flame. | "Aki writes: we are safe. A family passphrase seals it on the phone." | TRUE: sealed kinds `safe`, `need`, `reply` (docs/protocol.md). Use a long passphrase on camera or blur it; it is a demo one. |
| 3b | 0:55-1:10 | Close-up: Phone A shows the animated QR (Pass); Phone B in Catch counts frames "3 of 9" and shows the success list. | "Hold the phones face to screen. The flame crosses over." | RISKY: animated scan on real phones. Fallback: one-message static code (always one frame). |
| 3c | 1:10-1:20 | Phone B leaves airplane mode. The sync line says Delivered 1 flame. | "A carrier finds signal. Everything it carries goes to the board." | TRUE in code (`src/app/sync.ts`, strings in `sync.en.json`); RISKY live: needs the gateway up and the board in the right mode. Do not say "delivered" before the app does. |
| 3d | 1:20-1:35 | Laptop: the Board screen. Type the passphrase in the family box; the message appears decrypted. Send a reply (sealed). Phone B shows the reply arriving after it syncs. | "Family type the passphrase. It never leaves the browser. They reply, and the reply walks back." | `TODO(human)`: verify the reply really reaches Phone B in your take. Not implemented as push: it arrives on the next sync. |
| 4a | 1:35-1:50 | Screen recording: `.kiro/specs/core-protocol/design.md`, scroll to the correctness properties P1-P15. Then a terminal running `npm test` with the property tests passing. | "Specs first. Fifteen correctness properties. Property tests run them against thousands of random inputs." | TRUE. Quote the count from your own run on filming day; the count in the README was 235 passed, 7 skipped on 2026-12-03. |
| 4b | 1:50-2:05 | `docs/audits/protocol-audit.md`: the two High rows (far-future createdAt, gateway limits). Then the test file `src/core/harden.test.ts` passing. | "A read-only audit agent found two bugs no test had asked about. A worker fixed them test first." | TRUE: audit in repo; fix commit `3c61b04`. |
| 4c | 2:05-2:20 | Add a message kind: show `.kiro/specs/kinds/roadclosed.md`, run the scaffold (hook in CLI, or `node scripts/scaffold-kind.mjs`), show `src/kinds/roadclosed.ts` appear and the registry update. | "A new kind of message is one short spec. A hook scaffolds it and the shared tests cover it." | RISKY: in the CLI the `.kiro/hooks` file does not fire; use `kiro-cli chat --agent onibi-builder` (hook inside the agent JSON) or say "script". Do not claim the IDE hook fired (it was never observed). Use a new kind name (not `roadclosed`, already added) or a scratch branch. |
| 4d | 2:20-2:30 | Kiro Crew board: several workers running in parallel, then a short shot of `docs/kiro-log.md`. | "Built with Kiro: parallel Crew workers, custom agents, hooks, steering and an honest log." | `TODO(human)`: screen-record the Crew board; this cannot be produced from the repo. |
| 5 | 2:30-2:40 | Landing page, Two Lanterns passing a message, then the URL https://onibi-eta.vercel.app large on a black screen. | "Try it on your laptop in thirty seconds. When the network dies, the messages walk." | TRUE: Two Lanterns (`src/ui/lanterns/`, e2e `tests/e2e/two-lanterns.spec.ts`). |

## Must be true before filming

- [ ] https://onibi-eta.vercel.app opens in a private window (checked live 2026-12-03: HTTP 200 on `/`). Check again on filming day.
- [ ] `npm test`, `npm run typecheck`, `npm run lint` are green on the commit you film.
- [ ] The two-phone test in docs/PHONE_TEST.md passed at least once, in airplane mode, and you know the frame size and speed that worked.
- [ ] Both phones have the page installed or cached; you have opened it online once on each.
- [ ] The gateway store is set up on the live deployment (`BOARD_STORE=blob`) and `https://onibi-eta.vercel.app/api/board` answers JSON (it returned `{"drillOnly":true,"messages":[]}` on 2026-12-03). Family messages appear by tag; public ones show by default only in drill mode or as notices. Decide whether you film in drill mode.
- [ ] A family message sealed on a phone, uploaded, looked up on the laptop board with the passphrase, and a reply received on the phone: done once, off camera. `TODO(human)`.
- [ ] The wake lock and camera permission prompts are already accepted so no dialog appears in the take.
- [ ] Both phones' clocks are correct (a clock more than one hour ahead is rejected).
- [ ] The Crew board and `docs/kiro-log.md` are on screen as real, current sessions; no secrets visible (tokens, `.env`).
- [ ] No third-party logos or trademarks in frame (phone status bar carrier names, app icons); no copyrighted music.
- [ ] The final cut is under 3:00 and uploaded to YouTube as public early, because processing can take hours; put the link in README.md and docs/submission/devpost.md.
