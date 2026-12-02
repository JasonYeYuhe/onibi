---
# Copy this file to .kiro/specs/kinds/<id>.md and change EVERY value below. Lines starting with # are comments.
# scaffold-kind.mjs refuses an unchanged copy (id "yourkind").

# Lowercase letters and digits, starting with a letter. Becomes src/kinds/<id>.ts and the kind's id on the wire.
id: yourkind
# Wire code, 1 to 255, unique, never reused. Taken: safe 1, need 2, notice 3, reply 4. Check src/kinds/*.ts before choosing.
code: 99
# Higher is more urgent and is kept longer when a phone is full (need 90, safe 50, notice 30).
priority: 40
# How long a message of this kind lives before it expires.
maxLifetimeHours: 48
# true when a message of this kind may be sealed with a family passphrase.
allowSealed: false
# true when the body may not be empty.
bodyRequired: true
# SVG path data (d attribute) on a 24x24 grid. This placeholder is a plain circle.
icon: M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z
# English name shown on the Kindle screen, and one plain sentence telling the writer what it is for.
en.label: Short label here
en.hint: One plain sentence for the writer here.
# The same in Japanese.
ja.label: ここに短い名前
ja.hint: 書く人に向けたやさしい一文をここに。
---
# Kind spec: Your kind

Copy this file to `.kiro/specs/kinds/<id>.md`, fill in the front matter and save. The `add-kind-from-spec` hook runs `scripts/scaffold-kind.mjs`, which writes `src/kinds/<id>.ts` and regenerates `src/kinds/registry.ts`. The shared contract tests (property 15) then cover the new kind with no further edits.

Rules: `code` is unique and never reused (1 to 255); `priority` is higher for more urgent kinds (need 90, safe 50, notice 30); `icon` is SVG path data on a 24x24 grid.

## Why this kind exists
Describe who writes it, who reads it, and what a good message of this kind says.
