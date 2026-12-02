# Kiro evidence log (kiro-cli 3.8.1 audit run)

Written 2026-12-02 by a Kiro worker. Every entry below was observed in this session; nothing is inferred. Scratch worktrees were created under the Crew scratch dir and removed afterwards.

## 2026-12-02 23:40 · Kiro CLI custom agents · FAILED first, then fixed
- `kiro-cli chat --agent protocol-auditor --no-interactive ...` exited 4: `Error: failed to set agent 'protocol-auditor': Internal error (code -32603): Mode 'protocol-auditor' not found`.
- Cause: `kiro-cli agent list` showed no repo agents. The repo's agents were Markdown with front matter (`.kiro/agents/*.md`, the IDE format). The CLI only loads `*.json` agent configs.
- Fix: added `.kiro/agents/{protocol-auditor,a11y-i18n-reviewer,onibi-builder}.json` with the same prompt, tools, resources and MCP servers. The `.md` files stay for the IDE. `kiro-cli agent validate -p <file>` printed nothing (valid) and `agent list` then showed all three as Workspace agents.
- Tool names in CLI JSON are `read`, `write`, `shell`, `@server`. Without `allowedTools` a non-interactive run denies the tool ("tool permission approval is not supported in non-interactive mode"). `--trust-tools=read,fs_read` worked for read-only agents.
- Runs (exit 0): protocol-auditor 3m17s, `docs/audits/protocol-audit.md`; a11y-i18n-reviewer 3m33s, `docs/audits/a11y-i18n-review.md`. Both used only the read tool, changed no files, and both said the read tool gave no line numbers, so locations are symbol-level.
- Worked: the read-only agents produced real, specific findings (protocol audit: two high findings, far-future `createdAt` never rejected and gateway write limits bypassable). Did not work: line numbers.

## 2026-12-02 23:48 · Hooks · repo hook files do NOT fire in kiro-cli
- Setup: scratch worktree, a probe agent `hooktest.json` with `hooks` for agentSpawn, userPromptSubmit, preToolUse, postToolUse, stop (each running a script that appends STDIN to a log), plus a repo-format `.kiro/hooks/zz-probe.json` (PostFileSave, matcher `src/i18n/.*\.json$`) that logs the same way. Kiro was asked to delete the first key of `src/i18n/ns/about.ja.json`.
- Result: agent-config hooks fired: userPromptSubmit, preToolUse, postToolUse (for read and write), stop. agentSpawn did not appear in the log. The `.kiro/hooks/*.json` probe never fired. So none of the repo's six hooks (i18n-parity, core-tests-on-save, no-secrets, protocol-doc-sync, quality-gate-before-push, add-kind-from-spec) run under kiro-cli. They are IDE hooks only. The `roadclosed` run confirmed it: the agent said the add-kind-from-spec hook did not fire and ran the script by hand.
- CLI hooks live in the agent JSON: `"hooks": {"postToolUse": [{"matcher": "write", "command": "..."}]}`. A postToolUse hook running `node scripts/check-i18n.mjs` did run (exit 1, output "Missing in ns/about.ja.json: about.steps.title"), but the agent reported it saw no hook feedback, even when the hook ended with exit 2. So for the CLI, i18n parity can be detected but the model is not told.
- Real STDIN shape (all events): `hook_event_name`, `cwd`, `session_id`, plus:
  - userPromptSubmit: `prompt`
  - preToolUse: `tool_name` (`shell`, `read`, `write`), `tool_tags` (e.g. `["shell","@builtin"]`), `tool_input`
  - postToolUse: same plus `tool_response` (`{"items":[{"Text":"..."}]}`)
  - stop: `assistant_response`
  - `tool_input` for shell: `{"command": "...", "working_dir": "..."}`; for write: `{"command": "strReplace", "path": "<absolute>", "oldStr": "...", "newStr": "..."}`; for read: `{"operations": [{"mode":"Line","path":"<absolute>"}]}`.
  - There is no PostFileSave event and no top-level file path: the saved file is `tool_input.path` (write) or `tool_input.operations[].path` (read).
