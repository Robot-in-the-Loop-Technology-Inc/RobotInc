#!/usr/bin/env node
// Tests for the on/off switch (hooks/otto-mode.mjs): resolution order, the
// CLI's settings writes, and — through real subprocesses — that every wired
// hook is silent when the crew is off.

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveMode, runCli, OTTO_AGENT, nextSessionAgent } from '../hooks/otto-mode.mjs';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
let passed = 0;
let failed = 0;
function record(name, fn) {
  try { fn(); passed++; console.log(`✓ ${name}`); } catch (e) { failed++; console.log(`✗ ${name}\n    ${e.message}`); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

function dirs() {
  const root = mkdtempSync(join(tmpdir(), 'otto-mode-'));
  const configDir = join(root, 'config');
  const cwd = join(root, 'proj');
  mkdirSync(configDir, { recursive: true });
  mkdirSync(join(cwd, '.claude'), { recursive: true });
  return { configDir, cwd, opts: { env: { CLAUDE_CONFIG_DIR: configDir }, home: root } };
}

record('default is off when no file and no env', () => {
  const { cwd, opts } = dirs();
  const m = resolveMode(cwd, opts);
  assert(m.mode === 'off' && m.source === 'default', JSON.stringify(m));
});

record('global on, project unset -> on (global)', () => {
  const { cwd, configDir, opts } = dirs();
  writeFileSync(join(configDir, 'otto-mode'), 'on\n');
  const m = resolveMode(cwd, opts);
  assert(m.mode === 'on' && m.source === 'global', JSON.stringify(m));
});

record('project beats global', () => {
  const { cwd, configDir, opts } = dirs();
  writeFileSync(join(configDir, 'otto-mode'), 'on\n');
  writeFileSync(join(cwd, '.claude', 'otto-mode'), 'off\n');
  assert(resolveMode(cwd, opts).mode === 'off', 'project off should win');
});

record('env beats project', () => {
  const { cwd, opts } = dirs();
  writeFileSync(join(cwd, '.claude', 'otto-mode'), 'off\n');
  const m = resolveMode(cwd, { ...opts, env: { ...opts.env, ROBOTINC_MODE: 'ON' } });
  assert(m.mode === 'on' && m.source === 'env', JSON.stringify(m));
});

record('garbage file content falls through, never throws', () => {
  const { cwd, configDir, opts } = dirs();
  writeFileSync(join(cwd, '.claude', 'otto-mode'), 'maybe');
  writeFileSync(join(configDir, 'otto-mode'), 'on');
  assert(resolveMode(cwd, opts).mode === 'on', 'should fall through to global');
});

record('on --project writes mode + local settings agent, keeps other keys, never touches shared settings', () => {
  const { cwd, opts } = dirs();
  writeFileSync(join(cwd, '.claude', 'settings.local.json'), JSON.stringify({ permissions: { allow: ['Bash(ls)'] } }));
  runCli(['on', `--cwd=${cwd}`], opts);
  assert(readFileSync(join(cwd, '.claude', 'otto-mode'), 'utf8').trim() === 'on', 'mode file');
  const local = JSON.parse(readFileSync(join(cwd, '.claude', 'settings.local.json'), 'utf8'));
  assert(local.agent === OTTO_AGENT, 'agent set');
  assert(local.permissions.allow[0] === 'Bash(ls)', 'other keys kept');
  assert(!existsSync(join(cwd, '.claude', 'settings.json')), 'shared settings untouched');
  assert(nextSessionAgent(cwd, opts).isOtto, 'next session loads Otto');
});

record('off --project removes the agent and writes off', () => {
  const { cwd, opts } = dirs();
  runCli(['on', `--cwd=${cwd}`], opts);
  const out = runCli(['off', `--cwd=${cwd}`], opts);
  const local = JSON.parse(readFileSync(join(cwd, '.claude', 'settings.local.json'), 'utf8'));
  assert(!('agent' in local), 'agent removed');
  assert(resolveMode(cwd, opts).mode === 'off', 'mode off');
  assert(/Crew is OFF/.test(out) && /plain Claude Code/.test(out), out);
});

record('off never removes a non-Otto main agent the user set', () => {
  const { cwd, opts } = dirs();
  writeFileSync(join(cwd, '.claude', 'settings.local.json'), JSON.stringify({ agent: 'my-agent' }));
  runCli(['off', `--cwd=${cwd}`], opts);
  const local = JSON.parse(readFileSync(join(cwd, '.claude', 'settings.local.json'), 'utf8'));
  assert(local.agent === 'my-agent', 'user agent kept');
});

record('on --global writes config settings; status explains global-on/project-off', () => {
  const { cwd, configDir, opts } = dirs();
  runCli(['on', '--global', `--cwd=${cwd}`], opts);
  assert(JSON.parse(readFileSync(join(configDir, 'settings.json'), 'utf8')).agent === OTTO_AGENT, 'global agent');
  runCli(['off', `--cwd=${cwd}`], opts);
  const st = runCli(['status', `--cwd=${cwd}`], opts);
  assert(/OFF/.test(st) && /still loads/.test(st), st);
});

record('malformed settings file is left untouched, mode still written', () => {
  const { cwd, opts } = dirs();
  writeFileSync(join(cwd, '.claude', 'settings.local.json'), '{ not json');
  const out = runCli(['on', `--cwd=${cwd}`], opts);
  assert(readFileSync(join(cwd, '.claude', 'settings.local.json'), 'utf8') === '{ not json', 'untouched');
  assert(/not valid JSON/.test(out), out);
  assert(resolveMode(cwd, opts).mode === 'on', 'mode written');
});

// --- real subprocesses: every wired hook is silent and writes nothing when off.
const wired = JSON.stringify(JSON.parse(readFileSync(join(HOOKS, 'hooks.json'), 'utf8')));
const scripts = [...new Set([...wired.matchAll(/hooks\/(otto-[a-z-]+\.mjs)/g)].map((m) => m[1]))];

function payloadFor(cwd) {
  return JSON.stringify({
    cwd, session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'Agent',
    tool_input: { subagent_type: 'Explore', prompt: 'x', command: 'git commit -m x' },
    agent_transcript_path: join(cwd, 'nope.jsonl'), agent_type: 'robotinc:bitforge-engineer',
  });
}

for (const f of scripts) {
  record(`off: ${f} prints nothing${f === 'otto-facts.mjs' ? ' but otto_mode=off' : ''} and writes no state`, () => {
    const { cwd, configDir } = dirs();
    const env = { ...process.env, CLAUDE_CONFIG_DIR: configDir };
    delete env.ROBOTINC_MODE;
    const r = spawnSync(process.execPath, [join(HOOKS, f)], { input: payloadFor(cwd), cwd, env, encoding: 'utf8' });
    assert(r.status === 0, `exit ${r.status}: ${r.stderr}`);
    const out = r.stdout.trim();
    if (f === 'otto-facts.mjs') assert(/otto_mode=off$/.test(out) && out.split('\n').length === 2, out);
    else assert(out === '', `expected silence, got: ${out.slice(0, 200)}`);
    for (const p of [join(cwd, '.claude', 'otto-state.md'), join(cwd, '.claude', 'otto-trace.log'), join(configDir, 'otto-ledger.log'), join(configDir, '.otto-payroll-seen.json')]) {
      assert(!existsSync(p), `wrote ${p} while off`);
    }
  });
}

// Positive controls: the same payloads DO produce output with the crew on, so
// the silence above is the switch working, not a payload that never fires.
for (const f of ['otto-payroll.mjs', 'otto-facts.mjs']) {
  record(`on (control): ${f} produces output for the same payload`, () => {
    const { cwd, configDir } = dirs();
    const env = { ...process.env, CLAUDE_CONFIG_DIR: configDir, ROBOTINC_MODE: 'on' };
    const r = spawnSync(process.execPath, [join(HOOKS, f)], { input: payloadFor(cwd), cwd, env, encoding: 'utf8' });
    assert(r.status === 0 && r.stdout.trim().length > 0, `expected output with crew on, got: ${r.stdout}`);
    if (f === 'otto-payroll.mjs') assert(/"deny"/.test(r.stdout), r.stdout);
  });
}

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
