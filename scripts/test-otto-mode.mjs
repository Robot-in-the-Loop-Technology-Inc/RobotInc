#!/usr/bin/env node
// Tests for the on/off switch (hooks/otto-mode.mjs): resolution order, the
// CLI's settings writes, and — through real subprocesses — that every wired
// hook is silent when the crew is off.

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveMode, runCli, OTTO_AGENT, nextSessionAgent, projectRoot, readRegistry, doctor } from '../hooks/otto-mode.mjs';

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
    assert(r.status === 0, `exit ${r.status}: ${r.stderr}`);
    // otto-payroll has been log-only since v24.0.0: its "on" evidence is the sighting it records.
    if (f === 'otto-payroll.mjs') assert(existsSync(join(configDir, '.otto-payroll-seen.json')), 'expected a recorded sighting with crew on');
    else assert(r.stdout.trim().length > 0, `expected output with crew on, got: ${r.stdout}`);
  });
}


// ---------------------------------------------------------------- v24.0.0
// The inconsistency fixes: one project-root resolver, off that reaches every
// file holding the crew on, a status that names all of them, and unplug.

record('subfolder: off typed in a subfolder is the same switch the project root reads', () => {
  const { cwd, opts } = dirs();
  const sub = join(cwd, 'packages', 'app');
  mkdirSync(sub, { recursive: true });
  runCli(['on', `--cwd=${cwd}`], opts);
  assert(resolveMode(sub, opts).mode === 'on', 'subfolder should inherit the project switch');
  runCli(['off', `--cwd=${sub}`], opts);
  assert(resolveMode(cwd, opts).mode === 'off', 'off from a subfolder must switch the project off');
  assert(!existsSync(join(sub, '.claude', 'otto-mode')), 'no second switch file in the subfolder');
});

record('git root: a new switch lands at the repo root, not the subfolder', () => {
  const { cwd, opts } = dirs();
  mkdirSync(join(cwd, '.git'));
  const sub = join(cwd, 'src');
  mkdirSync(sub);
  runCli(['on', `--cwd=${sub}`], opts);
  assert(existsSync(join(cwd, '.claude', 'otto-mode')), 'switch at repo root');
  assert(JSON.parse(readFileSync(join(sub, '.claude', 'settings.local.json'), 'utf8')).agent === OTTO_AGENT, 'agent line where Claude Code was launched');
});

record('launch dir: CLAUDE_PROJECT_DIR is consulted after a cd elsewhere', () => {
  const { cwd, opts } = dirs();
  runCli(['on', `--cwd=${cwd}`], opts);
  const elsewhere = mkdtempSync(join(tmpdir(), 'otto-else-'));
  const o = { ...opts, env: { ...opts.env, CLAUDE_PROJECT_DIR: cwd } };
  assert(resolveMode(elsewhere, o).mode === 'on', 'hooks must still see the launch project after a cd');
});

record('worktree: inherits the main checkout switch unless it has its own', () => {
  const { cwd, opts } = dirs();
  mkdirSync(join(cwd, '.git', 'worktrees', 'wt'), { recursive: true });
  runCli(['on', `--cwd=${cwd}`], opts);
  const wt = mkdtempSync(join(tmpdir(), 'otto-wt-'));
  writeFileSync(join(wt, '.git'), `gitdir: ${join(cwd, '.git', 'worktrees', 'wt')}\n`);
  assert(resolveMode(wt, opts).mode === 'on', 'worktree should inherit on');
  assert(projectRoot(wt, opts).inherited === cwd, 'and say where from');
  runCli(['off', `--cwd=${wt}`], opts);
  assert(resolveMode(wt, opts).mode === 'off' && resolveMode(cwd, opts).mode === 'on', 'its own file wins, main untouched');
});

record('config dir is never mistaken for a project (home-dir session)', () => {
  const root = mkdtempSync(join(tmpdir(), 'otto-home-'));
  const configDir = join(root, '.claude');
  mkdirSync(configDir);
  writeFileSync(join(configDir, 'otto-mode'), 'on\n');
  const m = resolveMode(root, { env: { CLAUDE_CONFIG_DIR: configDir }, home: root });
  assert(m.source === 'global', `expected global, got ${m.source}`);
});

record('global on + project off: status says NOT FULLY OFF and names the file', () => {
  const { cwd, configDir, opts } = dirs();
  runCli(['on', '--global', `--cwd=${cwd}`], opts);
  const out = runCli(['off', `--cwd=${cwd}`], opts);
  assert(/RobotInc crew: OFF/.test(out), out);
  assert(/NOT FULLY OFF/.test(out) && out.includes(join(configDir, 'settings.json')), out);
  assert(/\/otto off --global/.test(out), 'names the fix');
});

record('off --global leaves a project that is on -> status reports it; off --all clears it', () => {
  const { cwd, configDir, opts } = dirs();
  const other = mkdtempSync(join(tmpdir(), 'otto-other-'));
  runCli(['on', `--cwd=${other}`], opts);
  runCli(['on', '--global', `--cwd=${cwd}`], opts);
  assert(readRegistry(opts).includes(other), 'registry records the project');
  runCli(['off', '--global', `--cwd=${cwd}`], opts);
  assert(resolveMode(other, opts).mode === 'on', 'precondition: the other project is still on');
  assert(/1 other project\(s\) switched on/.test(runCli(['status', `--cwd=${cwd}`], opts)), 'status names it');
  const out = runCli(['off', '--all', `--cwd=${cwd}`], opts);
  assert(resolveMode(other, opts).mode === 'off', 'other project off after --all');
  assert(!JSON.parse(readFileSync(join(other, '.claude', 'settings.local.json'), 'utf8')).agent, 'its agent line removed');
  assert(!JSON.parse(readFileSync(join(configDir, 'settings.json'), 'utf8')).agent, 'global agent line removed');
  assert(readRegistry(opts).length === 0, 'registry emptied');
  assert(/Next session: plain Claude Code/.test(out), out);
});

