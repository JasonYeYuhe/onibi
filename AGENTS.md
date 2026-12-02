# Agents working in this repository

Read these before doing anything:

1. `.kiro/steering/kiroween.md` — the hackathon rules and the deadline. They are hard constraints.
2. `.kiro/steering/product.md`, `tech.md`, `structure.md` — what is being built and how.
3. `docs/BRIEF.md` — the full plan: scope tiers, cut order, correctness properties, milestones.
4. The spec for your area under `.kiro/specs/`.

Rules that apply to every agent:

- This is a Kiroween entry. It is built with Kiro-native agents only.
- Never add `/.kiro` to `.gitignore`. Never commit a secret.
- Keep `npm run typecheck`, `npm run lint` and `npm test` green on `main`.
- When you use a Kiro feature in a way worth telling (a property test that found a bug, a hook that caught something, a spec that changed the plan, something that did not work), add a dated entry to `docs/kiro-log.md`.
- Repository content is in English. User-facing strings exist in English and Japanese.
