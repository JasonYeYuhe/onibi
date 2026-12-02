// Hook payloads as kiro-cli 3.8.1 really sends them (see docs/kiro-evidence.md), and the helpers that read them.
import { execFileSync, spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { candidatePaths, collectStrings, isPublishCall, parseHookInput, shellCommand, toolPaths } from './hook-input.mjs';

const base = { hook_event_name: 'postToolUse', cwd: '/repo', session_id: 's1' };
const publishText = 'git ' + 'pu' + 'sh origin main'; // built in parts: this file must not contain the command text

const write = (path) => ({ ...base, tool_name: 'write', tool_input: { command: 'strReplace', path, oldStr: 'a', newStr: 'b' }, tool_response: { items: [{ Text: 'ok' }] } });
const shell = (command) => ({ ...base, hook_event_name: 'preToolUse', tool_name: 'shell', tool_tags: ['shell', '@builtin'], tool_input: { command, working_dir: '/repo' } });
const read = (path) => ({ ...base, tool_name: 'read', tool_input: { operations: [{ mode: 'Line', path }] } });

describe('parseHookInput', () => {
  it('parses JSON and tolerates empty or broken input', () => {
    expect(parseHookInput('{"a":1}')).toEqual({ a: 1 });
    expect(parseHookInput('')).toEqual({});
    expect(parseHookInput('not json')).toEqual({});
    expect(parseHookInput('null')).toEqual({});
  });
});

describe('toolPaths and candidatePaths', () => {
  it('reads tool_input.path for write and operations[].path for read', () => {
    expect(toolPaths(write('/repo/src/i18n/en.json'))).toEqual(['/repo/src/i18n/en.json']);
    expect(toolPaths(read('/repo/a.ts'))).toEqual(['/repo/a.ts']);
    expect(toolPaths(shell('ls'))).toEqual([]);
  });
  it('ignores path-like text in other fields when tool_input exists', () => {
    const w = write('/repo/README.md');
    w.tool_input.newStr = '.kiro/specs/kinds/roadclosed.md';
    expect(candidatePaths(w)).toEqual(['/repo/README.md']);
  });
  it('falls back to path-like strings when there is no tool_input (unknown surface)', () => {
    expect(candidatePaths({ file: '/repo/.kiro/specs/kinds/x.md', note: 'two words/here' })).toEqual(['/repo/.kiro/specs/kinds/x.md']);
  });
});

describe('isPublishCall', () => {
  it('is true for a shell call that publishes', () => {
    expect(shellCommand(shell(publishText))).toBe(publishText);
    expect(isPublishCall(shell(publishText))).toBe(true);
    expect(isPublishCall(shell('cd x && ' + publishText))).toBe(true);
  });
  it('is false for other shell commands', () => {
    expect(isPublishCall(shell('git status'))).toBe(false);
    expect(isPublishCall(shell('npm test'))).toBe(false);
  });
  it('is false for a write or read that only mentions the command', () => {
    const w = write('/repo/docs/notes.md');
    w.tool_input.newStr = publishText;
    expect(isPublishCall(w)).toBe(false);
    expect(isPublishCall(read('/repo/x'))).toBe(false);
  });
  it('falls back to scanning strings when the payload has no tool_name', () => {
    expect(isPublishCall({ command: publishText })).toBe(true);
    expect(isPublishCall({ command: 'ls' })).toBe(false);
  });
});

describe('collectStrings', () => {
  it('finds nested strings', () => {
    expect(collectStrings({ a: ['x', { b: 'y' }], n: 1 }).sort()).toEqual(['x', 'y']);
  });
});

describe('scripts end to end', () => {
  const run = (script, payload, args = []) =>
    spawnSync('node', [script, ...args], { input: JSON.stringify(payload), encoding: 'utf8' });

  it('pre-push-gate exits 0 at once for a non-publish shell call', () => {
    expect(run('scripts/pre-push-gate.mjs', shell('git status')).status).toBe(0);
  });
  it('pre-push-gate ignores a write whose text mentions the command', () => {
    const w = write('/repo/x.md');
    w.tool_input.newStr = publishText;
    expect(run('scripts/pre-push-gate.mjs', w).status).toBe(0);
  });
  it('hook-when skips a path that does not match and runs the command when it does', () => {
    const miss = run('scripts/hook-when.mjs', write('/repo/src/app/a.ts'), ['src/i18n/', 'echo ran']);
    expect(miss.status).toBe(0);
    expect(miss.stdout).toBe('');
    const hit = run('scripts/hook-when.mjs', write('/repo/src/i18n/en.json'), ['src/i18n/', 'echo ran']);
    expect(hit.status).toBe(0);
    expect(hit.stdout).toContain('ran');
  });
  it('hook-when passes the child exit status through', () => {
    expect(run('scripts/hook-when.mjs', write('/repo/src/i18n/en.json'), ['src/i18n/', 'exit 3']).status).toBe(3);
  });
  it('scaffold-kind exits 0 for the template and for non-spec writes', () => {
    expect(run('scripts/scaffold-kind.mjs', write('/repo/.kiro/specs/kinds/_template.md')).status).toBe(0);
    expect(run('scripts/scaffold-kind.mjs', write('/repo/src/app/a.ts')).status).toBe(0);
  });
  it('scaffold-kind rejects an unmodified template copy', () => {
    const r = spawnSync('node', ['scripts/scaffold-kind.mjs', '.kiro/specs/kinds/_template.md'], { encoding: 'utf8' });
    // The template itself is skipped by name; a copy under another name is what must be rejected.
    expect(r.status).toBe(0);
    execFileSync('cp', ['.kiro/specs/kinds/_template.md', '/tmp/onibi-yourkind-copy.md']);
    const copy = spawnSync('node', ['scripts/scaffold-kind.mjs', '/tmp/onibi-yourkind-copy.md'], { encoding: 'utf8' });
    expect(copy.status).toBe(1);
    expect(copy.stderr).toContain('yourkind');
  });
});
