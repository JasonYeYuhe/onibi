# How Kiro was used to build Onibi

Every claim below ends with a pointer: `(log: <heading>)` refers to an entry in `docs/kiro-log.md`, `(evidence: <heading>)` to `docs/kiro-evidence.md`, or a file path. Where something did not work, it says so.

Provenance: the idea, `docs/BRIEF.md` and the first four steering files (`product.md`, `tech.md`, `structure.md`, `kiroween.md`) were drafted before the Kiro session with another assistant, together with `README.md` (first version), `AGENTS.md`, `LICENSE` and `.gitignore`. No application code existed then. Specs, hooks, agents, MCP configuration and all code are Kiro's. (log: 2026-12-02, "Before Kiro (provenance)")

## Kiro surfaces

| Surface | Used? | Evidence |
|---|---|---|
| Kiro Crew | Yes. The lead agent and parallel Kiro workers wrote the specs, hooks, agents, and all code. | log: 2026-12-02 night, first parallel wave |
| Kiro CLI (kiro-cli 3.8.1) | Yes, for audits by the custom agents, hook and MCP tests, and one comparable task. | evidence: all headings; log: 2026-12-03 early morning |
| Kiro IDE | Not used. The log has no IDE session. Hooks in `.kiro/hooks` and agents in `.kiro/agents/*.md` were written to the documented IDE formats but never seen running in the IDE. | log: 2026-12-02 23:05, "docs lookup" ("not yet confirmed in a live Kiro IDE or CLI run") |
| Kiro Web | Not used. | no log entry |

## Custom agents

Four agents live in `.kiro/agents/`: `protocol-auditor` (read-only), `a11y-i18n-reviewer` (read-only), `demo-director` (may write only the video script) and `onibi-builder` (builder with Playwright and Context7 MCP). (log: 2026-12-02 23:20, "custom agents")

- The protocol auditor, run through kiro-cli, found two high-severity bugs that no test covered: nothing rejected a far-future `createdAt` (about 200 such `need` messages would evict a whole store and sit on top of the board for decades), and the gateway's rate limits counted bundles, not messages (about 15,000 stored messages a minute from one IP). It also showed a small-order Ed25519 key was accepted under noble's default. A worker fixed all of it test-first: 9 of 12 new core tests and 13 new gateway tests failed before the fix. Two suspicions did not hold (deep CBOR nesting and a deflate bomb were already handled) and became regression tests. (log: 2026-12-03 00:20 and 00:45; `docs/audits/protocol-audit.md`)
- The a11y/i18n reviewer found, among other things, footer links under 44 px, missing focus handling after view swaps and an animated QR that ignores reduced motion. Each finding was resolved as fixed, won't fix with a reason, or false positive with evidence. (log: 2026-12-03 00:40; `docs/audits/a11y-i18n-review.md`)
- What did not work: the first CLI run failed with `Mode 'protocol-auditor' not found`, because the CLI loads only `*.json` agents and the agents were `.md`. JSON siblings were added. The read tool gave no line numbers, so findings are located by symbol. (evidence: 2026-12-02 23:40)
- `demo-director` was run for real through kiro-cli (185 s, exit 0). Told to check each shot of the video script against the code and mark it TRUE, RISKY or FALSE, it read about 60 files and made one write, and it found two false shots a human pass had missed: a "frame 3 of 9" counter in a story that carries one message (one message is a single static code, so no counter appears), and a `roadclosed` kind "appearing" when that kind was already committed. It also removed "thousands of random inputs" (fast-check runs 100 by default). The agent made a false claim of its own: it said the audit-fix commit `3c61b04` was not in the history and replaced it with `6b392c7`. `3c61b04` is on `main`; `6b392c7` has the same message and is on no branch (the hash changed in a rebase merge). The agent had only the read and write tools, so it could not run `git log`, and it stated the claim as fact. The lead checked with `git cat-file` and `git branch --contains` and restored the hash. Lesson: an agent's statements of repo facts need checking like anyone's. The path-limited write held for the one write that was made; a denied write to another path was not tested. (log: 2026-12-03 01:10, "demo-director"; evidence: 2026-12-03 00:50; `docs/audits/demo-director.md`)

