---
inclusion: manual
---

# Add a message kind (use as `/add-a-message-kind`)

1. Copy `.kiro/specs/kinds/_template.md` to `.kiro/specs/kinds/<id>.md`. Fill in the front matter: `id`, a unique `code` (1 to 255, never reused), `priority`, `maxLifetimeHours`, `allowSealed`, `icon` (24x24 SVG path data), and the English and Japanese label and hint.
2. Save it. The `add-kind-from-spec` hook runs `scripts/scaffold-kind.mjs`, which writes `src/kinds/<id>.ts` and regenerates `src/kinds/registry.ts`.
3. The shared contract tests (property 15) run against every registered kind. Run `npm test`.
4. Add the kind to the Kindle screen only if it should be offered to writers; the registry drives the list.
5. Add a dated entry to `docs/kiro-log.md`.

If the scaffold script reports a problem with the spec, fix the spec, not the generated file.
