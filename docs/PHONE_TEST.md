# Two-phone test (for Jason)

Goal: show that two real phones in airplane mode can pass a message, and find the frame size and speed that work. QR codes are read by a phone camera, and tests so far used perfect pixels only (`.kiro/specs/pwa/design.md`), so this test decides the defaults (now "Code size" 480 bytes and "Animated Pass speed" 4 frames per second). No result with two physical phones exists: the test was not run before the deadline, and its result is still open. An emulated two-browser run on 5 December 2026 is recorded in `docs/kiro-log.md`; it is not a camera-to-camera result. Allow 30 minutes.

You need: two phones (call them A and B, ideally one iPhone with Safari and one Android with Chrome), a laptop for the board, a room with normal light and one with dim light.

## Before you start (online)

1. On both phones, open https://onibi-eta.vercel.app once while online. Wait for the landing page to finish loading. If an "Update now" banner appears later, press it only between tests, never during a Pass or Catch.
2. Install prompt: on the Lantern screen, a one-time card "Add Onibi to your home screen" appears (a button on Android Chrome; the line "On iPhone: tap Share, then Add to Home Screen." on iPhone). On iPhone, use Safari, tap Share, then "Add to Home Screen", and open Onibi from the new icon. Note whether the card appeared. Then open Settings, find the card "Keep it on your phone" and press "Ask the phone to keep my data". Note the answer ("Done. The phone will keep your flames.", "The phone did not agree. ...", or "This browser cannot do that.") in the table; iOS may evict an unused page's offline data.
3. Both phones: open Settings, set the language you will use under "Language", and note the current "Animated Pass speed" (default 4 frames per second, adjustable 2 to 8) and "Code size" (default "Medium", 480 bytes).
4. Check each phone's date and time are correct (a clock more than one hour ahead makes the gateway reject your messages).

## Test 1: one message, one static code (must pass)

1. Switch both phones to airplane mode. Do not turn Wi-Fi back on.
2. Phone A: open Kindle, pick "I'm safe", write a short line, leave the passphrase empty, press "Light the flame", then "Pass it to someone" (or open Pass).
3. Phone B: open Catch and press "Start camera". Allow the camera when asked (permission only appears after the tap).
4. Point B at A's screen, 15 to 25 cm away, screen brightness full on A.
5. Expected: B shows the "Flames caught" card with "1 new" and a row with "1 hop". Phone B's Lantern shows the flame with "Signature valid". A single short message is one static code, so no frame counter appears.
6. Repeat three times; note how many scans worked.

## Test 2: bundle of several messages (animated)

1. Phone A: Kindle 4 to 6 messages, some "We need help" messages and some "Public notice" messages. Open Pass: you should see an animated loop and the text "frame n of total".
2. Phone B: Catch. Expected: "{have} of {total} frames" rising until done, then the "Flames caught" card with a list.
3. Note how long it took and whether B stayed on "Waiting for the first frame." or needed "Start over".
4. Do it again in dim light.

## Test 3: family message and board (needs one phone online)

1. Phone A (airplane mode): Kindle a message with a family passphrase. Pass it to B.
2. Phone B: open the Lantern screen, then turn airplane mode off. The line under the cards reads "Offline" first. Wait for the sync line: on the live site it usually reads "Delivered 1 to the board. Also took N sealed messages for other families, to carry on." (the board already holds sealed messages), and "Delivered 1 flame to the board" only on an empty board. If it says anything else, note what it says.
3. Laptop: open https://onibi-eta.vercel.app, go to Board, type the same passphrase in "Family passphrase" and press "Look up". Expected: "Opened on this phone: 1" and the message, if the passphrase is new (use one of several words that nobody has used before). With the public demo passphrase `onibi-demo` the count is large, because every demo run adds drill copies. A wrong passphrase must show "Nothing found. ...".
4. On the laptop, press "Reply to this" under the message, write a reply and press "Send reply". Your reply appears under that message as "Your reply". Expected text: "The board has your reply. It reaches the shelter only when a phone with signal picks it up and carries it in." Phone B syncs (stay online; switching away from the page and back triggers a sync at once) and the line reads "Also took 1 sealed message for another family, to carry on. Only they can read it." (or the "Also took N" form). Then carry it to A by Pass and Catch with both in airplane mode.
5. Expected: on A's Lantern, the reply card reads "Sealed message" until you type the passphrase in "Family passphrase (合言葉)" and press "Unlock".