## Agent hooks

Six hook files in `.kiro/hooks/`: `core-tests-on-save`, `i18n-parity`, `protocol-doc-sync` (agent action), `add-kind-from-spec`, `quality-gate-before-push` and `no-secrets`. Each calls a script in `scripts/`. (log: 2026-12-02 23:15)

The real finding: these standalone hook files use the documented `v1` format with `PostFileSave`, and under kiro-cli 3.8.1 a probe hook of that form never fired. We did not observe them in the IDE either, since the IDE was not used, so their IDE behaviour is untested. In the CLI, hooks live in the agent JSON as camelCase events (`preToolUse`, `postToolUse`, `userPromptSubmit`, `stop`) and match on tool name only, so a wrapper (`scripts/hook-when.mjs`) filters by file path. The real STDIN shape was recorded. (log: 2026-12-03 00:30; evidence: 2026-12-02 23:48)

- A hook doing real work: saving a kind spec through `kiro-cli chat --agent onibi-builder` generated `src/kinds/watertap.ts` and regenerated the registry with no script run by the agent. (log: 2026-12-03 00:30)
- Weakness: the CLI does not show hook output to the model, even on exit code 2. An i18n guard hook ran and printed the missing key, and the agent reported it saw nothing. Generation hooks work well in the CLI; guard hooks are silent. (evidence: 2026-12-02 23:48)
- A later run adding the `roadclosed` kind found the agent had to run the scaffold script by hand because the standalone hook did not fire. (evidence: 2026-12-02 23:51)
- Two script-level problems caught along the way: the pre-push gate scans every string in the hook input, so a `write` containing push text could trigger it (suggested fix: check `tool_name` and `tool_input.command`), and a kind template that held real values hid mistakes (fixed: placeholders plus a loud failure). (evidence: 2026-12-02 23:48 and 23:51; log: 2026-12-03 00:35)

## Spec-driven development versus vibe coding

Spec-driven: three specs under `.kiro/specs/` (`core-protocol`, `pwa`, `gateway-board`) with EARS requirements, design with correctness properties, and tasks, plus per-kind specs in `.kiro/specs/kinds/`. The specs were written by the Crew agent as files in the Kiro spec layout, not through the IDE's spec UI. (log: 2026-12-02 23:10)

- The spec changed the plan: requirement R2.5 forced a number early. With a 360-byte body cap the largest signed message is about 580 bytes, so the frame limit became 640 bytes, which keeps property 11 honest. Also, a message is a bundle of one (one code path), and hop count lives in the bundle so relaying never breaks a signature. (log: 2026-12-02 23:10)
- Spec-driven parts (i18n parity, router, core) arrived with tests and needed little rework. (log: 2026-12-02 night, ui-shell)
- Vibe-coded on purpose: the Ghost and Flame components, one pass each with no spec. Fast for visuals; rework went into details (pupil position, eyelid coordinates, a bottom-anchored scale so the flame shrinks to its base). Weakness: the worker could only read the SVG, not see it, and these two components have no tests. (log: 2026-12-02 night, ui-shell)
- The spec and the code drifted, and it was measured. Reconciling each `tasks.md` with the repo found 11 unticked boxes for work that already existed (for example the Lantern screen, the install prompt, the offline test) and 9 finished tasks that no spec listed (audit hardening, the kind kit, the frame-size setting, scan and code details panels, the update banner, the lazy decoder). Each `design.md` now ends with a "Changes during build" section, and all 45 tasks are ticked against the code. Specs were useful for splitting work between parallel workers; keeping them current did not happen by itself and took a deliberate pass. (log: 2026-12-03 01:10, "spec drift"; `.kiro/specs/*/tasks.md`)
- Cost of parallel work: each task pays for brief writing, path ownership and a lead who merges. My first spawn call mixed a `task` and a `tasks` array, so the first worker received a pointer to text it never got and refused (0.36 credits). Lesson: put each brief in a file and give the worker one line. (log: 2026-12-02 night, team dispatch)

## What automated tests did not catch: the update banner and the stranger review

