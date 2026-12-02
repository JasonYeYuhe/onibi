# A11y and i18n review (kiro-cli, a11y-i18n-reviewer)

- Date: 2026-12-02 23:44:31 JST
- Tool: kiro-cli 3.8.1, agent `a11y-i18n-reviewer` (workspace agent, now loaded from `.kiro/agents/a11y-i18n-reviewer.json`; see docs/kiro-evidence.md for why)
- Command: `kiro-cli chat --agent a11y-i18n-reviewer --no-interactive --trust-tools=read,fs_read --trust-workspace "Review src/ui and src/i18n and report."`
- Wall time: 3m33s. Exit code 0. Output below is verbatim stdout; no tool other than read was trusted.

---

I made no edits. The read tool returned file contents without line numbers, so locations below are file plus component or JSON key. Numbered locations would need another pass.

I read all of `src/ui`, `src/i18n`, `src/index.css`, `src/app/AppShell.tsx` and `src/kinds/*.ts`. I did not read the rest of `src/app` or `src/transports`. I rendered nothing in a browser. Touch sizes come from Tailwind classes, contrast ratios are my own calculation, and the Japanese is my judgement, not a native review.

## 1. i18n coverage

No key exists in only one locale. I compared the root catalogues and all 11 `ns/` pairs by eye. I found no user-visible string outside `t()`. The only literals are glyphs and separators (`✓ ✗ ⇧ ☰ ! · ×`).

| Severity | Location | Problem | Fix |
|---|---|---|---|
| Low | `i18n.test.ts`, "have no empty values and the same placeholders" | The placeholder check covers only `en.json` and `ja.json`. The `ns/` files have no placeholder parity check. | Loop over `catalogs.en` and `catalogs.ja` instead. |
| Low | `CatchScreen` (`catch.error.${…}`), `KindleScreen` (`kindle.fail.${…}`), `TwoLanterns` (`lanterns.error.${…}`), `BoardScreen` (`board.reply.${…}`), `SettingsScreen` (`settings.persist.${…}`), `Scanner` | Dynamic keys are not checked against their unions. `t()` falls back to English, then to the raw key, so a gap would not show up in tests. | Add a test that enumerates each reason union and asserts the key exists in both locales. |
| Low | `ghost.pass`, `ghost.catch`, `counter.hops`, `counter.age`, `lanterns.pass.waiting`, `placeholder.soon` | These keys look unused. Pass and Catch use their own ghost lines, and `Placeholder` is unreachable because every route is handled. | Delete them, or use them. |

## 2. Targets, labels, focus, keyboard

All touch targets are at least 48 px. Buttons, links, inputs and the range use `min-h-12`, nav links use `min-h-14`, and the 24 px checkboxes sit inside `min-h-12` labels. Pass and Catch work from the keyboard because every control is a native button or link, and Enter on "Start camera" counts as a user gesture.

| Severity | Location | Problem | Fix |
|---|---|---|---|
| Medium | `SettingsScreen`, language `role="radiogroup"` | Buttons carry `role="radio"` but have no arrow-key handling or roving tabindex. This breaks the ARIA radio pattern. | Use native radios, or `aria-pressed` toggle buttons. |
| Medium | `SettingsScreen`, wipe confirm (`role="alertdialog"`) | The trigger button unmounts and focus drops to `<body>`. The dialog gets no focus. The destructive button comes first in the DOM and is the visually strong one. | Focus the dialog or "No, keep my data" on open. Put Cancel first. |
| Medium | `KindleScreen` (form to "lit" view), `CatchScreen` (scanning to done), `PassScreen` (Stop to Start) | The focused control unmounts when the view swaps, so focus is lost and screen readers hear nothing. | Move focus to the new `h1` (`tabIndex={-1}`) after each swap. |
| Medium | `CatchScreen`, `Ghost` line for `catch.error.bad-frame` and `catch.error.foreign` | Catch errors appear only in the Ghost bubble, which is not a live region. Screen-reader users never hear them. | Give the bubble `role="status"` when `notice` is set. |
| Low | `CatchScreen`, `<p role="status" aria-label={t('catch.flame')}>` | The `aria-label` can replace the "3 of 9 frames" content in the accessible name. | Remove `aria-label` and put the label in `sr-only` text inside the paragraph. |
| Low | `Button.tsx` | No disabled styling. The Kindle submit button (disabled when the body is empty) and "Passing…" look identical to enabled ones. | Add `disabled:opacity-50 disabled:cursor-not-allowed`. |
| Low | `AppShell` (`main key={route}`) | Route changes move no focus and announce nothing. Only the title changes. | Focus `h1` on route change. |
| Low | `screens.tsx`, `scrollToLanterns` | The scroll leaves keyboard focus at the top of the page. | Focus the `#two-lanterns` heading after scrolling. |
| Low | `FlameCard` status glyphs `⇧`, `☰`; Kindle `Meter` `✗ !`; Settings `✓` | Screen readers read the symbols aloud ("hamburger", "trigram"). | Wrap them in `<span aria-hidden="true">`. |
| Low | `KindleScreen` `Meter` | Moving to "almost full" or "too long" is not announced. | Add a polite live region for the level change. |
| Low | `KindleScreen` password input, `BoardScreen` family input, `FlameCard` unlock input (`type="password"`) | Secure fields on iOS may block Japanese IME conversion for 合言葉. I have not verified this on a device. | Test on an iPhone. If it fails, use `type="text"` with `-webkit-text-security` and a show/hide toggle. |
| Low | `TwoLanterns`, `lanterns.step1` ("on the left") | The phones stack vertically below the `@2xl` container width, so "left" is wrong on a phone. | Say "on Phone A". |
| Low | `TwoLanterns`, Gateway `Card` (h2) with an `h4` inside | Heading levels skip from h2 to h4. | Use h3. |
| Low | `Ghost` | The mood is announced twice: the `svg` has `role="img"` with a label, and there is an `sr-only` mood prefix. | Mark the svg `aria-hidden`. |

