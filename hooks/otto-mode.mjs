#!/usr/bin/env node
// Otto on/off switch — a shared LIBRARY for every hook, and a small CLI the
// /otto command and the clock skill call.
//
// THE PROBLEM THIS FILE CLOSES: the plugin used to force Otto as the main
// thread in every session (settings.json -> "agent"), with no way to work
// without the crew short of uninstalling. Now the crew is OFF by default and
// opted into per project or globally.
//
// Resolved in order (first valid word wins):
//   0. ROBOTINC_MODE env var          (per launch: `ROBOTINC_MODE=off claude`)
//   1. <cwd>/.claude/otto-mode        (project)
//   2. <config>/otto-mode             (global)
//   3. default: off
// Each file holds a single word, `on` or `off`. Anything else is ignored
// (falls through to the next level), so a stray edit can never brick a hook.
//
// TWO LEVELS OF EFFECT, and they are honest about the difference:
//   - Mode file: every hook reads it on every fire, so `off` takes effect
//     IMMEDIATELY, mid-session. Hooks exit silently; Otto stands down.
//   - Main-agent setting ("agent": "robotinc:otto-foreman"): Claude Code reads
//     it only at session start, so it governs whether Otto's prompt loads at
//     all. `on` writes it, `off` removes it — effective next session. Project
//     scope writes .claude/settings.local.json (personal, normally
//     git-ignored), never the team-shared .claude/settings.json.
//
// FAIL-SAFE: every read error resolves to the next level, and ultimately to
// `off`. Off is the cheap, safe state: plain Claude Code.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';

export const MODE_FILE = 'otto-mode';
export const OTTO_AGENT = 'robotinc:otto-foreman';
const OTTO_AGENT_NAMES = new Set([OTTO_AGENT, 'otto-foreman']);

export function configDirOf(env = process.env, home = homedir()) {
  return env.CLAUDE_CONFIG_DIR || join(home, '.claude');
}

function readWord(path) {
  try {
    const w = readFileSync(path, 'utf8').trim().toLowerCase();
    return w === 'on' || w === 'off' ? w : null;
  } catch {
    return null;
  }
}

export function modePaths(cwd, opts = {}) {
  const configDir = configDirOf(opts.env, opts.home);
  return {
    project: join(cwd, '.claude', MODE_FILE),
    global: join(configDir, MODE_FILE),
  };
}

// -> { mode: 'on' | 'off', source: 'project' | 'global' | 'default' }
export function resolveMode(cwd = process.cwd(), opts = {}) {
  try {
    const env = opts.env || process.env;
    const e = String(env.ROBOTINC_MODE || '').trim().toLowerCase();
    if (e === 'on' || e === 'off') return { mode: e, source: 'env' };
    const p = modePaths(cwd, opts);
    const proj = readWord(p.project);
    if (proj) return { mode: proj, source: 'project' };
    const glob = readWord(p.global);
    if (glob) return { mode: glob, source: 'global' };
  } catch {
    // fall through to the safe default
  }
  return { mode: 'off', source: 'default' };
}

export function isOn(cwd, opts) {
  return resolveMode(cwd, opts).mode === 'on';
}

// ------------------------------------------------------------ settings files

export function settingsPaths(cwd, opts = {}) {
  const configDir = configDirOf(opts.env, opts.home);
  return {
    project: join(cwd, '.claude', 'settings.local.json'),
    projectShared: join(cwd, '.claude', 'settings.json'),
    global: join(configDir, 'settings.json'),
  };
}

function readJson(path) {
  if (!existsSync(path)) return {};
  return JSON.parse(readFileSync(path, 'utf8')); // throws on malformed: caller must not overwrite it
}

function writeJson(path, obj) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(obj, null, 2) + '\n');
}

function agentAt(path) {
  try {
    return readJson(path).agent;
  } catch {
    return undefined;
  }
}

// ------------------------------------------------------------------- actions

function writeMode(path, word) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, word + '\n');
}