## Speed and frame size sweep

Both settings are on the sending phone's Settings screen: the card "Code size" has three choices ("Large code, easiest to scan" = 320 bytes, "Medium" = 480, the default, and "Small code, fewest frames" = 627), and the card "Animated Pass speed" is a slider from 2 to 8 frames per second. The receiving phone reads every size.

Two panels show the numbers to copy:
- Pass, "Code details": Frames, Bytes per frame (of limit), Frames per second, QR version, Modules, Module size (CSS px, code side), Device pixel ratio.
- Catch, "Scan details": Reader (built-in BarcodeDetector or WASM ZXing), Read attempts per second, Last successful read, Frames seen, New frames, Ignored frames. Catch also offers "Torch" and "Zoom" when the camera supports them; note whether they helped.

1. On the sending phone, open Settings and choose "Code size" 320, then 480, then 627.
2. For each size, set "Animated Pass speed" to 2, then 4, then 6 frames per second.
3. For each of the nine combinations, run Test 2 once and fill in the table.
4. On every run, copy from the two panels: bytes per frame, QR version and modules, frames seen, new frames, ignored frames, and the time to finish.

## iPhone Safari notes

- Camera: HTTPS only (the live site is). Tap "Start camera" yourself; Safari rejects a camera start that did not come from a tap. If you denied permission by mistake: Settings, Safari, Camera, set to Ask or Allow, then reload.
- Add to Home Screen helps keep the offline data, but also press "Ask the phone to keep my data" in Settings. iOS can still clear a site's data after a long time unused; note whether the app opened offline after a day.
- No vibration on iOS: look for the visual success state.
- Password fields: check that Japanese IME conversion works in the "Family passphrase (合言葉, optional)" field on Kindle. The a11y review flagged this as untested (`docs/audits/a11y-i18n-review.md`). Note the result.
- The screen should not dim during Pass or Catch (the camera code requests a wake lock). Note if it does.
- Language: switch Settings to 日本語 once and repeat Test 1; note any string that is cut off or reads oddly (the Japanese has not had a native-speaker review).

## What to note down

| Test | Phone A / B | Frame size | fps | Light | Result (ok, slow, fail) | Time | Panel numbers | Notes |
|---|---|---|---|---|---|---|---|---|
| 1 one static code | | default | n/a | | | | | |
| 2 bundle | | default | 4 | normal | | | | |
| 2 bundle | | default | 4 | dim | | | | |
| 3 family and board | | default | 4 | | | | | |
| sweep 320 | | 320 | 2 | | | | | |
| sweep 320 | | 320 | 4 | | | | | |
| sweep 320 | | 320 | 6 | | | | | |
| sweep 480 | | 480 | 2 | | | | | |
| sweep 480 | | 480 | 4 | | | | | |
| sweep 480 | | 480 | 6 | | | | | |
| sweep 627 | | 627 | 2 | | | | | |
| sweep 627 | | 627 | 4 | | | | | |
| sweep 627 | | 627 | 6 | | | | | |

## How to report back

1. Fill in the table and add: phone models, OS and browser versions, distance and lighting, and screen brightness.
2. List anything that surprised you or failed, even once.
3. Send the table and notes to the lead agent in the chat (or save them as `docs/PHONE_TEST_RESULTS.md`), together with the best frame size and speed. The lead will change the defaults and add a log entry in `docs/kiro-log.md`. Do not edit the log yourself during the test.