record('off never edits team-shared settings.json; status tells the human to', () => {
  const { cwd, opts } = dirs();
  const shared = join(cwd, '.claude', 'settings.json');
  writeFileSync(shared, JSON.stringify({ agent: OTTO_AGENT }));
  const out = runCli(['off', '--all', `--cwd=${cwd}`], opts);
  assert(JSON.parse(readFileSync(shared, 'utf8')).agent === OTTO_AGENT, 'shared file untouched');
  assert(/team-shared; never edited for you/.test(out), out);
});

record('status reports ROBOTINC_MODE in the environment and in a settings env block', () => {
  const { cwd, configDir, opts } = dirs();
  writeFileSync(join(configDir, 'settings.json'), JSON.stringify({ env: { ROBOTINC_MODE: 'on' } }));
  const d = doctor(cwd, { ...opts, env: { ...opts.env, ROBOTINC_MODE: 'on' } });
  const whats = d.findings.map((f) => f.what).join('\n');
  assert(/ROBOTINC_MODE=on is set in this environment/.test(whats), whats);
  assert(/sets env ROBOTINC_MODE=on/.test(whats), whats);
});

record('unplug is a dry run by default and changes nothing', () => {
  const { cwd, configDir, opts } = dirs();
  runCli(['on', `--cwd=${cwd}`], opts);
  runCli(['on', '--global', `--cwd=${cwd}`], opts);
  const out = runCli(['unplug', `--cwd=${cwd}`], opts);
  assert(/nothing has been changed/.test(out) && /would: /.test(out), out);
  assert(existsSync(join(configDir, 'otto-mode')) && existsSync(join(cwd, '.claude', 'otto-mode')), 'files still there');
});

record('unplug --yes removes switches + agent lines, keeps the profile and unrelated settings', () => {
  const { cwd, configDir, opts } = dirs();
  writeFileSync(join(configDir, 'otto-profile.json'), '{"seats":["Finance"]}');
  writeFileSync(join(configDir, 'settings.json'), JSON.stringify({ permissions: { deny: ['Agent(vector-architect)', 'Bash(rm:*)'] } }));
  runCli(['on', `--cwd=${cwd}`], opts);
  runCli(['on', '--global', `--cwd=${cwd}`], opts);
  const out = runCli(['unplug', '--yes', `--cwd=${cwd}`], opts);
  assert(!existsSync(join(configDir, 'otto-mode')) && !existsSync(join(cwd, '.claude', 'otto-mode')), 'switch files gone');
  assert(!existsSync(join(configDir, 'otto-projects.json')), 'registry gone');
  const g = JSON.parse(readFileSync(join(configDir, 'settings.json'), 'utf8'));
  assert(!g.agent, 'global agent removed');
  assert(g.permissions.deny.length === 2, 'deny rules left alone without --deny-rules');
  assert(existsSync(join(configDir, 'otto-profile.json')), 'profile untouched');
  assert(/claude plugin uninstall robotinc@robotinc/.test(out), out);
  assert(resolveMode(cwd, opts).mode === 'off', 'default off after unplug');
  const out2 = runCli(['unplug', '--yes', '--deny-rules', `--cwd=${cwd}`], opts);
  const g2 = JSON.parse(readFileSync(join(configDir, 'settings.json'), 'utf8'));
  assert(g2.permissions.deny.length === 1 && g2.permissions.deny[0] === 'Bash(rm:*)', `only our deny rule removed: ${out2}`);
});

record('unplug prints one uninstall command per installed scope, old plugin name included', () => {
  const { cwd, configDir, opts } = dirs();
  mkdirSync(join(configDir, 'plugins'));
  writeFileSync(join(configDir, 'plugins', 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: {
    'robotinc@robotinc': [{ scope: 'user', version: '23.0.0' }, { scope: 'project', version: '22.13.0' }],
    'otto@robotinc': [{ scope: 'user', version: '16.1.0' }],
    'other@elsewhere': [{ scope: 'user', version: '1.0.0' }],
  } }));
  const out = runCli(['unplug', `--cwd=${cwd}`], opts);
  assert(/uninstall robotinc@robotinc --scope user/.test(out) && /uninstall robotinc@robotinc --scope project/.test(out), out);
  assert(/uninstall otto@robotinc --scope user/.test(out) && !/other@elsewhere/.test(out), out);
});

record('malformed settings file is reported and never rewritten', () => {
  const { cwd, opts } = dirs();
  const local = join(cwd, '.claude', 'settings.local.json');
  writeFileSync(local, '{ not json');
  const out = runCli(['off', `--cwd=${cwd}`], opts);
  assert(readFileSync(local, 'utf8') === '{ not json', 'file untouched');
  assert(/not valid JSON/.test(out), out);
});

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
