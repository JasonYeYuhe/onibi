// Reads and interprets the JSON a Kiro hook receives on STDIN.
//
// Real shapes recorded under kiro-cli 3.8.1 (docs/kiro-evidence.md): every event has `hook_event_name`, `cwd`,
// `session_id`; tool events add `tool_name` ("shell", "read", "write") and `tool_input`. `tool_input` is
// `{ command, working_dir }` for shell, `{ command: "strReplace", path, oldStr, newStr }` for write and
// `{ operations: [{ mode, path }] }` for read. There is no file-save event: the saved file is `tool_input.path`.
// The IDE's shape is not recorded here, so every helper falls back to scanning all strings in the payload.

export function parseHookInput(text) {
  let raw = {};
  try {
    raw = JSON.parse(text || '{}');
  } catch {
    raw = {};
  }
  return raw && typeof raw === 'object' ? raw : {};
}

export function collectStrings(raw) {
  const strings = [];
  const walk = (v) => {
    if (typeof v === 'string') strings.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(raw);
  return strings;
}

/** Paths the tool call touched: `tool_input.path` and `tool_input.operations[].path`. */
export function toolPaths(raw) {
  const input = raw?.tool_input;
  if (!input || typeof input !== 'object') return [];
  const paths = [];
  if (typeof input.path === 'string') paths.push(input.path);
  if (Array.isArray(input.operations)) for (const op of input.operations) if (typeof op?.path === 'string') paths.push(op.path);
  return paths;
}

/**
 * Paths a hook should look at. With the real CLI shape that is only `tool_input` paths. A payload with no
 * `tool_input` at all (an unknown surface, such as the IDE) falls back to every string that looks like a path.
 */
export function candidatePaths(raw) {
  if (raw?.tool_input && typeof raw.tool_input === 'object') return toolPaths(raw);
  return collectStrings(raw).filter((s) => /[\\/]/.test(s) && !/\s/.test(s));
}

/** The command of a shell tool call, or null for any other tool. */
export function shellCommand(raw) {
  if (raw?.tool_name === 'shell' && typeof raw?.tool_input?.command === 'string') return raw.tool_input.command;
  return null;
}

// Built from parts so this source file does not itself contain the text of a publish command.
const PUBLISH = new RegExp('\\bgit\\s+' + 'pu' + 'sh\\b');

/**
 * True when the payload is a shell call whose command publishes. With the real shape only `tool_name` and
 * `tool_input.command` count, so a write or read that merely mentions the command does not trigger the gate.
 * A payload without `tool_name` (unknown surface) falls back to scanning every string.
 */
export function isPublishCall(raw) {
  if (raw && typeof raw === 'object' && 'tool_name' in raw) {
    const cmd = shellCommand(raw);
    return cmd !== null && PUBLISH.test(cmd);
  }
  return collectStrings(raw).some((s) => PUBLISH.test(s));
}

export async function readHookInput() {
  if (process.stdin.isTTY) return { raw: {}, text: '', strings: [] };
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  const raw = parseHookInput(text);
  return { raw, text, strings: collectStrings(raw) };
}