- `scripts/hook-input.mjs` collects every string in the JSON, so it finds a shell command in `tool_input.command` and `scripts/pre-push-gate.mjs` still works: a non-push shell JSON exits 0. I did not write or run a push to test the block path. Caveat for the lead: because it scans all strings, a `write` whose `newStr` contains the text of a push command would also trigger the gate; checking `tool_name === "shell"` and `tool_input.command` is more exact.

## 2026-12-02 23:55 · Powers · none installed
- `kiro-cli powers --help` has only `install <name-or-path>` and `uninstall`. There is no list command. The catalog is on https://kiro.dev/powers/ (read the same day; about 40 entries).
- Decisions for Onibi: all not adopted. Relevant-sounding ones and why: BrowserStack and Kane CLI (browser testing; need accounts or paid services, and Playwright MCP already covers it), AppDeploy (publishes apps; Vercel is the chosen host, and publishing is the lead's job), Mintlify (docs site; out of scope), Local AWS Emulator (no AWS in this project), Qodo (needs its CLI and org rules). AWS, Atlassian, observability, data and cloud-cost powers do not apply. Nothing installed, nothing changed.

## 2026-12-02 23:58 · MCP · works, with one config fix
- `kiro-cli chat --agent onibi-builder --no-interactive` started both servers. It listed 25 `playwright` tools (browser_navigate, browser_snapshot, browser_take_screenshot, ...) and 2 `context7` tools (`resolve-library-id`, `query-docs`), plus read, shell, write. `kiro-cli mcp list` does not show agent-scoped servers; `mcp status` needs `--name` and was not needed.
- Calling a context7 tool failed in non-interactive mode ("tool permission approval is not supported") with `--trust-tools=@context7` and `@context7/resolve-library-id`. Putting `"@context7"` in the agent JSON `allowedTools` made `resolve-library-id` complete. Fixed in `.kiro/agents/onibi-builder.json`. A Playwright call was not exercised. The first result returned only the header "Available Libraries:" in the tail I captured.

## 2026-12-02 23:51 · Kiro CLI vs Crew, task `roadclosed` message kind
- Command: `kiro-cli chat --agent onibi-builder --no-interactive --trust-workspace "Add a message kind roadclosed ... following .kiro/steering/add-a-message-kind.md"` in a scratch worktree (node_modules symlinked), not merged, worktree removed.
- Run 1 (write not allowed): 36 s, planned correctly, wrote nothing. Run 2 (allowedTools read, write, shell): 36 s wall, 15 s CPU. No credit figure is printed in non-interactive output.
- Result: `.kiro/specs/kinds/roadclosed.md`, `src/kinds/roadclosed.ts`, regenerated `src/kinds/registry.ts` (need, notice, reply, roadclosed, safe), a `docs/kiro-log.md` entry. The agent reported typecheck and lint clean and `npm test` 183 passed, 7 skipped; I did not rerun them myself. The add-kind-from-spec hook did not fire (see Hooks); the agent ran `scripts/scaffold-kind.mjs` by hand. It skipped step 4 (Kindle screen).
- Finding for the lead: `.kiro/specs/kinds/_template.md` already holds the roadclosed values (code 10, "Road closed", 通行止め) instead of placeholders. A kind copied from it needs no editing, which hides mistakes, and `roadclosed` would collide with code 10 if added by hand elsewhere.
- Comparison. Crew: parallel workers, each owns files and gets a written brief, so many areas move at once, but every task pays for brief writing, path ownership and a lead who merges. CLI: one agent, steering and the repo's own procedure are read directly, a 36 s turn finished the whole kind, and the agent noticed the template quirk and the missing hook by itself. CLI weaknesses seen: repo `.md` agents and `.kiro/hooks` do not load, non-interactive runs need explicit `allowedTools`, no line numbers from the read tool, no credit report. Use CLI for small, procedural, steering-driven tasks; use Crew for wide parallel work.