// Returns a list of human-readable change lines. Never throws on a malformed
// settings file: it leaves that file alone and says so.
export function setMode(word, scope, cwd, opts = {}) {
  const changes = [];
  const mp = modePaths(cwd, opts)[scope];
  writeMode(mp, word);
  changes.push(`wrote ${word} -> ${mp}`);

  const sp = settingsPaths(cwd, opts)[scope];
  let settings;
  try {
    settings = readJson(sp);
  } catch {
    changes.push(`left ${sp} untouched: it is not valid JSON (fix it, then re-run)`);
    return changes;
  }
  if (word === 'on') {
    if (settings.agent !== OTTO_AGENT) {
      settings.agent = OTTO_AGENT;
      writeJson(sp, settings);
      changes.push(`set "agent": "${OTTO_AGENT}" in ${sp}`);
    }
  } else if (OTTO_AGENT_NAMES.has(settings.agent)) {
    delete settings.agent;
    writeJson(sp, settings);
    changes.push(`removed "agent" from ${sp}`);
  }
  return changes;
}

// Which settings file, if any, will make Otto the main thread next session.
// Claude Code precedence: local project > shared project > user.
export function nextSessionAgent(cwd, opts = {}) {
  const sp = settingsPaths(cwd, opts);
  for (const [label, path] of [['project (local)', sp.project], ['project (shared)', sp.projectShared], ['global', sp.global]]) {
    const a = agentAt(path);
    if (a !== undefined) return { agent: a, label, path, isOtto: OTTO_AGENT_NAMES.has(a) };
  }
  return { agent: null, isOtto: false };
}

export function status(cwd, opts = {}) {
  const m = resolveMode(cwd, opts);
  const next = nextSessionAgent(cwd, opts);
  const lines = [`RobotInc crew: ${m.mode.toUpperCase()} (from ${m.source}${m.source === 'project' || m.source === 'global' ? ': ' + modePaths(cwd, opts)[m.source] : ''})`];
  lines.push(next.isOtto
    ? `Next session: Otto loads as main agent (${next.label}: ${next.path})`
    : `Next session: plain Claude Code${next.agent ? ` (main agent "${next.agent}" from ${next.label})` : ''}`);
  if (m.mode === 'off' && next.isOtto) {
    lines.push(`Note: Otto's prompt still loads next session because of ${next.path}, but he stands down while mode is off. `
      + `Run "off --global" or remove that "agent" line to stop it loading at all.`);
  }
  if (m.mode === 'on' && !next.isOtto) {
    lines.push('Note: hooks are on but Otto is not set as main agent; start with: claude --agent ' + OTTO_AGENT);
  }
  return lines.join('\n');
}

export const STAND_DOWN = '[RobotInc] Crew is OFF. From now on work as plain Claude Code: do not route to robots, '
  + 'do not relay, do not write otto-state, do not run the session-open protocol. Use built-in agents freely. '
  + 'Say "clock in" or /otto on to bring the crew back.';

export const CLOCK_IN = '[RobotInc] Crew is ON. Otto routes from the next request. If Otto is not this session\'s '
  + 'main agent, start a new session (or run: claude --agent ' + OTTO_AGENT + ') to load him.';

// ----------------------------------------------------------------------- CLI

export function runCli(argv, opts = {}) {
  const args = argv.filter((a) => !a.startsWith('--'));
  const flags = new Set(argv.filter((a) => a.startsWith('--') && !a.startsWith('--cwd=')));
  const cwdFlag = argv.find((a) => a.startsWith('--cwd='));
  const cwd = cwdFlag ? cwdFlag.slice(6) : (opts.cwd || process.cwd());
  const cmd = (args[0] || 'status').toLowerCase();
  const scope = flags.has('--global') ? 'global' : 'project';

  if (cmd === 'status') return status(cwd, opts);
  if (cmd === 'on' || cmd === 'off') {
    const changes = setMode(cmd, scope, cwd, opts);
    return [cmd === 'on' ? CLOCK_IN : STAND_DOWN, '', ...changes.map((c) => '  ' + c), '', status(cwd, opts)].join('\n');
  }
  return 'usage: otto-mode.mjs on|off|status [--project|--global] [--cwd=DIR]';
}

function isMainModule() {
  return process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isMainModule()) {
  try {
    console.log(runCli(process.argv.slice(2)));
  } catch (e) {
    console.log(`otto-mode: ${e.message}`);
    process.exit(1);
  }
}
