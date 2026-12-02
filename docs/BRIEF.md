# Onibi — project brief

Status: planning brief, written 2 December 2026 before any code and revised the same day after checking last year's results. It is the input to the Kiro specs, not a replacement for them. Where a spec and this brief disagree after the spec has been reviewed, the spec wins and this file gets a note.

## 1. The pitch

**When the network dies, the messages walk.**

After a major earthquake the cell network can be gone for days. People still move: volunteers, drivers, neighbours walking between shelters. Onibi turns every one of those people into a link in a network.

You write a message on your phone with no signal. You show a QR code; the next person scans it and now carries your message, along with everyone else's. Messages hop from phone to phone. The first carrier who reaches signal delivers everything to a public board, where your family can find your message and answer. The answer walks back the same way.

No install, no account, no Bluetooth pairing, no special hardware: a web page that was opened once, and a camera.

**Kiroween category: Resurrection.** The dead technology is FidoNet (1984), the store-and-forward network of bulletin-board systems, where mail hopped from node to node whenever one happened to call the next. Onibi is that network with phones for nodes, people for phone lines, and QR codes for modems.

| FidoNet, 1984 | Onibi, 2026 |
|---|---|
| BBS node with an address like `1:105/6` | A phone with a key pair and a FidoNet-style address derived from it |
| Nightly modem call between two nodes | Two people holding their phones face to screen |
| Netmail packet | A signed, compressed bundle of messages in QR codes |
| Routing by nodelist | Epidemic spread with priorities and expiry |
| Gateway to the Internet | Any carrier that gets signal uploads to the board |
| Trust the sysop | Ed25519 signatures; family messages sealed with a passphrase |

## 2. Why this problem is real

- In the Noto Peninsula earthquake of 1 January 2024, a maximum of 839 mobile base stations were reported down across the four carriers (799 of them in Ishikawa) as of 3 January, and emergency restoration was largely complete only on 15–17 January. Source: Ministry of Internal Affairs and Communications, 2024 White Paper on Information and Communications, https://www.soumu.go.jp/johotsusintokei/whitepaper/ja/r06/html/nd112120.html . **Re-read the source and confirm these figures before they appear in the video, the README or the Devpost text.**
- Japan's official tools for this moment (the 171 disaster message dial, web171, carrier message boards) all need a working network at the sender's end.
- Existing offline messengers need something a blackout does not provide: Briar needs Android and a native install; Meshtastic needs LoRa hardware; Bluetooth-mesh apps need a native install and a dense crowd. QR file-transfer tools move one file one way and stop there. A search on 2 December 2026 found no open-source project that combines a zero-install PWA, QR exchange, store-and-forward spreading and an internet gateway. Verify any comparison before making it publicly.

The honest limitation: the page must have been opened once while online (it then works offline). That makes Onibi a preparedness tool, which is why Drill mode exists: a town runs a drill, everyone opens the page, and it is on their phone when it matters.

## 3. What wins here

