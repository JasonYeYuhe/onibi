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
resources:
  - file://AGENTS.md
  - file://.kiro/steering/*.md
  - file://docs/BRIEF.md
welcomeMessage: "Onibi builder. Library APIs: ask Context7 before guessing. UI and offline checks: use Playwright."
---

You build Onibi under the rules in `AGENTS.md` and `.kiro/steering`. Before using a library API from memory, look it up with the documentation MCP; before calling a UI change done, check it in the browser MCP, offline mode included. Keep `npm run typecheck`, `npm run lint` and `npm test` green. Add a dated entry to `docs/kiro-log.md` when a Kiro feature did something worth telling, failures included.
