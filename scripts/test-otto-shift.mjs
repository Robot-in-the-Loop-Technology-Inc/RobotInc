#!/usr/bin/env node
// Tests for hooks/otto-shift.mjs — the shift board: the Stop notice, dead
// marker close-out, the dormant-Otto reminder, and the skill usage log.

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, stopNotice, STALL_MIN, EXPIRE_MIN, USAGE_LOG } from '../hooks/otto-shift.mjs';
import { DORMANT_LINE } from '../hooks/otto-mode.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'otto-shift.mjs');
let passed = 0;
let failed = 0;
function record(name, fn) {
  try { fn(); passed++; console.log(`✓ ${name}`); } catch (e) { failed++; console.log(`✗ ${name}\n    ${e.message}`); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

function dirs() {
  const root = mkdtempSync(join(tmpdir(), 'otto-shift-'));
  const configDir = join(root, 'config');
  const cwd = join(root, 'proj');
  mkdirSync(join(configDir, '.otto-pending'), { recursive: true });
  mkdirSync(join(cwd, '.claude'), { recursive: true });
  return { configDir, cwd, opts: { env: { CLAUDE_CONFIG_DIR: configDir }, home: root } };
}
const NOW = Date.parse('2026-12-23T12:00:00Z');
function marker(configDir, id, minutesAgo, cwd, type = 'robotinc:bitforge-engineer', description = 'Engineer: rate limiter') {
  writeFileSync(join(configDir, '.otto-pending', `${id}.json`), JSON.stringify({
    description, subagent_type: type, cwd, ts: new Date(NOW - minutesAgo * 60000).toISOString(),
  }));
}
const task = (id, type = 'robotinc:bitforge-engineer', description = 'Engineer: rate limiter', status = 'running') =>
  ({ id, type: 'subagent', status, description, agent_type: type });

record('Stop: nobody out -> no notice', () => {
  const { opts } = dirs();
  assert(stopNotice({ background_tasks: [] }, { ...opts, now: NOW }) === null, 'expected null');
  assert(run({ hook_event_name: 'Stop', background_tasks: [] }, { ...opts, on: true, now: NOW }) === '', 'expected empty stdout');
});

record('Stop: one robot out -> notice names badge, robot, role, task and minutes', () => {
  const { configDir, cwd, opts } = dirs();
  marker(configDir, 'a1', 4, cwd);
  const msg = stopNotice({ background_tasks: [task('a1')] }, { ...opts, now: NOW });
  assert(msg.includes('🔩 Bitforge (Engineer): Engineer: rate limiter, 4 min'), msg);
  assert(!msg.includes('may be stuck'), msg);
  assert(msg.includes('reported here when it lands'), msg);
});

record(`Stop: out ${STALL_MIN}+ min -> flagged "may be stuck"`, () => {
  const { configDir, cwd, opts } = dirs();
  marker(configDir, 'a1', STALL_MIN + 3, cwd);
  const msg = stopNotice({ background_tasks: [task('a1')] }, { ...opts, now: NOW });
  assert(msg.includes(`${STALL_MIN + 3} min — may be stuck`) && msg.includes('check on them'), msg);
});

record('Stop: emits a systemMessage JSON object (the only hook output shown to the human)', () => {
  const { configDir, cwd, opts } = dirs();
  marker(configDir, 'a1', 2, cwd);
  const out = run({ hook_event_name: 'Stop', background_tasks: [task('a1')] }, { ...opts, on: true, now: NOW });
  assert(typeof JSON.parse(out).systemMessage === 'string', out);
});

record('Stop: completed and non-subagent tasks are not reported; an unknown agent type still reads sensibly', () => {
  const { opts } = dirs();
  const msg = stopNotice({ background_tasks: [
    task('a1', 'robotinc:vector-architect', 'x', 'completed'),
    { id: 'sh1', type: 'shell', status: 'running', description: 'npm test' },
    task('a2', 'db-migrator', 'migrate users'),
  ] }, { ...opts, now: NOW });
  assert(msg.includes('db-migrator: migrate users') && !msg.includes('Vector') && !msg.includes('npm test'), msg);
});

record('Stop: more than six out -> capped with a count', () => {
  const { opts } = dirs();
  const tasks = Array.from({ length: 8 }, (_, i) => task(`a${i}`));
  assert(stopNotice({ background_tasks: tasks }, { ...opts, now: NOW }).includes('(+2 more)'), 'expected +2 more');
});

record(`Stop: a marker ${EXPIRE_MIN}+ min old with no live task is closed out as "did not return"`, () => {
  const { configDir, cwd, opts } = dirs();
  marker(configDir, 'dead1', EXPIRE_MIN + 5, cwd);
  marker(configDir, 'young1', 10, cwd);
  stopNotice({ background_tasks: [] }, { ...opts, now: NOW });
  assert(!existsSync(join(configDir, '.otto-pending', 'dead1.json')), 'dead marker should be removed');
  assert(existsSync(join(configDir, '.otto-pending', 'young1.json')), 'young marker must survive');
  const state = readFileSync(join(configDir, 'otto-state-global.md'), 'utf8');
  assert(/Bitforge \(Engineer\).*did not return/.test(state), state);
});

record('Stop: an old marker whose task is STILL running is never closed out', () => {
  const { configDir, cwd, opts } = dirs();
  marker(configDir, 'long1', EXPIRE_MIN + 30, cwd);
  stopNotice({ background_tasks: [task('long1')] }, { ...opts, now: NOW });
  assert(existsSync(join(configDir, '.otto-pending', 'long1.json')), 'a live long-runner keeps its marker');
});

record('crew off: Stop and Skill events are silent and write nothing', () => {
  const { configDir, cwd, opts } = dirs();
  marker(configDir, 'a1', 4, cwd);
  assert(run({ hook_event_name: 'Stop', background_tasks: [task('a1')] }, { ...opts, on: false, now: NOW }) === '', 'Stop must be silent');
  run({ hook_event_name: 'PostToolUse', tool_name: 'Skill', tool_input: { skill: 'robotinc:huddle' } }, { ...opts, on: false });
  assert(!existsSync(join(configDir, USAGE_LOG)), 'no usage log while off');
});

for (const ev of ['SessionStart', 'UserPromptSubmit']) {
  record(`dormant: ${ev} with crew off and Otto loaded -> the reminder line`, () => {
    const out = run({ hook_event_name: ev, agent_type: 'robotinc:otto-foreman' }, { on: false });
    assert(out === DORMANT_LINE && /otto_mode=off/.test(out), out);
  });
  record(`dormant: ${ev} stays silent when Otto is not the main agent, or the crew is on`, () => {
    assert(run({ hook_event_name: ev }, { on: false }) === '', 'plain session, off');
    assert(run({ hook_event_name: ev, agent_type: 'general-purpose' }, { on: false }) === '', 'other agent, off');
    assert(run({ hook_event_name: ev, agent_type: 'robotinc:otto-foreman' }, { on: true }) === '', 'Otto, on');
  });
}

record('skill usage: appends "<ISO> <skill>", sanitised, one line per use', () => {
  const { configDir, opts } = dirs();
  run({ hook_event_name: 'PostToolUse', tool_name: 'Skill', tool_input: { skill: 'robotinc:huddle' } }, { ...opts, on: true, now: NOW });
  run({ hook_event_name: 'PostToolUse', tool_name: 'Skill', tool_input: { skill: 'bad name\n$(rm)' } }, { ...opts, on: true, now: NOW });
  run({ hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_input: { skill: 'nope' } }, { ...opts, on: true, now: NOW });
  const lines = readFileSync(join(configDir, USAGE_LOG), 'utf8').trim().split('\n');
  assert(lines.length === 2, `expected 2 lines, got ${lines.length}`);
  assert(lines[0] === '2026-12-23T12:00:00.000Z robotinc:huddle', lines[0]);
  assert(lines[1] === '2026-12-23T12:00:00.000Z badnamerm', lines[1]);
});

record('real subprocess: crew off + Otto loaded prints the dormant line; plain session prints nothing', () => {
  const { configDir, cwd } = dirs();
  const env = { ...process.env, CLAUDE_CONFIG_DIR: configDir };
  delete env.ROBOTINC_MODE; delete env.CLAUDE_PROJECT_DIR;
  const go = (payload) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify(payload), cwd, env, encoding: 'utf8' });
  const a = go({ hook_event_name: 'UserPromptSubmit', cwd, agent_type: 'robotinc:otto-foreman' });
  assert(a.status === 0 && a.stdout.trim() === DORMANT_LINE, a.stdout);
  const b = go({ hook_event_name: 'UserPromptSubmit', cwd });
  assert(b.status === 0 && b.stdout === '', `expected silence, got: ${b.stdout}`);
  const c = spawnSync(process.execPath, [HOOK], { input: 'not json', cwd, env, encoding: 'utf8' });
  assert(c.status === 0 && c.stdout === '', 'malformed stdin must fail soft and silent');
});

record('real subprocess: crew on, a robot still out at Stop -> systemMessage on stdout', () => {
  const { configDir, cwd } = dirs();
  const env = { ...process.env, CLAUDE_CONFIG_DIR: configDir, ROBOTINC_MODE: 'on' };
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ hook_event_name: 'Stop', cwd, background_tasks: [task('a1')] }), cwd, env, encoding: 'utf8',
  });
  assert(r.status === 0 && JSON.parse(r.stdout).systemMessage.includes('Bitforge'), r.stdout);
});

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