- **Update banner.** The service worker was first set to update silently. In practice, after a deploy an open page kept the old version until it was reloaded twice, and an automatic reload could cut a QR transfer in half. It now waits and shows a banner ("Update now" or "Later", `src/app/UpdateBanner.tsx`). The reason came from using the app, not from a spec, and the offline end-to-end test still passes with the new registration. (log: 2026-12-03 01:00, "update flow")
- **Stranger review.** A worker that had not seen the build reviewed screenshots of the live site at three viewports in both languages. It found five P1 problems, none visible to the 276 automated tests then in the repo: (1) a sync line said "Received 2 replies" on a fresh profile; (2) the first Pass on an empty phone showed the camera error line; (3) flame lists were clipped mid-card; (4) the landing page had four primary buttons; (5) the real-gateway buttons used jargon. It also flagged unnatural Japanese (「アニメ送信の速さ」 reads as "anime sending"). (log: 2026-12-03 01:20, "independent stranger review")
- **The honesty bug.** Problem 1 was not a code error. Any online phone pulls every sealed message from the board so it can carry it onward, which is correct, but the line called those "replies". That broke the product rule that the app never implies a delivery that has not happened. The fix (commit `712c987`): the line now says "Picked up N sealed flames to carry", appears only on Lantern and Board and only after a sync that delivered or picked up something, and shows the time. `src/app/sync.ts` (`reportMessage`), `src/i18n/ns/sync.en.json`. The same commit (message: "honest sync line, Two Lanterns first step and single primary, gateway wording, per-locale drill data, install prompt, ja copy edit") also changed the Two Lanterns first step and its single primary button, the gateway button wording, drill data per locale, the Japanese copy and added the install prompt. Whether every one of the five findings is closed was not re-reviewed by a second stranger.
- **Limits of this evidence.** The reviewer looked at screenshots, not at a real phone camera. No real two-phone result exists yet.

## Steering

Seven files in `.kiro/steering/`. Always on: `product.md`, `tech.md`, `structure.md`, `kiroween.md`. File-scoped: `design-language.md` (matches `src/ui/**`) and `protocol-invariants.md` (matches `src/core/**`). Manual: `add-a-message-kind.md`. (log: 2026-12-02 23:00, "steering"; 23:18)

- The steering file for adding a kind was followed by the CLI agent to produce a whole kind (spec, kind file, registry, log entry) in 36 seconds. (evidence: 2026-12-02 23:51)
- Not shown in the log: a before/after of a response that steering fixed. We do not claim one, because the log has no measured example. `TODO(human)`: add one if you saw it.

## MCP

`onibi-builder` declares two servers inline: Playwright (25 tools) and Context7 (2 tools). Under kiro-cli both start with no errors. A Context7 call needed `@context7` in `allowedTools` (the `--trust-tools` flags did not work non-interactively); that was fixed in `.kiro/agents/onibi-builder.json`. (log: 2026-12-03 00:35; evidence: 2026-12-02 23:58)

