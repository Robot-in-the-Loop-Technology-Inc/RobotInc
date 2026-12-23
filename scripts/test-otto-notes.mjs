#!/usr/bin/env node
// Tests for hooks/otto-notes.mjs — the hook that keeps the crew's memory files
// (shop notes, minuted decisions) inside their limits.

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, kindOf, countEntries, NOTE_CAP, NOTE_CHARS, DECISION_CAP } from '../hooks/otto-notes.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'otto-notes.mjs');
let passed = 0;
let failed = 0;
function record(name, fn) {
  try { fn(); passed++; console.log(`✓ ${name}`); } catch (e) { failed++; console.log(`✗ ${name}\n    ${e.message}`); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

const notes = (n, w = 20) => Array.from({ length: n }, (_, i) => `- [0.5] when: thing ${i} · do: ${'x'.repeat(w)}`).join('\n') + '\n';
const decisions = (n) => Array.from({ length: n }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')} · decision ${i} · decided by: human · revisit if: never`).join('\n') + '\n';
const P = '/proj/.claude/otto-decisions.md';
const L = '/proj/.claude/otto-lessons.md';
const G = '/cfg/otto-lessons/bitforge.md';
const ev = (tool, file, input, before) =>
  evaluate({ tool_name: tool, cwd: '/proj', tool_input: { file_path: file, ...input } }, { readFile: () => before });

record('kindOf: recognises the three memory files and nothing else', () => {
  assert(kindOf(P) === 'decisions' && kindOf(L) === 'notes' && kindOf(G) === 'notes', 'memory files not recognised');
  assert(kindOf('/proj/otto-decisions.md') === null, 'a decisions file outside .claude is not ours');
  assert(kindOf('/proj/src/index.js') === null && kindOf('/proj/.claude/otto-state.md') === null, 'unrelated files must be ignored');
});

record('countEntries: notes are "- " lines, decisions are dated lines; headers and wraps do not count', () => {
  assert(countEntries('notes', '# Bitforge\n\n- a\n  wrapped\n- b\n') === 2, 'note count wrong');
  assert(countEntries('decisions', '<!-- c -->\n2026-12-01 · a\n  continued\n2026-12-02 · b\n') === 2, 'decision count wrong');
});

record('decisions: writing up to the cap is allowed', () => {
  assert(ev('Write', P, { content: decisions(DECISION_CAP) }, null).decision === 'allow', 'a full file is within the limit');
});

record('decisions: a ninth line is denied, with a plain reason that says what to do', () => {
  const r = ev('Write', P, { content: decisions(DECISION_CAP + 1) }, decisions(DECISION_CAP));
  assert(r.decision === 'deny', 'must deny');
  assert(/Replace a line/.test(r.reason) && /revisit if/.test(r.reason) && /Tell the human/.test(r.reason), `reason not actionable: ${r.reason}`);
});

record('decisions: an Edit that appends past the cap is denied', () => {
  const before = decisions(DECISION_CAP);
  const last = before.trim().split('\n').pop();
  const r = ev('Edit', P, { old_string: last, new_string: last + '\n2027-01-01 · one more · decided by: human' }, before);
  assert(r.decision === 'deny', 'an appending edit must be denied');
});

record('decisions: replacing a line at the cap is allowed (the intended move)', () => {
  const before = decisions(DECISION_CAP);
  const first = before.split('\n')[0];
  const r = ev('Edit', P, { old_string: first, new_string: '2027-01-01 · newer decision · decided by: human' }, before);
  assert(r.decision === 'allow', 'a one-for-one replacement must be allowed');
});

record('notes: an eleventh note is denied; ten are allowed', () => {
  assert(ev('Write', L, { content: notes(NOTE_CAP) }, null).decision === 'allow', 'ten notes are within the limit');
  assert(ev('Write', G, { content: notes(NOTE_CAP + 1) }, notes(NOTE_CAP)).decision === 'deny', 'an eleventh note must be denied');
});

record('notes: too many characters is denied even under the note count', () => {
  const big = notes(5, 400);
  assert(big.length > NOTE_CHARS, 'fixture should exceed the character limit');
  const r = ev('Write', L, { content: big }, notes(5));
  assert(r.decision === 'deny' && r.branch === 'too-long', 'character limit must be enforced');
});

record('pruning: a write that shrinks an already over-limit file is allowed, one step at a time', () => {
  const r = ev('Write', P, { content: decisions(11) }, decisions(14));
  assert(r.decision === 'allow', 'shrinking must always be allowed, even if still over');
  const r2 = ev('Write', L, { content: notes(12) }, notes(12, 60));
  assert(r2.decision === 'allow', 'same count, less text, is a step toward the limit');
});

record('an over-limit file cannot be rewritten at the same size', () => {
  assert(ev('Write', P, { content: decisions(12) }, decisions(12)).decision === 'deny', 'same count over the cap must be denied');
});

record('other files and other tools are never touched', () => {
  assert(ev('Write', '/proj/src/a.js', { content: notes(50) }, null).decision === 'allow', 'unrelated file');
  assert(evaluate({ tool_name: 'Bash', tool_input: { command: 'ls' } }).decision === 'allow', 'unrelated tool');
});

record('fail-open: an Edit it cannot resolve, or a malformed payload, is allowed', () => {
  assert(ev('Edit', P, { old_string: 'not in file', new_string: 'x' }, decisions(8)).decision === 'allow', 'unresolvable edit');
  assert(evaluate(null).decision === 'allow' && evaluate({ tool_name: 'Write' }).decision === 'allow', 'malformed payload');
});

function cli(payload, mode) {
  const root = mkdtempSync(join(tmpdir(), 'otto-notes-'));
  const cwd = join(root, 'proj');
  mkdirSync(join(cwd, '.claude'), { recursive: true });
  mkdirSync(join(root, 'cfg'), { recursive: true });
  writeFileSync(join(cwd, '.claude', 'otto-decisions.md'), decisions(DECISION_CAP));
  const r = spawnSync('node', [HOOK], {
    input: JSON.stringify({ ...payload, cwd, tool_input: { ...payload.tool_input, file_path: join(cwd, '.claude', 'otto-decisions.md') } }),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_CONFIG_DIR: join(root, 'cfg'), ROBOTINC_MODE: mode },
  });
  return r;
}

record('end to end, crew on: the hook prints a PreToolUse deny for a ninth decision', () => {
  const r = cli({ tool_name: 'Write', tool_input: { content: decisions(DECISION_CAP + 1) } }, 'on');
  assert(r.status === 0, 'must exit 0');
  const out = JSON.parse(r.stdout);
  assert(out.hookSpecificOutput.permissionDecision === 'deny' && out.hookSpecificOutput.hookEventName === 'PreToolUse', 'deny shape wrong');
});

record('end to end, crew off: the hook has no opinion', () => {
  const r = cli({ tool_name: 'Write', tool_input: { content: decisions(DECISION_CAP + 1) } }, 'off');
  assert(r.status === 0 && r.stdout.trim() === '', `crew off must be silent, got: ${r.stdout}`);
});

record('end to end: garbage on stdin is a silent exit 0', () => {
  const r = spawnSync('node', [HOOK], { input: 'not json', encoding: 'utf8', env: { ...process.env, ROBOTINC_MODE: 'on' } });
  assert(r.status === 0 && r.stdout.trim() === '', 'must fail open');
});

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
