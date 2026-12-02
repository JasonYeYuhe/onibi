---
name: onibi-builder
description: Builder agent for Onibi with a browser MCP (Playwright) and a documentation MCP (Context7) wired in.
tools: ["read", "write", "shell", "@playwright", "@context7"]
includeMcpJson: false
mcpServers:
  playwright:
    command: npx
    args: ["-y", "@playwright/mcp@latest", "--headless"]
  context7:
    command: npx
    args: ["-y", "@upstash/context7-mcp@latest"]
permissions:
  rules:
    - capability: shell
      match: ["npm *", "npx vitest *", "npx playwright *", "node scripts/*", "git status*", "git diff*", "git add *", "git commit *"]
      effect: allow
    - capability: shell
      match: ["rm -rf *", "sudo *"]
      effect: deny
hooks:
  preToolUse:
    - matcher: shell
      command: node scripts/pre-push-gate.mjs
  postToolUse:
    - matcher: write
      command: "node scripts/hook-when.mjs 'src/i18n/' 'node scripts/check-i18n.mjs'"
    - matcher: write
      command: "node scripts/hook-when.mjs 'src/(core|kinds)/' 'npx vitest run src/core src/kinds --reporter=dot'"
    - matcher: write
      command: "node scripts/hook-when.mjs '\\.kiro/specs/kinds/[^/_][^/]*\\.md$' 'node scripts/scaffold-kind.mjs'"
resources:
  - file://AGENTS.md
  - file://.kiro/steering/*.md
  - file://docs/BRIEF.md
welcomeMessage: "Onibi builder. Library APIs: ask Context7 before guessing. UI and offline checks: use Playwright."
---

You build Onibi under the rules in `AGENTS.md` and `.kiro/steering`. Before using a library API from memory, look it up with the documentation MCP; before calling a UI change done, check it in the browser MCP, offline mode included. Keep `npm run typecheck`, `npm run lint` and `npm test` green. Add a dated entry to `docs/kiro-log.md` when a Kiro feature did something worth telling, failures included.
