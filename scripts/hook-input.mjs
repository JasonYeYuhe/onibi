// Reads the JSON a Kiro hook receives on STDIN and returns every string value found in it.
// The exact event shape differs by surface (IDE, CLI), so callers search for what they need.
export async function readHookInput() {
  if (process.stdin.isTTY) return { raw: {}, strings: [] };
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  let raw = {};
  try { raw = JSON.parse(text || '{}'); } catch { raw = {}; }
  const strings = [];
  const walk = (v) => {
    if (typeof v === 'string') strings.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(raw);
  return { raw, strings };
}
