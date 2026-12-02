---
id: roadclosed
code: 10
priority: 40
maxLifetimeHours: 48
allowSealed: false
bodyRequired: true
icon: M12 2 1 21h22L12 2Zm1 14h-2v-2h2v2Zm0-4h-2V8h2v4Z
en.label: Road closed
en.hint: Tell others a road is blocked and where.
ja.label: 通行止め
ja.hint: 通れない道と場所を知らせます。
---
# Kind spec: Road closed

Copy this file to `.kiro/specs/kinds/<id>.md`, fill in the front matter and save. The `add-kind-from-spec` hook runs `scripts/scaffold-kind.mjs`, which writes `src/kinds/<id>.ts` and regenerates `src/kinds/registry.ts`. The shared contract tests (property 15) then cover the new kind with no further edits.

Rules: `code` is unique and never reused (1 to 255); `priority` is higher for more urgent kinds (need 90, safe 50, notice 30); `icon` is SVG path data on a 24x24 grid.

## Why this kind exists
Describe who writes it, who reads it, and what a good message of this kind says.
