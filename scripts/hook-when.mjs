// Agent-config hooks in kiro-cli match on the tool name only (`"matcher": "write"`), not on the file. This runs a
// command only when the tool call touched a path matching a regular expression, and passes the hook's STDIN on.
// Usage in a hook command:  node scripts/hook-when.mjs '<path regex>' '<command>'
import { spawnSync } from 'node:child_process';
import { candidatePaths, readHookInput } from './hook-input.mjs';

const [pattern, command] = process.argv.slice(2);
if (!pattern || !command) {
  console.error('usage: node scripts/hook-when.mjs <path regex> <command>');
  process.exit(1);
}
const { raw, text } = await readHookInput();
const re = new RegExp(pattern);
if (!candidatePaths(raw).some((p) => re.test(p))) process.exit(0);

const r = spawnSync(command, { shell: true, input: text, stdio: ['pipe', 'inherit', 'inherit'] });
process.exit(r.status ?? 1);