- What did not work: Crew could not write `.kiro/settings/mcp.json` (protected file) and the supported route was refused, so there is no project-level MCP file; the servers live in the agent file. (log: 2026-12-02 23:22)
- A Playwright MCP tool call was not exercised in the evidence run, and the Context7 call returned only a header in the part captured. We do not claim MCP-driven UI checks beyond what the log shows. (evidence: 2026-12-02 23:58)
- The Playwright test suite (`tests/e2e`, run by the project's own Playwright, not through MCP) is separate. It includes an offline test with the network disabled. (log: 2026-12-03 00:50)

## Property-based testing

Fifteen properties from `docs/BRIEF.md` section 6, written into the spec design and implemented in `*.pbt.test.ts` with fast-check (9 files, 76 passing cases, 30 of them the per-kind cases of P15; run counts are fast-check's default of 100 unless a test sets `numRuns`). `npm test` on 2026-12-05 (PR #18): 280 passed, 7 skipped. 270 tests and 24 e2e tests were green on 2026-12-04 while a phone could not pass its own message once the board held 25 sealed replies; an outside check found it, not a test (see `docs/kiro-log.md`, 5 December). The frame-size setting added a property file of its own, `src/core/framing.sizes.pbt.test.ts`.

- Most properties (P1 to P4, P6, P7, P13) passed first time with no counterexample. A note worth keeping: P3 (eviction commutes with merge) only holds if a message's content is a pure function of its ID, so the generator builds messages that way. (log: 2026-12-02 night, core-b)
- P10 comparator story: P10 produced shrunk counterexamples (two `safe` messages with createdAt 0 and 1). They were bugs in the test's own comparator, where the sign was inverted twice, not in the code. (log: 2026-12-02 night, core-a)
- A bug found by inspecting output, not by a property: `cbor-x` encodes a `Uint8Array` as a tagged byte string in browsers but a plain one in Node, so the same message would have had different bytes, and different IDs, per platform. Fixed with `tagUint8Array: false` and a pinning test. `cbor-x` also writes integers of 2^32 and above as float64, so timestamps are limited to uint32. (log: 2026-12-02 night, core-a)
- P14 (real QR round trip through zxing) failed on first run because the decoder checked `instanceof ImageData`, which Node lacks. (log: 2026-12-02 night, qr-transport)
- The audit-found bug story: the far-future `createdAt` bug was not found by any property because no property asked about the clock. After the fix, `selectBundle` skipping future-dated messages broke P10, and the property test showed that the rule change reached the bundle path. (log: 2026-12-03 00:45)
- Exhaustive companion: P8 also runs every single bit flip of one encoded message. (`src/core/message.pbt.test.ts`)
- Limits: P14 proves the codec path with perfect and blurred pixels, not a phone camera. Phone tuning is a human test. (log: 2026-12-02 23:00 spike)

## Kiro powers

`kiro-cli powers` has only `install` and `uninstall`, no list command. The catalogue at kiro.dev/powers was read (about 40 entries) and none was adopted: browser-testing powers need accounts or paid services and Playwright MCP already covers it; deployment powers conflict with Vercel as the host and with the rule that the lead publishes; docs and cloud powers do not apply. Nothing was installed. We do not claim a power was used. (log: 2026-12-03, "Powers"; evidence: 2026-12-02 23:55)

## Crew versus CLI

One comparable task, adding the `roadclosed` kind: the CLI agent finished in 36 seconds, read steering directly and noticed the template quirk and the missing hook by itself. Crew pays for briefs and merging but moves many areas at once. Use the CLI for small, procedural, steering-driven tasks and Crew for wide parallel work. CLI weaknesses seen: repo `.md` agents and `.kiro/hooks` do not load, non-interactive runs need explicit `allowedTools`, no credit figure, no line numbers. (evidence: 2026-12-02 23:51)

The first parallel wave: five workers, 3 to 9 minutes each, 0.4 to 8.5 credits each; about 135 credits across workers by the end of the log (the lead's own usage is not visible). (log: 2026-12-02 night; "Credits so far")

## What did not work, in one place

- MCP project file could not be written from Crew. (log: 2026-12-02 23:22)
- The host's publish-safety rule blocked shell commands whose text contained a push command as words, and a multi-file heredoc that matched an ssh pattern. Nothing ran; file-write tools were the fix. (log: 2026-12-02 23:25; night, policy blocks)
- The CLI did not load the repo's `.md` agents. (evidence: 2026-12-02 23:40)
- The repo's `.kiro/hooks` files did not fire in the CLI, and CLI hook output is not shown to the model. (evidence: 2026-12-02 23:48)
- The `.gitignore` was rewritten by a Vercel CLI command to add `.env*`, which would have hidden `.env.example`; the worker caught it in `git diff` and reverted it. (log: 2026-12-02 night, gateway)
- A sync line called pulled sealed messages "replies" (the stranger review above). Correct behaviour with dishonest wording; fixed. (log: 2026-12-03 01:20)
- The `demo-director` agent stated a wrong commit hash as fact. (log: 2026-12-03 01:10)
- A worker blamed the app for a cleared passphrase field; a later measurement showed a race in the test. (log: 2026-12-03 00:50)
- An integration bug of mine: passing a clock into the decoders broke four board-model tests with 2027-dated fixtures; the fix was a `now` parameter, not a weaker rule. (log: 2026-12-03 00:55)
- First failure of the QR spike script: it assumed `uqr.encode` returns a matrix. (log: 2026-12-02 23:00)
