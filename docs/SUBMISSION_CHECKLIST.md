# Kiroween 2026 submission checklist

Deadline: Saturday 5 December 2026, 07:00 JST (Friday 4 December, 2:00 pm Pacific). Target: submitted by Friday 4 December, 20:00 JST. After the deadline nothing linked from the submission may change.

Keep this file true. Tick a box only when the thing has been checked, and say how. Last checked: 2026-12-03 by a Kiro worker, from the repo and live URL. Unticked items are human items or not yet verified.

## Project
- [x] Working application built with Kiro. Checked: `npm run typecheck` and `npm run lint` clean, `npm test` 235 passed and 7 skipped; Kiro use is recorded in `docs/kiro-log.md`.
- [x] Everything created after 30 October 2026; any pre-existing code disclosed (currently: none). Checked: first commit date is 2026-12-02 (`git log`). Pre-Kiro drafts (brief, four steering files, README, AGENTS.md, LICENSE, .gitignore) are disclosed in the log and README as provenance.
- [x] Category: Resurrection (stated in README and `.kiro/steering/kiroween.md`)

## Repository
- [x] Public on GitHub. Checked: `gh repo view` says `PUBLIC`, https://github.com/JasonYeYuhe/onibi.
- [x] Open-source licence detected by GitHub and shown in the About section. Checked: `gh repo view` licenseInfo key `mit`. The About sidebar itself is not seen; `TODO(human)` look once in the browser.
- [x] `/.kiro` at the root with specs, hooks and steering; not in `.gitignore`. Checked: 35 files tracked under `.kiro`; `git check-ignore` on a spec file reports not ignored.
- [ ] Source, assets and setup instructions complete: a fresh clone builds and runs from the README alone. Not verified: needs a clean clone and `npm ci`, `npm run build` (human or a later worker).
- [ ] No secrets anywhere in the history. Partly checked: a search of the last 40 commits for token patterns matched only the scanner's own patterns in `scripts/scan-secrets.mjs`. A full-history scan is still to do.
- [x] README has the 30-second judge path and a limitations section. Checked: both sections exist in `README.md`. It still has `TODO(human)` markers (video link, demo passphrase).

## Application
- [ ] Public URL works in a private browser window, on desktop and on a phone. Partly checked: `curl` to https://onibi-eta.vercel.app returned HTTP 200 and `/api/board` returned `{"drillOnly":true,"messages":[]}` on 2026-12-03. A browser and a phone check are human items.
- [ ] Works with the network disabled after first load. The Playwright offline test exists (`tests/e2e/offline.spec.ts`); it was not run for this checklist. Verify with `npm run test:e2e` and in a real browser.
- [ ] Two real phones in airplane mode can exchange messages (human test: `docs/PHONE_TEST.md`)
- [x] Simulator runs on a laptop alone. Checked: Two Lanterns exists (`src/ui/lanterns/`) and its e2e test is `tests/e2e/two-lanterns.spec.ts`; the exchange unit tests pass in `npm test`. Not run in a browser by this worker.
- [ ] Stays online, free, until 29 January 2027

## Video (human)
- [ ] Under three minutes (script: `docs/submission/video-script.md`, planned 2:40)
- [ ] Public on YouTube (uploaded early: processing can take hours)
- [ ] Shows the project working on real phones in the first 15 seconds
- [ ] Shows Kiro on screen: a spec, a hook, steering, the Crew board
- [ ] No copyrighted music, no third-party trademarks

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