## 3. Colour and motion

I found no meaning carried by colour alone. The urgent kind has a text label and a distinct icon. Nav state has an underline and `aria-current`. Counters use symbols and text. CSS already stops flicker, drift, sweep and smooth scroll under `prefers-reduced-motion`.

| Severity | Location | Problem | Fix |
|---|---|---|---|
| Medium | `QrLoop.tsx`, `SettingsScreen` fps range (2 to 8) | The animated QR runs regardless of `prefers-reduced-motion`. At up to 8 fps, large black-and-white flashing may exceed the WCAG 2.3.1 limit of three flashes per second. I have not measured real frames. | Show a one-line warning before playback. Under reduced motion, start paused with Next and Previous frame buttons. Consider a lower default. |
| Low | `CatchScreen` `ReceivedRow` (DRILL in ember), `TwoLanterns` (`border-ember/60` on failure, SIMULATED badge, gateway error), `SettingsScreen` (`!bg-ember` on the wipe button) | `design-language.md` reserves ember for urgent needs. DRILL is also styled three ways: fire in Board, ember in Catch, bone elsewhere. | Style DRILL consistently in bone with a border. Use ember only for the "need" kind. |

## 4. Contrast

None fail. Ratios against `#0b0f14`:

| Pair | Ratio |
|---|---|
| bone text | about 15.1:1 |
| fire | about 12.3:1 |
| ember | about 8.2:1 |
| `bone/70` | about 7.7:1 (about 6.9:1 on a card) |
| `border-bone/40` | about 3.2:1 (meets the 3:1 non-text minimum) |
| Focus ring (fire) | about 12:1 |

| Severity | Location | Problem | Fix |
|---|---|---|---|
| Low | `BoardScreen` place input, `TwoLanterns` message input | No placeholder colour is set, so the browser default applies. I have not checked what the default gives on this background. | Add `placeholder:text-bone/60` (about 5.5:1 by my estimate). |

## 5. Message text as HTML

None found. There is no `dangerouslySetInnerHTML` or `innerHTML` in the files I read. Notice, family, Catch, FlameCard and TwoLanterns text all render as JSX text. The `t()` replacer is a function, so `$` sequences in names are inert. The only template literal in markup is the static `<style>` in `TwoLanterns`.

| Severity | Location | Problem | Fix |
|---|---|---|---|
| Low | `BoardScreen` `Who`, `FlameCard` name and place, `board.from` | Untrusted name and place strings could carry bidi override characters that make a line display misleadingly. | Wrap them in `<bdi>`. |

## 6. Japanese

Nothing overflows. Strings wrap, and the nav labels fit. The wording below is inconsistent in several places.

| Severity | Location | Problem | Fix |
|---|---|---|---|
| Medium | `catch.ja.json` (`catch.intro`, `catch.error.bad-frame`, `catch.done.title`, `catch.done.ghost`), `pass.ja.json` `pass.hold.many` | These use 炎, but the rest of the app and the design use 火. | Use 火. |
| Medium | `lanterns.ja.json` `lanterns.ghost.done` | It says 掲示板, but the product term is 伝言板. | Use 伝言板. |
| Low | `catch.progress`, `catch.waiting`, `pass.frame`, `pass.progress`, `settings.fps.value`, `lanterns.pass.sending`, `lanterns.pass.scanning` | One concept has three counters: 枚, コマ and 片. | Use 枚 throughout. |
| Low | `catch.item.hops` and `counter.hops` (ホップ), `lantern.hops.*` (回経由), `lanterns.list.hops` (回中継) | Three terms for hops, and ホップ is jargon. | Use 回経由 everywhere. |
| Low | `nav.kindle` (灯す), `route.kindle.title` (火を灯す), `kindle.submit` and `lantern.empty.action` (火をともす), `pass.empty.kindle` and `pass.empty` (灯をともす), `sync.delivered*` (灯) | The verb and the noun vary in kana, kanji and 灯 versus 火. | Pick 火を灯す and use 火 for the noun. |
| Low | `catch.ja.json` (`{count} 件`), `pass.ja.json` (`{n} 枚目`, `{total} 枚中`) | There are spaces around numerals. The other files have none. | Remove the spaces. |
| Low | `board.family.found` | "この端末で開いた数：{n}" is stiff. | "{n}件のメッセージを開きました" |
| Low | `lantern.carried` | "運搬中（未配達）" is bureaucratic and conflicts with the "plain words" principle. | "運んでいます（まだ届いていません）" |
| Low | `landing.about` | "Onibiについて、できないこと" reads as a run-on. | "Onibiについて／できないこと" |