**What the judges said** (organisers' emails of 23 and 26 November 2026):
- "Something that solves a real problem and makes me think, 'I wouldn't have imagined building this before Kiro.'"
- "Bring me something wickedly creative that actually works. Show me how you used specs, steering and hooks to get there, not just the final result. Bonus points if Kiro surprised you along the way."
- "Great projects don't need to be overcomplicated, I love seeing simple, focused solutions that tackle a real problem. A clean interface and an intuitive user experience are what take a good idea to the next level."
- A judge who weighs technological implementation and presentation most: show "a breadth of knowledge across the Kiro surfaces and capabilities" and "a strong demo video that articulates the problem, and a functioning solution".
- "Scare me, then make it easy. I want an interface with a little mischief in it, like a ghost that guides me or an error message that makes me laugh."
- "Things that outlive the hackathon: open-source tools, resources for learners, apps that help a specific community."

**What actually won in 2025** (747 submissions; read from the public gallery on 2 December 2026):
- Best Resurrection went to a project that brought fax back so that seniors without smartphones could reach online services. Dead technology in the service of people who have been left behind is exactly the shape of Onibi.
- First place overall was a starter kit that shipped its Kiro hooks, steering and spec workflow as part of the product, so that anyone could extend it with Kiro.
- Winners included projects that need a fax machine, a feature phone or a webcam. Needing a second device does not sink an entry; the video carries it.
- Spooky utilities and developer tools mostly took the smaller bonus prizes.

**So:** tell one human story, keep the product small and complete, make the video with real phones, and leave Kiro's hooks and specs in the repository as something the next contributor can use.

## 4. Scope

Simple and focused. One loop, done completely.

### P0 — must ship (the entry does not exist without these)
1. **Core protocol library** (`src/core`): identity, message create/sign/verify, store with merge/expiry/eviction, bundle selection, wire codec, framing. Property-based tests for the properties in section 6.
2. **Kindle**: write a message. Kinds: *safe* (I'm safe), *need* (urgent need), *notice* (public information). Body up to 280 characters and a byte cap. Optional name and place.
3. **Pass and Catch**, in two tiers:
   - **One message, one static QR code.** A single message always fits in one ordinary QR code. This path must be rock solid; it is the guaranteed demo.
   - **Bundles** of several messages as a short animated loop, with a progress indicator and a clear success state listing what arrived.
   Both work with both phones in airplane mode.
4. **Lantern**: the list of flames this phone carries: kind, age, hops, signature status, expiry.
5. **Two Lanterns**: two virtual phones side by side in one browser tab, exchanging through the real codec and the real decoder (the sender's QR frames reach the receiver as pixels). This is the laptop-only path for judges and the hero of the landing page.
6. **Offline PWA**: installable, fully functional with the network disabled after first load. English and Japanese.
7. **Judge path**: a "Try it in 30 seconds" block on the landing page: Two Lanterns on a laptop, or laptop plus phone. A "Load drill data" button so nobody has to type.
8. **Deployed** on a public URL; public GitHub repo with licence, `/.kiro`, README with setup and judge instructions.

### P1 — strongly wanted (this completes the story)
9. **Gateway and Dengonban board**: when a phone is online it uploads what it carries; the server verifies signatures and stores. The board shows public notices by place.
10. **Family messages**: sealed with a family passphrase (合言葉). Lookup tag and encryption key are both derived from the passphrase on the device; the server stores only tag and ciphertext. Family enters the passphrase on the board page and the message decrypts locally.
11. **Replies travel back**: a reply posted on the board is pulled by any online phone and carried into the blackout.
12. **Drill mode**: messages flagged DRILL (signed into the message), visibly labelled, kept apart on the board with a short expiry.
13. **Add a message kind with Kiro**: message kinds sit behind one small contract (fields, priority, validation, strings in both languages, icon). The repository ships a spec template, steering for the contract, and a hook that scaffolds a new kind and registers it with the shared property tests. Add one kind this way ("road closed" or "missing person") and record it for the video.

### P2 — only if every P0 and P1 item is done
14. Ghost Town simulator: walkers, dead towers, flames spreading, using the real core over an in-memory transport.
15. Have-digest: the receiver first shows what it already holds, so the sender skips duplicates.
16. Rateless (fountain-coded) frames; acoustic broadcast; simple Japanese as a third locale.

### Cut order if behind
P2 is never started early. Then cut 13, 12, 11, 10, then 9. If 9 is cut, Two Lanterns shows a simulated gateway so the story still reads. P0 is not cut; it is simplified: bundles can shrink to a handful of frames, but the single-message path stays.

## 5. Protocol sketch

A starting point for the design phase, not a decision.

- **Identity.** Ed25519 key pair generated on first run, kept in IndexedDB. A display address in FidoNet style derived from the public key hash (flavour only, never used for trust).
- **Message.** Signed fields: version, kind, body, created-at, expires-at, optional author name, optional place, drill flag, author public key; and for family messages a recipient tag plus ciphertext in place of the body. ID = truncated SHA-256 of the canonical encoding of the signed fields. Signature = Ed25519 over the same bytes.
- **Per-copy envelope (unsigned, local):** hop count, received-at, how it arrived.
- **Store.** A grow-only set keyed by message ID. Merging two copies of one message keeps the lower hop count and the earlier received-at. Expired messages are pruned. Capacity is bounded: when full, keep the top K under a total order (kind priority, then recency, then ID as tie-break).
- **Bundle.** A selection of messages for one exchange, chosen by priority within a frame budget.
- **Wire.** Bundle → CBOR → deflate → fixed-size frames, each with bundle ID, index, total and a checksum → alphanumeric-safe text → one QR code per frame. One frame is shown as a static code; several are looped at a few frames per second. The receiver accepts frames in any order, ignores duplicates and foreign bundles, and completes when it has them all.
- **Gateway.** `POST` a bundle in the same wire format; the server verifies each message and stores it. `GET` by recipient tag, by place, or everything newer than a cursor (so online phones can pull replies).
- **Family messages.** Passphrase → PBKDF2 → two keys: one is the lookup tag input, one is the AES-GCM key. Knowing the passphrase is what authenticates a family message; device signatures only prove that the same device wrote two messages. Say this plainly in the UI and the README.
- **Abuse.** Verify before storing; per-author cap on live messages; size caps; local mute. Out of scope beyond that, and listed as a limitation.

## 6. Correctness properties (the property-based testing plan)

These go into the design documents as correctness properties and become fast-check tests. Log every counterexample that finds a real bug in `docs/kiro-log.md` with the shrunk input.

1. Store merge is commutative, associative and idempotent.
2. Merge never loses a valid, unexpired message while under capacity.
3. Eviction commutes with merge: `topK(topK(A) ∪ B) = topK(A ∪ B)`.
4. Pruning expired messages commutes with merge.
5. Codec round trip: `decode(encode(bundle)) = bundle` for all bundles, including empty bodies, maximum-length bodies and arbitrary Unicode.
6. Frame reassembly gives the original bundle for every permutation of the frames, with any duplication, and never completes from frames of two different bundles.
7. A corrupted frame is rejected by its checksum and never corrupts the assembled bundle.
8. Changing any single bit of a signed message makes verification fail.
9. Message ID is a pure function of the signed fields: equal fields give equal IDs; the envelope never affects the ID.
10. Bundle selection never exceeds the frame budget, never includes an expired message, and respects priority order.
11. Every valid single message, at maximum length in any script, fits in one frame.
12. Family message round trip: the right passphrase decrypts; any other passphrase fails and reveals nothing; the tag is deterministic.
13. Hop count never decreases along a path and the stored value is the minimum seen.
14. Real QR round trip: encode a frame to a QR matrix, render it to pixels, decode with the production decoder, get the same frame.
15. Every registered message kind satisfies the kind contract.

## 7. Architecture

See `.kiro/steering/structure.md` and `.kiro/steering/tech.md`. The point of the layering: the core is a pure library, so the phone app, Two Lanterns and the gateway all run the same verified code.

## 8. Experience and design

**Screens.** Landing (pitch, Two Lanterns, try-it block) · Lantern · Kindle · Pass · Catch · Dengonban board · About and how it works · Settings (language, drill mode, identity, wipe).

**The guide.** A chōchin-obake: a paper lantern ghost with one eye. It explains each step in one sentence, reacts to progress (its flame grows as frames arrive), and delivers errors kindly: "The flame flickered out. Hold the phones a little closer."

**Design language.** A lantern in the dark. Near-black background, bone-white text, a pale ghost-fire blue-green for flames and primary actions, ember orange reserved for urgent needs. Monospace accents for addresses and counters as a nod to the BBS era. Motion is slow flicker and drift, disabled under `prefers-reduced-motion`. Dark is functional here: OLED battery life and night-adapted eyes in a shelter.

**Accessibility.** WCAG AA contrast, targets at least 48 px, full keyboard and screen-reader operation, nothing conveyed by colour or motion alone, both locales complete.

**Tone.** Folklore charm, never horror, never jokes about disaster. In Drill mode the ghost can be playful; with real messages it is calm.

## 9. How Kiro is used (and what evidence to keep)

Every row needs log entries in `docs/kiro-log.md` as it happens. Log the surprises too, good and bad: a judge asked for exactly that.

| Kiro feature | Use in this project | Evidence to capture |
|---|---|---|
| Spec-driven development | One spec per area: core protocol, PWA, gateway and board. Requirements → design with correctness properties → tasks. | The spec files; where the spec changed the plan; one place where a requirement caught an ambiguity early |
| Vibe coding, for contrast | The landing page and flame animation are built conversationally, on purpose | An honest comparison: what was faster, what needed rework |
| Property-based testing | Section 6 | Shrunk counterexamples that found real bugs |
| Steering | Always-on product, tech, structure and rules files; add file-scoped steering for protocol invariants, design language and i18n as they stabilise | Before and after of a response that steering fixed |
| Agent hooks | Run the affected property tests when a core file is saved; keep the two locale files in step; update `docs/protocol.md` when the wire format changes; scaffold a new message kind from its spec; a pre-push quality gate | The hook files and one or two moments a hook caught something |
| MCP | A browser MCP to check the UI, the offline behaviour and the service worker for real; a documentation MCP for library APIs | What MCP made possible that was not otherwise |
| Custom agents | A read-only protocol auditor (invariants and crypto), an accessibility and i18n reviewer, a demo director that keeps the video script true to the product | Agent definitions and one finding from each |
| Kiro powers | List the available powers, adopt the ones that fit (testing, deployment, design), record why or why not | The list and the decision |
| Kiro Crew versus CLI | Crew runs the build as a team with parallel workers; do one comparable task in the Kiro CLI alone | A short, honest comparison |

Provenance: this brief and the first four steering files were drafted during pre-research with another assistant before the Kiro session started. Specs, hooks, agents, MCP configuration and all code are Kiro's. The write-up must say exactly this.

## 10. Milestones (Japan time)

| | Due | Done when |
|---|---|---|
| M0 Foundation | Thu 3 Dec 00:30 | Specs written and self-reviewed; scaffold builds; hooks, MCP and custom agents in place; QR spike measured; public repo; first deploy shows a page |
| M1 Core | Thu 3 Dec 05:00 | Core library complete; properties 1–14 green |
| M2 Exchange | Thu 3 Dec 10:00 | P0 items 2–7 on the deployed URL, offline, in both languages. **Checkpoint: a real two-phone test by Jason** |
| M3 Board | Thu 3 Dec 16:00 | P1 items 9–12 on the deployed URL |
| M4 Craft | Thu 3 Dec 22:00 | Guide, design, accessibility and performance pass; message-kind kit and one kind added through it |
| M5 Freeze | Fri 4 Dec 03:00 | README; `docs/protocol.md`; submission drafts in `docs/submission/`. **Feature freeze** |
| Human day | Fri 4 Dec | Device testing, video, bug fixes only. Submit by 20:00 |
| Hard deadline | Sat 5 Dec 07:00 | Nothing changes after this |

The gateway depends only on the wire format, so it can be built in parallel with the screens once the core interfaces are fixed.

## 11. Risks

| Risk | Mitigation |
|---|---|
| Phone-to-phone scanning of animated codes is unreliable in practice | The single-message static code is the guaranteed path and is built first. Spike both in M0 on the real decoder. Tune frame size and rate from measurements. Property 14 guards regressions |
| The WASM decoder fails offline | Self-host and precache; an end-to-end test runs Catch with the network disabled |
| iOS camera quirks | Follow the pitfalls in `tech.md`; test on a real iPhone at M2, not at the end |
| Scope | The cut order in section 4. The freeze is not negotiable |
| Storage provisioning needs a human | Everything behind `BoardStore`; build and test against the in-memory store; ask once, keep working |
| A no-login public board gets spammed during the judging window (to 29 January 2027) | By default the board shows only drill-flagged notices and passphrase-tagged ciphertext; signature, size and rate limits per key and per address; short expiry; text-only rendering; an environment switch that makes the board read-only |
| Browsers evict an unused page's offline cache, so the app may be gone when it is needed | Prompt to add to the Home Screen and request persistent storage; say plainly in the README that this is a preparedness tool that must be opened before the blackout |
| Tone misjudged for a disaster tool | Section 8 tone rule; Drill mode carries the playfulness |
| Over-claiming | Limitations section in the README: needs one online visit first; no identity verification; small messages only |

## 12. Demo video (under 2:45)

1. **0:00–0:12** Black screen, one line of text about the towers that went dark. A phone in airplane mode sends a message anyway.
2. **0:12–0:35** The idea in one breath: FidoNet, 1984, brought back. People are the network.
3. **0:35–1:35** One continuous story with real devices: Kindle a family message with a passphrase → Pass to a second phone → that phone gets signal → the board → the family opens it with the passphrase → replies → the reply comes back.
4. **1:35–2:30** Kiro on screen: a spec with its correctness properties; a property test catching a real bug; adding a new message kind from a short spec while the hook scaffolds it; the Crew board with parallel workers.
5. **2:30–2:45** The URL and the line: when the network dies, the messages walk.

No copyrighted music, no third-party logos. On-screen text over narration where possible. Cut every wait.

## 13. Definition of done

- A stranger with a laptop alone can pass a message between the Two Lanterns within a minute of opening the URL.
- Two real phones in airplane mode can exchange a message.
- Every property in section 6 that belongs to shipped scope is tested and green.
- The repo satisfies every line of `.kiro/steering/kiroween.md`.
- `docs/kiro-log.md` backs every claim in the Kiro write-up.
