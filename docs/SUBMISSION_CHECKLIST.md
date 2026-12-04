# Kiroween 2026 submission checklist

## Dates (JST)

| When | What |
|---|---|
| Fri 4 Dec 03:00 | Feature freeze. After this, only fixes for things that break the submission. |
| Fri 4 Dec 20:00 | Target: everything submitted. |
| Sat 5 Dec 06:00 | No repository changes after this, to leave an hour of margin. |
| Sat 5 Dec 07:00 | Hard deadline (Fri 4 Dec 2:00 pm Pacific). No extensions. After it, the repo, the video and all linked material must not change. |

Keep this file true. Tick a box only when the thing has been checked, and say how. Last checked: 2026-12-05 (about 02:35 JST) by the Kiro CLI agent on branch `docs/final-close` from `86fa366` (docs only): `npm run typecheck` and `npm run lint` clean, `npm test` 284 passed and 7 skipped, `npm run check:api` up to date, `node scripts/scan-secrets.mjs` no secrets in 249 files, `gh repo view` PUBLIC and `mit`. Earlier checks: 2026-12-04 (about 14:10 JST) at `6a618bd`, from the repo, a fresh clone and the live URL. Unticked items are human items, or not yet verified, or failing.

## Project
- [x] Working application built with Kiro. Checked 2026-12-04: `npm run typecheck` and `npm run lint` clean, `npm test` 270 passed and 7 skipped (280 passed and 7 skipped on 2026-12-05 after the Pass-order fix, PR #18; 284 passed and 7 skipped after the family-reply fix, PR #19); Kiro use is recorded in `docs/kiro-log.md`.
- [x] Everything created after 30 October 2026; any pre-existing code disclosed (currently: none). Checked: first commit date is 2026-12-02 (`git log --reverse`). Pre-Kiro drafts (brief, four steering files, README first version, AGENTS.md, LICENSE, .gitignore) are disclosed in the log and README as provenance.
- [x] Category: Resurrection (stated in README and `.kiro/steering/kiroween.md`)

## Repository
- [x] Public on GitHub. Checked: `gh repo view --json visibility` says `PUBLIC`, https://github.com/JasonYeYuhe/onibi.
- [x] Open-source licence detected by GitHub. Checked: `gh repo view --json licenseInfo` key `mit`. Re-checked 2026-12-05 02:35 JST. Not looked at in a browser.
- [x] `/.kiro` at the root with specs, hooks and steering; not in `.gitignore`. Checked: 36 files tracked under `.kiro` (`git ls-files .kiro`); `git check-ignore -v .kiro/specs/pwa/tasks.md` reports nothing (not ignored).
- [x] A fresh clone builds from the README alone. Checked: `git clone` of the GitHub repo into a temp directory at `96f7878`, then `npm ci` (exit 0) and `npm run build` (exit 0). It was not run in a browser.
- [x] No secrets in the history. Checked: `git grep -E` over all 92 commits on all refs (`git rev-list --all`, 2026-12-04) for AWS key ids, GitHub tokens, Vercel Blob tokens and `sk-` keys found nothing; a private-key header appears only in `scripts/scan-secrets.mjs` (the pattern list) and, without any key body, as a parser constant inside the bundled `api/*.js`. `node scripts/scan-secrets.mjs` (which now requires a key body after the header) on the working tree at `6a618bd`: no secrets in 247 files (2026-12-05 from `86fa366` plus this docs change: 249 files); the only `.env*` file ever added is `.env.example`. This is a pattern scan, not a guarantee. `.env.local` exists on the build machine and is ignored by git (`git check-ignore .env.local` prints it).
- [x] README has the 30-second judge path and a limitations section. Checked: both exist in `README.md`. Its first screen has the one-line pitch, the live link, the video link and the judge path. No open human to-do marker is left in the repository (a grep for the marker on 2026-12-05 finds none).

## Application
- [ ] Public URL works in a private browser window, on desktop and on a phone. Partly checked: `curl` to https://onibi-eta.vercel.app returned HTTP 200, `/sw.js` 200, and `/api/board` returned `{"drillOnly":true,"messages":[...]}` (it holds sealed DRILL messages) on 2026-12-03. On 2026-12-04 at 14:46 JST, `npm run smoke:live` passed against the Git deployment of `6a618bd` (and at 13:55 JST against `f0e0eb8`) (page, service worker, manifest, WASM, board, pull, upload path). At 13:58 JST a scripted Chromium walk of the judge path (Load drill data, Pass, upload, board, `onibi-demo` lookup, reply) passed in English and Japanese at 1280 and 390 px. On 2026-12-05 `npm run smoke:live` passed against `06dcb83` (02:04 JST) and `86fa366` (02:15 JST). A private-window check by a person and a real-phone check are still human items.
- [ ] Works with the network disabled after first load. Checked in the run of `npm run build && npm run test:e2e`: `tests/e2e/offline.spec.ts` passed. On 2026-12-05 (02:05-02:18 JST) two Playwright Chromium profiles on the live site worked with the network switched off (see the two-phone item). Not seen on a real phone in airplane mode.
- [x] Playwright suite fully green. Checked 2026-12-04: 24 of 24 passed. The demo-gateway test had a race (it asserted the board read before the app made it); it now waits with `expect.poll`, and passed 5 of 5 repeated runs.
- [ ] Two real phones in airplane mode can exchange messages (human test: `docs/PHONE_TEST.md`). Not run before the deadline; the result is still open. Done instead on 2026-12-05, 02:05-02:18 JST: an emulated run on the live site with two Playwright Chromium profiles at 390x844, network off, Phone B's camera fed a 1280x720 recording of Phone A's screen (about 3 degrees of tilt, hand shake, blur, noise). The scanner read the code 1.8 s after the camera started; a 25-message pass of 10 frames was caught in 3.3 s. Emulation, not two real cameras (`docs/kiro-log.md`).
- [x] Simulator runs on a laptop alone. Checked: Two Lanterns e2e (`tests/e2e/two-lanterns.spec.ts`, 10 tests: 5 exchanges, 2 viewports, reduced motion, 2 locales) passed in the run above in Chromium, and the exchange unit tests pass in `npm test`.
- [ ] Stays online, free, until 29 January 2027 (human: check the Vercel project and Blob store limits; the account is on Vercel Pro, not Hobby, checked 2026-12-05 with `vercel billing usage`; nothing here can verify the future)

## Video
- [x] Under three minutes: 2:16, https://youtu.be/5bpZeBeQWF0 (length as reported by Jason; not measured by an agent). The published video differs from the plan in `docs/submission/video-script.md`; the note at the top of that file says how.
- [x] On YouTube at https://youtu.be/5bpZeBeQWF0. Public status as reported by Jason; an agent request to YouTube returned `Forbidden`, so it was not verified here.
- [ ] Shows the project working on real phones in the first 15 seconds. No: the video shows no real phones (no two-phone test was run).
- [ ] Shows Kiro on screen. The Water point scene is a real `onibi-builder` run in a throwaway clone at `9361e45` (spec file written, hook generated the kind and registry). Not verified here which other Kiro features are on screen.
- [ ] No copyrighted music, no third-party trademarks. Narration is a synthetic voice (Kokoro, Apache 2.0). Not checked frame by frame by an agent.

## Devpost form (human)
- [ ] Project description passes the 30-second stranger test (draft: `docs/submission/devpost.md`)
- [ ] Kiro named in the description and in "Built With"
- [ ] Application URL, repository URL, video URL
- [ ] Write-up of how Kiro was used, every claim backed by `docs/kiro-log.md` (draft: `docs/submission/kiro-writeup.md`; each claim carries a log or file pointer)
- [ ] Category and bonus prizes selected

## Bonus entries (human)
- [ ] Best Student Project: LinkedIn profile, student email, year and degree, school name
- [ ] Bonus Blog: public post on a third-party platform, published before the deadline, stating it was written for the Kiroween 2026 hackathon (draft: `docs/submission/blog-post.md`)
- [ ] Social Blitz: public post that **starts with** `#KiroweenHackathon26`, saying what you like best about Kiro and how it changed your approach. Written in your own words: it is judged on original thought (facts: `docs/submission/social-post-facts.md`)
- [ ] Optional, only if ahead: Best Kiro Crew App needs a separate public repository

## Remaining human steps, in order

Done or overtaken by events (2026-12-05 02:35 JST): steps 1, 4, 5 and 6 are done; step 2 was not done (no two-phone test; an emulated run is in the log); step 3 was done in emulation only. Still open: 7, 8, 9 and 10.

1. Before Fri 03:00: re-run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build && npm run test:e2e` after any last change and update the counts in `README.md`. (The demo-gateway race is fixed.)
2. Run the two-phone test in `docs/PHONE_TEST.md`; save the result as `docs/PHONE_TEST_RESULTS.md`; set the default frame size and speed if the result says so; add the result to the README and to `docs/kiro-log.md`.
3. Run the whole family story once off camera with a passphrase you will not reuse on camera (Kindle, Pass, Catch, sync, board lookup, reply, back to Phone A).
4. Fri 03:00 feature freeze. Make a last commit with the final README counts and links.
5. Film and edit the video (`docs/submission/video-script.md`, "Recording checklist"). Under 3:00, public, no copyrighted music. Upload to YouTube early, because processing can take hours.
6. Put the video link in `README.md`, `docs/submission/devpost.md`, `docs/submission/social-post-facts.md` and the blog post. Resolve the remaining human to-do markers.
7. Publish the blog post on a third-party platform and the social post (starts with `#KiroweenHackathon26`, your own words).
8. Fill in the Devpost form, tick the bonus categories, and submit by Fri 20:00.
9. Open the submission as a stranger would: the live URL in a private window, the repo page and licence, the video, the write-up.
10. No repository changes after Sat 06:00. Do not push after the deadline.
