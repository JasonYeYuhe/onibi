# demo-director run

Date: 2026-12-03 00:38 JST (185 s wall, exit 0)

Command (from the repository root):

```
kiro-cli chat --agent demo-director --no-interactive --trust-workspace "Check every shot in docs/submission/video-script.md against the code, tests and README. Mark each shot TRUE, RISKY or FALSE with the proving file path. Rewrite or cut FALSE shots by editing docs/submission/video-script.md. Keep the total runtime under 2:45 and show real phones within the first 15 seconds. Never claim a delivery the product did not make. Edit only that script file. Finish with a table of shot, verdict, proving file."
```

Full stdout, verbatim (stderr was merged in):

```text
I'll start by reading the script and the repo structure.
[tool] Reading video-script.md:1, listing onibi
[tool] status: Completed
[tool] Reading KindleScreen.tsx:1, PassScreen.tsx:1, CatchScreen.tsx:1, BoardScreen.tsx:1, sync.ts:1, sync.en.json:1, about.en.json:1, PHONE_TEST.md:1
[tool] Reading safe.ts:1, need.ts:1, reply.ts:1, AboutScreen.tsx:1, design.md:1, protocol-audit.md:1, scaffold-kind.mjs:1, add-kind-from-spec.json:1, onibi-builder.json:1
[tool] Reading demo-gateway.spec.ts:1, two-lanterns.spec.ts:1, harden.test.ts:1-60, kiro-log.md:1, board.en.json:1, catch.en.json:1, pass.en.json:1
[tool] status: Completed
[tool] status: Completed
[tool] status: Completed
[tool] Reading engine.ts:1, AppShell.tsx:1, LanternScreen.tsx:1, handlers.ts:1, engine.framesize.test.ts:1, helpers.ts:1
[tool] status: Completed
[tool] Reading App.tsx:1, boot.ts:1, LanternContext.tsx:1, main.tsx:1, screens.tsx:1, SettingsScreen.tsx:1, kindle.en.json:1, roadclosed.md:1, _template.md:1, vitest.config.ts:1
[tool] status: Completed
[tool] Reading HEAD:1, store.pbt.test.ts:1-40, en.json:1, lanterns.en.json:1, store.ts:1-80, kiro-evidence.md:1
[tool] status: Completed
[tool] Creating video-script.md
[tool] status: Completed
I rewrote `docs/submission/video-script.md` and edited nothing else. I read the code, tests and docs but did not run `npm test` or open the live site. The total is 2:40 (the limit is 2:45), and real phones are on screen from 0:04.

| Shot | Verdict | Proving file |
|---|---|---|
| 1 Cold open, two phones in airplane mode | RISKY | `src/app/engine.framesize.test.ts`, `src/ui/screens/PassScreen.tsx`, `CatchScreen.tsx` |
| 2 FidoNet card and Ghost | TRUE | `src/ui/screens/AboutScreen.tsx`, `src/i18n/ns/about.en.json` |
| 3a Write and seal the message | TRUE | `src/ui/screens/KindleScreen.tsx`, `tests/e2e/two-lanterns.spec.ts` |
| 3b Pass and Catch (was FALSE, rewritten) | RISKY | `src/ui/screens/CatchScreen.tsx`, `src/app/engine.ts` |
| 3c Phone gets signal, "Delivered 1 flame" | RISKY | `src/app/sync.ts`, `src/app/App.tsx`, `src/i18n/ns/sync.en.json` |
| 3d Family lookup and reply on the board | RISKY | `src/ui/screens/BoardScreen.tsx`, `api/_lib/handlers.test.ts` |
| 3e Reply returns to the first phone (new shot) | RISKY | `src/app/sync.ts`, `src/app/engine.ts`, `tests/e2e/two-lanterns.spec.ts` |
| 4a Specs and property tests (wording fixed) | TRUE | `.kiro/specs/core-protocol/design.md`, `src/core/store.pbt.test.ts` |
| 4b Audit finds two bugs, fixed test first (commit fixed) | TRUE | `docs/audits/protocol-audit.md`, `src/core/harden.test.ts` |
| 4c Add a new message kind (was FALSE, rewritten) | RISKY | `scripts/scaffold-kind.mjs`, `.kiro/agents/onibi-builder.json` |
| 4d Crew board and log | RISKY | `docs/kiro-log.md` (the footage can't come from the repo) |
| 5 Two Lanterns and the URL | TRUE | `src/ui/lanterns/TwoLanterns.tsx`, `tests/e2e/two-lanterns.spec.ts` |

Both FALSE shots and the other claims I changed:
- **3b:** The old shot showed a "3 of 9" frame counter. The story carries one message, which is a single static QR code, so Catch goes straight to the success card and no counter appears. I rewrote it as the static-code exchange.
- **4c:** The old shot showed `roadclosed.ts` appearing, but that kind is already committed. It now adds a new kind from the template. The hook only fires when the agent writes the spec under `kiro-cli --agent onibi-builder`, not when you save in an editor.
- **3d/3e:** The old 3d narration said "the reply walks back", but the board only holds the reply. The walk back is now shot 3e, where the carrier pulls the reply and passes it to the first phone. To fit it I shortened shot 2 from 23 s to 16 s.
- **4a:** "Thousands of random inputs" is gone. The property tests use fast-check's default of 100 runs.
- **4b:** The fix commit is `6b392c7`. The old script cited `3c61b04`, which isn't in the git log.
- **1:** I dropped "the towers can stay dark for days", which is an unchecked claim. No disaster figures appear in the script.
- **3a:** The button is labelled "Light the flame", and the passphrase field is masked, so the blur note is gone.

The RISKY shots depend on these:
- **Real phone camera:** No two-phone result exists (`docs/PHONE_TEST_RESULTS.md` is absent), so shots 1, 3b and 3e are unproven. The QR tests used perfect pixels only.
- **Live gateway:** Shots 3c to 3e need it. The sync line only reads "Delivered 1 flame" if no other sealed messages are on the board, so use a fresh passphrase.
- **Phone clocks:** A phone clock ahead of the server is rejected as `lifetime`, so use automatic time.
- **Shot 3e wait:** The reply arrives on the next sync, not by push. Switching away from the page and back triggers one at once.
- **Shot 4d:** `TODO(human)`: screen-record the Crew board.

I also added the fresh-passphrase and automatic-time conditions to the "Must be true before filming" checklist.
```

Corrections made afterwards by the lead worker are listed in docs/kiro-evidence.md (section "demo-director").
