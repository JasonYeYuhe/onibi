# Onibi 鬼火: Devpost description

Category: Resurrection. Links: app https://onibi-eta.vercel.app · repository https://github.com/JasonYeYuhe/onibi · video https://youtu.be/5bpZeBeQWF0 (2:16).

## Tagline

When the network dies, the messages walk.

## The problem, in two sentences

After a big earthquake the mobile network can be down for days, and Japan's official message tools (the 171 dial, web171, carrier message boards) all need a working network at the sender's end. People still move between shelters and towns, but nothing lets them carry each other's messages.

In the 2024 Noto Peninsula earthquake, up to 839 mobile base stations were reported down, 799 of them in Ishikawa Prefecture (as of 3 January 2024; Ministry of Internal Affairs and Communications, White Paper on Information and Communications 2024).

## Inspiration

FidoNet (1984) was a network of bulletin-board systems that passed mail from node to node whenever one happened to call the next. No central server, no always-on link. That is the shape a blackout needs. Onibi brings it back with phones as the nodes, people as the phone lines and QR codes as the modems. The name is 鬼火, "ghost fire": every message is a flame, your phone is a paper lantern, and a one-eyed lantern ghost guides you.

## What it does

You write a short message on your phone with no signal. You show an animated QR code; another phone scans it and now carries your message, with everyone else's. The first carrier who reaches signal uploads everything to a public board, the Dengonban (伝言板). Family look up the message there and reply, and the reply walks back the same way.

- Messages are signed on the phone (Ed25519), so a carrier cannot alter one.
- Family messages are sealed with a passphrase (合言葉) on the device. The server only ever holds ciphertext.
- The app shows what it knows: hops, age, signature status. It never says "delivered" until the gateway says so.
- Drill mode labels practice messages DRILL and keeps them apart from real ones, so a town can rehearse.
- English and Japanese. Dark interface for battery and night-adapted eyes.

## How it works

- **A web page, opened once.** An installable offline PWA. After the first visit it needs no network, no account and no pairing; the only permission is the camera.
- **A small, pure protocol library.** A message is a signed CBOR array; messages are gathered in a bounded store, cut into frames of at most 640 bytes with a checksum, and drawn as QR codes. One message is one static code; several loop as an animation and can be scanned from any frame. Wire format: `docs/protocol.md`.
- **A verifying gateway.** Any online phone uploads what it carries. The server runs the same core code, checks every signature and limit, and stores only what is valid.

## Who it helps

- People inside a blackout who need to say "I'm safe" or "we need insulin".
- Carriers: volunteers, drivers and neighbours who physically move between places.
- Family outside the blackout, who find messages on the board and reply.
- Communities that run preparedness drills.

## What is unique

A search on 2 December 2026 found no open-source project that combines a zero-install PWA, QR exchange, store-and-forward spreading and an internet gateway (see docs/BRIEF.md section 2; this is a statement about that search, not a claim of absolute novelty). Other offline messengers need a native install (Briar), extra hardware (Meshtastic) or a dense crowd (Bluetooth mesh).

## How we built it

The project was built with Kiro (Kiro Crew and Kiro CLI) after 30 October 2026: three specs with correctness properties (45 of 45 tasks ticked after a drift check that found 11 unticked and 9 unlisted), always-on and file-scoped steering, hooks, four custom agents, Playwright and Context7 MCP servers, and parallel Crew workers. Two read-only custom agents audited the code (the protocol audit found two high-severity bugs that no test had covered), and a third, `demo-director`, checked the video script against the code and found two false shots, then made a false claim of its own that we caught. Details: `docs/submission/kiro-writeup.md` and `docs/kiro-log.md`.

The idea, `docs/BRIEF.md` and the first four steering files were drafted before the Kiro session with another assistant. Specs, hooks, agents, MCP configuration and all code are Kiro's.

## Challenges

- Phones reading phones: perfect-pixel tests do not predict a real camera. The QR path was measured on the production decoder (a 640-byte frame is QR version 19, 93 modules; modules below 3 px fail under blur); real-phone tuning is a human test. No test with two physical phones was run before the deadline. An emulated run was done instead on 5 December 2026, 02:05-02:18 JST, on the live site with Playwright Chromium: two browser profiles at 390x844 with the network off; Phone B's camera was fed a 1280x720 recording of Phone A's screen with a tilt of about 3 degrees, hand shake, blur and noise. The app's scanner read A's static code 1.8 s after the camera started; B delivered it; a third browser looked it up with the passphrase and replied; B pulled the reply and passed 25 messages in a loop of 10 frames, and A, still offline, caught all of them in 3.3 s and opened the reply. This is emulation, not two real cameras.
- Offline means the WASM decoder must be self-hosted and precached. An end-to-end test runs with the network off.
- Honest security: signatures prove same-device authorship, not identity, and family messages rest on a passphrase alone. The README says so.
- The two hook formats: the repo's `.kiro/hooks` files did not fire under Kiro CLI, so CLI-format hooks were added to the agent definition.

## Accomplishments

- A complete loop in one app: kindle, pass, catch, carry, deliver, look up, reply.
- A pure core with 15 numbered correctness properties tested with fast-check; `npm test` on 2026-12-05 (PR #19): 284 passed, 7 skipped (Blob tests that need a token), plus 24 Playwright tests, all passing.
- Two Lanterns: two virtual phones in one tab that pass messages through real QR pixels and the production decoder, so a judge needs only a laptop.
- Two Lanterns can also upload its DRILL flames to the real gateway and open the real board, and a public demo passphrase (`onibi-demo`) opens a sealed drill flame there, so a judge can try the whole loop (write, pass, deliver, look up, reply on the board; the reply's walk back to a phone needs real phones) without a second phone.
- Honest by design: an independent review found a sync line that called pulled sealed messages "replies"; the wording now says "picked up N sealed flames to carry".
- Built for a blackout: an install prompt asks people to add the app to the home screen before it is needed, and a new version waits behind an "Update now" banner so an update never interrupts a QR transfer.
- Frame size (320, 480 or 627 bytes) and speed (2 to 8 frames per second) are settings, with a details panel on Pass and on Catch, so the code can be tuned on a real phone.
- A message-kind kit: add a kind by writing one spec file; a hook scaffolds and registers it (`roadclosed` was added this way).

## What we learned

- Property tests found their strongest bug in the test's own comparator (P10) and in a platform difference (`cbor-x` byte strings differ between browser and Node); an agent audit found what the tests never asked about. See the write-up.
- A written brief per worker and one owner per file made parallel agents safe.
- A guard hook that the model never sees is weak; a generation hook is strong.
- Automated tests did not see everything: a stranger review of screenshots found five P1 problems (a dishonest sync line among them) that the 276 tests of that day missed.
- An agent's statements about the repo need checking like anyone's: `demo-director` gave a wrong commit hash as fact.

## What's next

- Real two-phone tuning of frame size and speed (Settings already exposes both; the default is 480 bytes at 4 frames per second).
- A per-family salt or memory-hard key derivation and AES-GCM associated data (wire v2, described in docs/protocol.md).
- A "have" digest so a sender skips messages the receiver already holds (a P2 item in docs/BRIEF.md, not built).

## Built with

Kiro (Crew and CLI), TypeScript, React, Vite, Tailwind CSS, vite-plugin-pwa, `@noble/curves`, `@noble/hashes`, cbor-x, fflate, uqr, zxing-wasm, Vercel (hosting, serverless functions, Blob), Vitest, fast-check, Playwright.
