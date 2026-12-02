---
inclusion: fileMatch
fileMatchPattern: "src/ui/**/*"
---

# Onibi design language

- A lantern in the dark. Background `#0b0f14`, text bone `#e8e4d8`, ghost-fire `#7fe0c8` for flames and primary actions, ember `#ff8a3d` only for urgent needs.
- Monospace accents (addresses, counters) as a nod to BBS screens. Fonts are self-hosted.
- One primary action per screen. Targets at least 48 px. Plain words, short sentences.
- Motion is slow flicker and drift. Always honour `prefers-reduced-motion`. Never carry meaning by colour or motion alone.
- The guide is a chōchin-obake, a paper-lantern ghost with one eye. One sentence per step. Errors are kind: "The flame flickered out. Hold the phones a little closer." It never blocks an action.
- Tone: folklore charm, never horror, never jokes about disaster. Drill mode may be playful; real messages are calm.
- Message text is always rendered as text, never as HTML.
- Every string goes through i18n; a key added to `en.json` is added to `ja.json` in the same change.
