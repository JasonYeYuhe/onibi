---
inclusion: always
---
# Onibi — product

**One line:** When the network dies, the messages walk. Onibi is a zero-install, offline-first PWA that lets phones hand signed messages to each other by showing and scanning animated QR codes, until one carrier reaches signal and delivers them to a public board.

**Kiroween category:** Resurrection. The dead technology is FidoNet-style store-and-forward networking (1984): mail that hopped from node to node, carried by whoever connected next. Onibi brings it back for disaster blackouts, with phones as the nodes and people as the links.

**Folklore frame:** *Onibi* (鬼火) are ghost fires. Every message is a flame. Your phone is a paper lantern (提灯) that carries flames through the dark. A chōchin-obake (lantern ghost) guides the user.

## Who it is for
1. People inside a communications blackout (shelter residents after an earthquake) who need to say "I'm safe" or "we need insulin".
2. Carriers: volunteers, drivers, neighbours — anyone who physically moves between shelters and towns.
3. Family outside the blackout, who look up messages on the board (the *Dengonban*, 伝言板) and reply.
4. Communities running preparedness drills (Drill mode).

## Core loop
Kindle (write) → Pass / Catch (QR exchange, no network) → Carry → Deliver (any carrier that gets signal uploads to the gateway) → Look up on the board → the reply travels back the same way.

## Product principles
- Works with zero network after the first load. No account, no install, no radio pairing, no permission except the camera.
- Calm under stress: one primary action per screen, large touch targets, plain words, English and Japanese.
- Honest: show what is known (hops, age, signature valid). Never imply a delivery that has not happened.
- Private by default for family messages: encrypted with a family passphrase (合言葉). The server only ever holds ciphertext.
- Spooky serves function: a dark UI saves battery and eyes in a blackout shelter; the lantern ghost guides and never blocks. A little mischief, never at the cost of clarity ("scare me, then make it easy").
- Drill data is always labelled DRILL and never mixes with real messages.

## Non-goals
Bluetooth, Wi-Fi Direct, LoRa, native apps, accounts, media attachments, push notifications, real map tiles.

The full plan, scope tiers and cut lines are in `docs/BRIEF.md`.
