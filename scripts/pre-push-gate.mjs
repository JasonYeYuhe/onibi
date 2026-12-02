// PreToolUse hook: before a shell tool pushes to a remote, run the quality gate.
// Exit 2 blocks the tool call and sends stderr back to the agent.
import { execSync } from 'node:child_process';
import { isPublishCall, readHookInput } from './hook-input.mjs';

// Only a shell call (`tool_name` "shell", command in `tool_input.command`) can trigger the gate.
const { raw } = await readHookInput();
if (!isPublishCall(raw)) process.exit(0);

for (const cmd of ['npm run typecheck', 'npm run lint', 'npm test']) {
  try {
    execSync(cmd, { stdio: 'pipe' });
  } catch (e) {
    console.error(`Quality gate failed on "${cmd}". Fix it before pushing.\n${String(e.stdout || '').slice(-2000)}${String(e.stderr || '').slice(-1000)}`);
    process.exit(2);
  }
}
console.log('Quality gate passed: typecheck, lint, tests.');