---

## Resolution

Written 2026-12-03 by the UI worker after checking each finding against the code. "Fixed" means changed in the same commit as this section.

### 1. i18n coverage
- ns/ placeholder parity: fixed. `src/i18n/i18n.test.ts` now loops over the merged catalogues (`catalogs.en`, `catalogs.ja`).
- Dynamic keys: fixed. `src/i18n/dynamic-keys.test.ts` checks every `kindle.fail.*`, `lanterns.error.*`, `settings.persist.*`, `catch.error.*`, `scanner.error.*`, `ghost.*`, `route.*`, `nav.*` and `lanterns.ghost.*` key in both locales. The reason lists are typed `Record<Union, true>`, so a new reason fails the typecheck until it is listed.
- Unused keys: confirmed by grep and deleted from both locales: `ghost.pass`, `ghost.catch`, `counter.hops`, `counter.age`, `lanterns.pass.waiting`, `placeholder.soon`. The unreachable `Placeholder` screen in `src/ui/screens.tsx` went with `placeholder.soon`.

### 2. Targets, labels, focus, keyboard
- Language radiogroup: fixed. Native radio inputs in a `fieldset`, so arrow keys work.
- Wipe confirm: fixed. Cancel comes first in the DOM and takes focus when the dialog opens.
- Focus lost on view swaps: fixed for route changes (`AppShell` focuses the new `h1`, not on first load), Kindle form to "lit" and back, Catch scanning to done, Pass Stop and Start.
- Catch errors not announced: fixed. `Ghost` takes a `live` prop (`role="status"`), used by Catch.
- Catch `aria-label` replacing the frame count: fixed. The label is now `sr-only` text inside the paragraph.
- Disabled buttons: fixed (`disabled:opacity-50 disabled:cursor-not-allowed` in `Button.tsx`).
- `scrollToLanterns`: fixed. Focus moves to the Two Lanterns heading.
- Status glyphs read aloud: fixed. Wrapped in `aria-hidden` spans in FlameCard and the Kindle meter. The Settings `✓` is gone with the radiogroup rewrite.
- Meter level not announced: fixed. The level text is in a polite live region.
- Secure fields and Japanese IME on iOS: wontfix for now. The auditor did not verify it, and a visible passphrase field is worse for a family secret in a shelter. Needs a device test; if conversion fails on iPhone, switch to a text field with a show and hide toggle.
- "on the left" in `lanterns.step1`: fixed ("on Phone A" / スマホAで).
- Heading skip h2 to h4 in the Gateway card: fixed (h3). The h4 inside each Phone card follows an h3 and stays.
- Ghost announced twice: fixed. The SVG is `aria-hidden`; the `sr-only` mood prefix stays.

### 3. Colour and motion
- Animated QR and WCAG 2.3.1: partly fixed, partly wontfix. Pass now shows a one-line notice above 4 frames per second (`pass.flash`). A reduced-motion pause mode is not added: animation is the transport, and the frames are near-equal in mean luminance, so they are unlikely to meet the general-flash definition, but nobody measured it. Open item: measure real frames.
- Ember misuse: fixed. DRILL is a bone-bordered badge in Catch, Board and FlameCard. The failure border, SIMULATED badge and gateway error in Two Lanterns use bone, and the wipe button is the normal primary style. Ember remains only for the `need` kind.

### 4. Contrast
- Placeholder colour: fixed (`placeholder:text-bone/60` on the Board and Two Lanterns inputs). The Kindle inputs have no placeholder.

### 5. Message text as HTML
- Bidi override in untrusted names: fixed. Board names and places go through `isolate()` (Unicode isolates), and FlameCard wraps name and place in `<bdi>`.

### 6. Japanese
- 炎 to 火 (catch, pass.hold.many), 掲示板 to 伝言板 (lanterns.ghost.done): fixed. The 掲示板 in `about.history.r1.old` is the 1980s BBS and stays.
- Counters (枚, コマ, 片): fixed, 枚 throughout.
- Hops (ホップ, 回経由, 回中継): fixed, 回経由 throughout. `counter.hops` was unused and deleted.
- Kindle verb and noun: fixed, 火を灯す and 火 for the noun. The nav label 灯す stays as the short form.
- Spaces around numerals in catch and pass: fixed.
- `board.family.found`, `lantern.carried`, `landing.about`: fixed with the auditor's wording.
- The auditor's Japanese is not a native review; a native read of the final strings is still open.
