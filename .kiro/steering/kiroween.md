---
inclusion: always
---
# Kiroween 2026 — rules this repo must satisfy

Source: https://kiroween.devpost.com/rules (read 2026-12-02). When in doubt, re-read the rules; they win over this summary.

## Deadline
Submissions close **Friday 4 December 2026, 2:00 pm Pacific = Saturday 5 December 2026, 07:00 JST**. No extensions. After the deadline the repo, the video and all linked material must not change.

Working plan: feature freeze at Friday 4 December 03:00 JST, submit by Friday 4 December 20:00 JST.

## Hard requirements
- A working application built with Kiro (IDE, CLI, Web and/or Kiro Crew). Insufficient use of Kiro disqualifies.
- New project: everything built after 30 October 2026. Standard libraries and frameworks are fine; any other pre-existing code must be disclosed.
- Public GitHub repository with an open-source licence file that GitHub detects and shows in the About section.
- `/.kiro` at the repository root, showing specs, hooks and steering. Never add `/.kiro` or anything under it to `.gitignore`.
- A URL to the functional application that judges can open and test free of charge until 29 January 2027.
- A demo video under three minutes, public on YouTube, showing the project working on its intended device, with no third-party trademarks or copyrighted music.
- A text description, and a write-up of how Kiro was used.
- All submission material in English.
- No API keys or secrets in the repository.

## Judging (five criteria, 20% each)
1. Potential impact: a real problem for a real audience; useful, intuitive, accessible.
2. Technological implementation: how thoroughly and skilfully Kiro was used, the variety of Kiro features, evidence of strategy and experimentation.
3. Design: a complete, coherent, polished product experience, not a proof of concept.
4. Innovation: novel concept, unusual technology combined in a new way.
5. Presentation: the video shows the project working end to end and says what problem it solves, for whom, and why it matters.

## Entry
Category: **Resurrection**. Bonus entries: Best Student Project, Bonus Blog, Social Blitz.

## Evidence duty
The write-up must cover Kiro IDE/CLI/Web/Crew, custom agents, agent hooks, spec-driven development (and how it compared with vibe coding), steering, MCP, property-based testing, and Kiro powers. Record evidence as it happens in `docs/kiro-log.md`: date and time, which Kiro feature, what it did, what went well or badly, and a pointer to the commit or file. Record failures and dead ends too. Nothing goes in the write-up that the log cannot back.

## Which agents may build this
Only Kiro-native agents and sessions (the Kiro Crew default agent, Kiro workers, and custom Kiro agents defined in this repo). Do not dispatch work to the `claude-code` or `Codex` crew members.
