# When the network dies, the messages walk: building Onibi with Kiro

*This post was written for the Kiroween 2026 hackathon (category: Resurrection).*

Voice note: this draft is in a neutral builder voice. The post must be published on a third-party platform before the deadline (Saturday 5 December 2026, 07:00 JST) to count for the blog bonus. Every Kiro claim below is backed by `docs/kiro-log.md`.

## The problem

After a major earthquake the mobile network can be down for days. People still move: volunteers, drivers, neighbours walking between shelters. Japan's official tools for this moment (the 171 message dial, web171, carrier message boards) need a working network at the sender's end. In the 2024 Noto Peninsula earthquake, up to 839 mobile base stations were reported down, 799 of them in Ishikawa Prefecture (as of 3 January 2024; Ministry of Internal Affairs and Communications, White Paper on Information and Communications 2024).

## The dead technology

FidoNet (1984) was a network of bulletin-board systems. A node stored mail and passed it to the next node whenever the two happened to connect. Nobody ran a central server. Onibi (鬼火, "ghost fire") brings that shape back: a phone is a node, a person walking is the link, and an animated QR code is the modem.

A message is a flame. You write it on your phone with no signal, and your phone signs it. You show a QR code and another phone scans it. That phone now carries your flame along with others. The first carrier who reaches signal uploads everything to a public board, where family can look it up and reply. The reply walks back the same way.

## What got built

A web page you open once. After that it works with no network: no account, no install, no pairing. The only permission is the camera. It is written in TypeScript with a pure core library (no DOM, network, clock or randomness) that the phone app, the Two Lanterns demo and the gateway all share. The wire format is documented in `docs/protocol.md`, down to a worked example in bytes.

Family messages are sealed with a passphrase (合言葉) on the device; the server only ever sees a tag and ciphertext. The limits are written down in the README: signatures prove the same device wrote a message, not who someone is, and a short passphrase can be guessed offline.

Two Lanterns puts two virtual phones in one browser tab. The frames are drawn as real QR pixels and read back by the production decoder, so anyone with a laptop can watch a message cross over in a minute.

## How Kiro was used

- **Specs.** Three specs (core protocol, PWA, gateway and board) with requirements, design and correctness properties. One requirement, a 360-byte body cap, forced the frame size early: 640 bytes.
- **Steering.** Always-on product, tech and structure files, and file-scoped files for protocol invariants and the design language.
- **Custom agents.** A read-only protocol auditor found two high-severity bugs no test had covered: a far-future timestamp could push a message to the top of every phone and the board for decades, and the gateway's rate limits counted bundles, not messages. A third agent, `demo-director`, checked the video script against the code and found two shots that were false (a frame counter that cannot appear for a one-message story, and a message kind "appearing" that was already committed). It then stated a wrong commit hash as fact; the lead had to check it with git. An agent's claims about the repo need checking like anyone's.
- **Spec drift.** Specs split the parallel work well, but they drifted: a check found 11 unticked tasks for work that existed and 9 finished tasks no spec listed. Keeping them true took a deliberate pass.
- **A stranger's eyes.** An independent review of screenshots found five P1 problems that the 276 automated tests of that day had missed. The worst was wording: the sync line said "Received 2 replies" when the phone had only picked up sealed messages to carry. That broke the rule that the app never implies a delivery that has not happened.
- **Update banner.** The service worker first updated silently; in use, an open page kept the old version until a second reload, and an automatic reload could cut a QR transfer in half. Now a banner asks.
- **Property-based testing.** Fifteen properties with fast-check (284 tests pass in the whole suite on 2026-12-05). The most instructive counterexample was in the test, not the code: the comparator in the bundle-selection property had its sign inverted twice.
- **Hooks.** The standalone hook files did not fire under Kiro CLI; hooks had to be moved into the agent definition. Generation hooks worked well there (saving a kind spec generated a new kind); guard hooks are silent to the model.
- **MCP.** Playwright and Context7 servers start under the CLI agent.
- **Crew and CLI.** Parallel Crew workers built the areas at once from written briefs; the CLI finished one small steering-driven task, adding a message kind, in 36 seconds.
- **Powers.** Looked at, none adopted, with reasons.

It did not all work. The IDE and Kiro Web were not used. The sandbox refused a project MCP file. A host guard blocked commands whose text merely contained a publish command.

## The two-phone test

No test with two physical phones was run before the deadline. An emulated run was done instead on 5 December 2026, 02:05-02:18 JST, on the live site with Playwright Chromium: two browser profiles at 390x844 with the network off; Phone B's camera was fed a 1280x720 recording of Phone A's screen with a tilt of about 3 degrees, hand shake, blur and noise. The app's scanner read A's static code 1.8 s after the camera started; B delivered it; a third browser looked it up with the passphrase and replied; B pulled the reply and passed 25 messages in a loop of 10 frames, and A, still offline, caught all of them in 3.3 s and opened the reply. This is emulation, not two real cameras. The checklist for the real test is in `docs/PHONE_TEST.md`; its result is still open.

## Try it

https://onibi-eta.vercel.app · code and write-up: https://github.com/JasonYeYuhe/onibi · video https://youtu.be/5bpZeBeQWF0.
