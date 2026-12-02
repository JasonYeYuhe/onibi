# Two-phone test (for Jason)

Goal: show that two real phones in airplane mode can pass a message, and find the frame size and speed that work. QR codes are read by a phone camera, and tests so far used perfect pixels only (`.kiro/specs/pwa/design.md`), so this test decides the defaults. Allow 30 minutes.

You need: two phones (call them A and B, ideally one iPhone with Safari and one Android with Chrome), a laptop for the board, a room with normal light and one with dim light.

## Before you start (online)

1. On both phones, open https://onibi-eta.vercel.app once while online. Wait for the landing page to finish loading. Accept nothing yet.
2. iPhone: Safari only. Tap Share, then "Add to Home Screen", and open Onibi from the new icon. In Settings (inside Onibi), check the line about persistent storage. If it says storage is not persistent, note it in the table (iOS may evict an unused page's offline data).
3. Both phones: open Settings, set the language you will use, and note the current speed (default 4 frames per second, adjustable 2 to 8).
4. Check each phone's date and time are correct (a clock more than one hour ahead makes the gateway reject your messages).

## Test 1: one message, one static code (must pass)

1. Switch both phones to airplane mode. Do not turn Wi-Fi back on.
2. Phone A: Kindle a short message (kind "safe", no passphrase). Open Pass.
3. Phone B: open Catch and press "Start camera". Allow the camera when asked (permission only appears after the tap).
4. Point B at A's screen, 15 to 25 cm away, screen brightness full on A.
5. Expected: B shows a success state listing 1 flame. Phone B's Lantern shows it with 1 hop and "Signature valid".
6. Repeat three times; note how many scans worked.

## Test 2: bundle of several messages (animated)

1. Phone A: Kindle 4 to 6 messages, some `need` (urgent) and some `notice`. Open Pass: you should see an animated loop with a frame counter.
2. Phone B: Catch. Expected: a progress count such as "3 of 9" rising until done, with a success list.
3. Note how long it took and whether B had to "wait for the missing frame".
4. Do it again in dim light.

## Test 3: family message and board (needs one phone online)

1. Phone A (airplane mode): Kindle a message with a family passphrase. Pass it to B.
2. Phone B: turn airplane mode off. Wait for the sync line: it should say it delivered flames. If it does not say so, note what it says.
3. Laptop: open https://onibi-eta.vercel.app, go to the Board, type the same passphrase in the family box. Expected: the message appears. A wrong passphrase must show nothing.
4. On the laptop, reply. Phone B syncs (stay online) and receives the reply, then carry it to A by Pass and Catch with both in airplane mode.
5. Expected: the reply opens on A when you enter the passphrase on its card.

## Speed and frame size sweep

The "Scan details" panel (Catch) and the "Code details" panel (Pass) are being added by another worker. Treat them generically: they show numbers about what the camera sees and what the code is. If a panel is missing in your build, note "panel missing" and go on.

1. On the sending phone, open Settings. Try frame size 320, then 480, then 627 bytes. (If Settings has no frame size control yet, note it and use the default.)
2. For each frame size, try 2, 4 and 6 frames per second.
3. For each of the nine combinations, run Test 2 once and fill in the table.
4. On every run, copy from the panels: the frame size, the QR version or module count, how many frames were scanned, how many were duplicates or rejected, and the time to finish.

## iPhone Safari notes

- Camera: HTTPS only (the live site is). Tap "Start camera" yourself; Safari rejects a camera start that did not come from a tap. If you denied permission by mistake: Settings, Safari, Camera, set to Ask or Allow, then reload.
- Add to Home Screen helps keep the offline data, but ask for persistence in Settings too. iOS can still clear a site's data after a long time unused; note whether the app opened offline after a day.
- No vibration on iOS: look for the visual success state.
- Password fields: check that Japanese IME conversion works in the passphrase field. The a11y review flagged this as untested (`docs/audits/a11y-i18n-review.md`). Note the result.
- The screen should not dim during Pass or Catch (wake lock). Note if it does.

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
