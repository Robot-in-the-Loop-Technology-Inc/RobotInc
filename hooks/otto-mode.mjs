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
//   1. <project>/.claude/otto-mode    (project: nearest one walking UP from
//                                      cwd, then from CLAUDE_PROJECT_DIR, then
//                                      a git worktree's main checkout)
//   2. <config>/otto-mode             (global)
//   3. default: off
//
// v24.0.0 — WHY THE WALK-UP: the switch used to read and write exactly
// <cwd>/.claude/otto-mode. `/otto off` typed after a `cd` into a subfolder
// wrote a file the hooks (which read the session's cwd) never looked at, and a
// worktree never saw its repo's setting. One resolver now serves every read
// and every write, so they cannot disagree.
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

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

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

// Every ancestor of `start`, nearest first, never the directory whose .claude
// IS the config dir (that one's otto-mode file is the GLOBAL switch).
function ancestors(start, configDir) {
  const out = [];
  let dir;
  try { dir = resolve(start); } catch { return out; }
  for (let i = 0; i < 64; i++) {
    if (resolve(join(dir, '.claude')) !== resolve(configDir)) out.push(dir);
    const up = dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return out;
}

// A git worktree's `.git` is a FILE: "gitdir: <main>/.git/worktrees/<name>".
// Returns the main checkout's root, or null.
function worktreeMain(dir) {
  try {
    const g = join(dir, '.git');
    if (!statSync(g).isFile()) return null;
    const m = readFileSync(g, 'utf8').match(/^gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees[\\/]/m);
    return m ? resolve(dir, m[1]) : null;
  } catch {
    return null;
  }
}

// Where this project's switch lives.
//   found: the nearest existing, valid <dir>/.claude/otto-mode (or null)
//   root:  where a NEW project switch should be written — the found file's
//          directory, else the nearest git root, else cwd.
export function projectRoot(cwd = process.cwd(), opts = {}) {
  const env = opts.env || process.env;
  const configDir = configDirOf(opts.env, opts.home);
  const starts = [cwd];
  if (env.CLAUDE_PROJECT_DIR && resolve(env.CLAUDE_PROJECT_DIR) !== resolve(cwd)) starts.push(env.CLAUDE_PROJECT_DIR);
  let gitRoot = null;
  for (const start of starts) {
    for (const dir of ancestors(start, configDir)) {
      const word = readWord(join(dir, '.claude', MODE_FILE));
      if (word) return { root: dir, found: join(dir, '.claude', MODE_FILE), word };
      if (!gitRoot && existsSync(join(dir, '.git'))) gitRoot = dir;
    }
  }
  if (gitRoot) {
    const main = worktreeMain(gitRoot);
    if (main) {
      const word = readWord(join(main, '.claude', MODE_FILE));
      if (word) return { root: gitRoot, found: join(main, '.claude', MODE_FILE), word, inherited: main };
    }
  }
  return { root: gitRoot || resolve(cwd), found: null, word: null };
}

export function modePaths(cwd, opts = {}) {
  const configDir = configDirOf(opts.env, opts.home);
  return {
    project: join(projectRoot(cwd, opts).root, '.claude', MODE_FILE),
    global: join(configDir, MODE_FILE),
  };
}

// -> { mode: 'on' | 'off', source: 'env' | 'project' | 'global' | 'default', path? }
export function resolveMode(cwd = process.cwd(), opts = {}) {
  try {
    const env = opts.env || process.env;
    const e = String(env.ROBOTINC_MODE || '').trim().toLowerCase();
    if (e === 'on' || e === 'off') return { mode: e, source: 'env' };
    const pr = projectRoot(cwd, opts);
    if (pr.word) return { mode: pr.word, source: 'project', path: pr.found };
    const gp = join(configDirOf(opts.env, opts.home), MODE_FILE);
    const glob = readWord(gp);
    if (glob) return { mode: glob, source: 'global', path: gp };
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
  const root = projectRoot(cwd, opts).root;
  return {
    project: join(root, '.claude', 'settings.local.json'),
    projectShared: join(root, '.claude', 'settings.json'),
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

// Every directory whose .claude/settings*.json Claude Code could read for this
// session: cwd, the launch dir (CLAUDE_PROJECT_DIR), and each ancestor up to
// the project root. Claude Code reads project settings from the directory it
// was LAUNCHED in, which need not be the git root — so `off` clears them all.
function projectDirs(cwd, opts = {}) {
  const env = opts.env || process.env;
  const configDir = configDirOf(opts.env, opts.home);
  const root = projectRoot(cwd, opts).root;
  const dirs = new Set();
  for (const start of [cwd, env.CLAUDE_PROJECT_DIR].filter(Boolean)) {
    for (const d of ancestors(start, configDir)) {
      dirs.add(d);
      if (resolve(d) === resolve(root)) break;
    }
  }
  dirs.add(root);
  return [...dirs];
}

// Remove Otto's "agent" line from one settings file. Returns a change line,
// or null when there was nothing to do. Never rewrites a malformed file.
function dropAgent(path) {
  if (!existsSync(path)) return null;
  let settings;
  try {
    settings = readJson(path);
  } catch {
    return `left ${path} untouched: it is not valid JSON (fix it, then re-run)`;
  }
  if (!OTTO_AGENT_NAMES.has(settings.agent)) return null;
  delete settings.agent;
  writeJson(path, settings);
  return `removed "agent" from ${path}`;
}

// ---- the projects registry: which project roots have been switched on, so
// `off --all` can reach them. <config>/otto-projects.json, paths only.
const REGISTRY = 'otto-projects.json';
function registryPath(opts) { return join(configDirOf(opts.env, opts.home), REGISTRY); }
export function readRegistry(opts = {}) {
  try {
    const r = JSON.parse(readFileSync(registryPath(opts), 'utf8'));
    return Array.isArray(r.projects) ? r.projects.filter((p) => typeof p === 'string') : [];
  } catch {
    return [];
  }
}
function writeRegistry(list, opts) {
  try {
    writeJson(registryPath(opts), { projects: [...new Set(list)].slice(-200) });
  } catch {
    // best-effort bookkeeping; the switch itself already happened
  }
}

// Returns a list of human-readable change lines. Never throws on a malformed
// settings file: it leaves that file alone and says so.
export function setMode(word, scope, cwd, opts = {}) {
  const changes = [];
  const mp = modePaths(cwd, opts)[scope];
  writeMode(mp, word);
  changes.push(`wrote ${word} -> ${mp}`);

  if (word === 'on') {
    // The agent line goes where Claude Code will read it: the launch dir.
    const env = opts.env || process.env;
    const sp = scope === 'global'
      ? settingsPaths(cwd, opts).global
      : join(env.CLAUDE_PROJECT_DIR || cwd, '.claude', 'settings.local.json');
    try {
      const settings = readJson(sp);
      if (settings.agent !== OTTO_AGENT) {
        settings.agent = OTTO_AGENT;
        writeJson(sp, settings);
        changes.push(`set "agent": "${OTTO_AGENT}" in ${sp}`);
      }
    } catch {
      changes.push(`left ${sp} untouched: it is not valid JSON (fix it, then re-run)`);
    }
    if (scope === 'project') writeRegistry([...readRegistry(opts), projectRoot(cwd, opts).root], opts);
    return changes;
  }

  // off
  const targets = scope === 'global'
    ? [settingsPaths(cwd, opts).global]
    : projectDirs(cwd, opts).map((d) => join(d, '.claude', 'settings.local.json'));
  for (const sp of targets) {
    const c = dropAgent(sp);
    if (c) changes.push(c);
  }
  return changes;
}

// `off --all`: off globally, off here, and every registered project's own
// switch cleared, so nothing anywhere keeps the crew on. Shared, team-owned
// .claude/settings.json files are REPORTED, never edited.
export function offEverywhere(cwd, opts = {}) {
  const changes = [];
  changes.push(...setMode('off', 'global', cwd, opts));
  changes.push(...setMode('off', 'project', cwd, opts));
  const here = resolve(projectRoot(cwd, opts).root);
  for (const root of readRegistry(opts)) {
    if (resolve(root) === here) continue;
    const mf = join(root, '.claude', MODE_FILE);
    try {
      if (existsSync(mf)) { rmSync(mf); changes.push(`removed ${mf}`); }
    } catch {
      changes.push(`could not remove ${mf}`);
    }
    const c = dropAgent(join(root, '.claude', 'settings.local.json'));
    if (c) changes.push(c);
  }
  writeRegistry([], opts);
  return changes;
}

// Which settings file, if any, will make Otto the main thread next session.
// Claude Code precedence: local project > shared project > user.
export function nextSessionAgent(cwd, opts = {}) {
  const env = opts.env || process.env;
  const launch = env.CLAUDE_PROJECT_DIR || cwd;
  const sp = settingsPaths(cwd, opts);
  const candidates = [
    ['project (local)', join(launch, '.claude', 'settings.local.json')],
    ['project (shared)', join(launch, '.claude', 'settings.json')],
    ['project (local)', sp.project],
    ['project (shared)', sp.projectShared],
    ['global', sp.global],
  ];
  for (const [label, path] of candidates) {
    const a = agentAt(path);
    if (a !== undefined) return { agent: a, label, path, isOtto: OTTO_AGENT_NAMES.has(a) };
  }
  return { agent: null, isOtto: false };
}

// ------------------------------------------------------------------- doctor
// Everything that can keep the crew alive, each with its exact fix. This is
// what `/otto status` prints: "off" was inconsistent because five different
// things can hold the crew on and the old status named one.

function settingsFilesFor(cwd, opts = {}) {
  const files = [];
  for (const d of projectDirs(cwd, opts)) {
    files.push(['project (local)', join(d, '.claude', 'settings.local.json')]);
    files.push(['project (shared)', join(d, '.claude', 'settings.json')]);
  }
  files.push(['global', settingsPaths(cwd, opts).global]);
  return files;
}

function installedCopies(opts = {}) {
  const out = [];
  try {
    const j = JSON.parse(readFileSync(join(configDirOf(opts.env, opts.home), 'plugins', 'installed_plugins.json'), 'utf8'));
    const plugins = j.plugins || j;
    for (const [id, val] of Object.entries(plugins)) {
      if (!/^(robotinc|otto)@robotinc$/.test(id)) continue;
      const entries = Array.isArray(val) ? val : [val];
      for (const e of entries) out.push({ id, scope: (e && e.scope) || 'user', version: (e && e.version) || '?' });
    }
  } catch {
    // no install record readable — say nothing rather than guess
  }
  return out;
}

export function doctor(cwd, opts = {}) {
  const env = opts.env || process.env;
  const m = resolveMode(cwd, opts);
  const findings = []; // { what, fix }

  const envWord = String(env.ROBOTINC_MODE || '').trim().toLowerCase();
  if (envWord === 'on' || envWord === 'off') {
    findings.push({
      what: `ROBOTINC_MODE=${envWord} is set in this environment and overrides every /otto command`,
      fix: 'unset ROBOTINC_MODE (check your shell profile and any settings.json "env" block)',
    });
  }
  const pr = projectRoot(cwd, opts);
  if (pr.found) {
    findings.push({
      what: `project switch: ${pr.word} (${pr.found})${pr.inherited ? ' — inherited from the main checkout of this worktree' : ''}`,
      fix: pr.word === 'on' ? '/otto off' : null,
    });
  }
  const gp = join(configDirOf(opts.env, opts.home), MODE_FILE);
  const gw = readWord(gp);
  if (gw) findings.push({ what: `global switch: ${gw} (${gp})`, fix: gw === 'on' ? '/otto off --global' : null });

  for (const [label, path] of settingsFilesFor(cwd, opts)) {
    let s;
    try { s = readJson(path); } catch { findings.push({ what: `${path} is not valid JSON, so it cannot be checked or fixed`, fix: 'repair the file by hand' }); continue; }
    if (OTTO_AGENT_NAMES.has(s.agent)) {
      findings.push({
        what: `Otto is set as main agent in ${label} settings (${path}) — his prompt loads at session start`,
        fix: label === 'global' ? '/otto off --global' : label === 'project (local)' ? '/otto off' : `delete the "agent" line from ${path} (team-shared; never edited for you)`,
      });
    }
    const ev = s.env && String(s.env.ROBOTINC_MODE || '').trim().toLowerCase();
    if (ev === 'on' || ev === 'off') {
      findings.push({ what: `${path} sets env ROBOTINC_MODE=${ev}, which overrides every /otto command`, fix: `delete ROBOTINC_MODE from the "env" block in ${path}` });
    }
  }
  for (const c of installedCopies(opts)) {
    findings.push({
      what: `installed: ${c.id} ${c.version} (${c.scope} scope)${c.id.startsWith('otto@') ? ' — the pre-16.2.0 name' : ''}`,
      fix: null,
    });
  }
  const others = readRegistry(opts).filter((r) => resolve(r) !== resolve(pr.root) && readWord(join(r, '.claude', MODE_FILE)) === 'on');
  if (others.length) {
    findings.push({ what: `${others.length} other project(s) switched on: ${others.slice(0, 5).join(', ')}${others.length > 5 ? ', ...' : ''}`, fix: '/otto off --all' });
  }
  return { mode: m, next: nextSessionAgent(cwd, opts), findings };
}

export function status(cwd, opts = {}) {
  const d = doctor(cwd, opts);
  const m = d.mode;
  const lines = [`RobotInc crew: ${m.mode.toUpperCase()} (from ${m.source}${m.path ? ': ' + m.path : ''})`];
  lines.push(d.next.isOtto
    ? `Next session: Otto loads as main agent (${d.next.label}: ${d.next.path})`
    : `Next session: plain Claude Code${d.next.agent ? ` (main agent "${d.next.agent}" from ${d.next.label})` : ''}`);
  if (m.mode === 'off' && d.next.isOtto) {
    lines.push(`NOT FULLY OFF: hooks are silent, but Otto's prompt still loads next session because of ${d.next.path}. `
      + `Fix: ${d.next.label === 'global' ? '/otto off --global' : d.next.label === 'project (local)' ? '/otto off' : 'delete that "agent" line'} `
      + '(or /otto off --all to clear it everywhere).');
  }
  if (m.mode === 'on' && !d.next.isOtto) {
    lines.push('Note: hooks are on but Otto is not set as main agent; start with: claude --agent ' + OTTO_AGENT);
  }
  if (d.findings.length) {
    lines.push('', 'What is holding the crew on or off:');
    for (const f of d.findings) lines.push(`  - ${f.what}${f.fix ? `\n      fix: ${f.fix}` : ''}`);
  }
  return lines.join('\n');
}

// ------------------------------------------------------------------- unplug
// The cleanup `claude plugin uninstall` does not do. Dry run by default: it
// lists; `--yes` acts. It never touches otto-profile.json / otto-org.json (the
// human's data) and never edits a team-shared settings.json.

function stockAgentIds() {
  try {
    const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'agents');
    return readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''));
  } catch {
    return [];
  }
}

export function unplug(cwd, opts = {}, { yes = false, denyRules = false } = {}) {
  const lines = [];
  const act = (desc, fn) => {
    if (!yes) { lines.push(`  would: ${desc}`); return; }
    try { fn(); lines.push(`  done:  ${desc}`); } catch (e) { lines.push(`  FAILED: ${desc} (${e.message})`); }
  };
  const roots = new Set([projectRoot(cwd, opts).root, ...readRegistry(opts)]);
  const configDir = configDirOf(opts.env, opts.home);

  for (const [label, path] of settingsFilesFor(cwd, opts)) {
    let s;
    try { s = readJson(path); } catch { lines.push(`  skipped: ${path} is not valid JSON`); continue; }
    if (!OTTO_AGENT_NAMES.has(s.agent)) continue;
    if (label === 'project (shared)') { lines.push(`  yours to do: delete the "agent" line from ${path} (team-shared; never edited for you)`); continue; }
    act(`remove Otto's "agent" line from ${path}`, () => { dropAgent(path); });
  }
  for (const root of roots) {
    const mf = join(root, '.claude', MODE_FILE);
    if (existsSync(mf)) act(`delete ${mf}`, () => rmSync(mf));
    const sl = join(root, '.claude', 'settings.local.json');
    if (OTTO_AGENT_NAMES.has(agentAt(sl))) act(`remove Otto's "agent" line from ${sl}`, () => { dropAgent(sl); });
  }
  for (const f of [join(configDir, MODE_FILE), join(configDir, REGISTRY)]) {
    if (existsSync(f)) act(`delete ${f}`, () => rmSync(f));
  }

  // permissions.deny lines that retire a stock robot are dead weight once the
  // plugin is gone. Opt-in (`--deny-rules`): a same-named agent of the human's
  // own could be denied on purpose.
  const gs = settingsPaths(cwd, opts).global;
  try {
    const s = readJson(gs);
    const ids = new Set(stockAgentIds().flatMap((id) => [`Agent(${id})`, `Agent(robotinc:${id})`]));
    const deny = (s.permissions && Array.isArray(s.permissions.deny)) ? s.permissions.deny : [];
    const ours = deny.filter((d) => ids.has(d));
    if (ours.length) {
      if (denyRules) {
        act(`remove ${ours.length} retired-department deny rule(s) from ${gs}: ${ours.join(', ')}`, () => {
          s.permissions.deny = deny.filter((d) => !ids.has(d));
          writeJson(gs, s);
        });
      } else {
        lines.push(`  left alone: ${ours.length} retired-department deny rule(s) in ${gs} (${ours.join(', ')}) — add --deny-rules to remove them`);
      }
    }
  } catch {
    // unreadable user settings were already reported above
  }

  const copies = installedCopies(opts);
  const cmds = copies.length
    ? copies.map((c) => `claude plugin uninstall ${c.id} --scope ${c.scope}`)
    : ['claude plugin uninstall robotinc@robotinc', 'claude plugin list    # then repeat with --scope project / --scope local for any scope still listed'];
  const head = yes
    ? '[RobotInc] Unplugged: settings and switches cleaned. Work as plain Claude Code from now on.'
    : '[RobotInc] Unplug preview — nothing has been changed. Re-run with --yes to do it.';
  return [
    head, '',
    ...(lines.length ? lines : ['  nothing to clean: no switch files or Otto agent lines found']),
    '', 'Your profile (otto-profile.json, otto-org.json) is yours and was not touched. /robotinc:offboard clears logs and state if you want those gone too.',
    '', 'Then remove the plugin itself (a plugin cannot uninstall itself):',
    ...cmds.map((c) => '  ' + c),
    'and start a NEW session: a running or resumed session keeps the agent it started with.',
  ].join('\n');
}

export const STAND_DOWN = '[RobotInc] Crew is OFF. From now on work as plain Claude Code: do not route to robots, '
  + 'do not relay, do not write otto-state, do not run the session-open protocol. Use built-in agents freely. '
  + 'Say "clock in" or /otto on to bring the crew back.';

export const CLOCK_IN = '[RobotInc] Crew is ON. Otto routes from the next request. If Otto is not this session\'s '
  + 'main agent, start a new session (or run: claude --agent ' + OTTO_AGENT + ') to load him.';

// One line any hook can inject when the crew is off but Otto's prompt is
// still loaded (resume, compaction, a session started before `off`).
export const DORMANT_LINE = '[RobotInc] otto_mode=off. The crew is switched OFF: work as plain Claude Code. No routing, '
  + 'no relay, no robots, no otto files. A new session unloads Otto fully.';

// ----------------------------------------------------------------------- CLI

export function runCli(argv, opts = {}) {
  const args = argv.filter((a) => !a.startsWith('--'));
  const flags = new Set(argv.filter((a) => a.startsWith('--') && !a.startsWith('--cwd=')));
  const cwdFlag = argv.find((a) => a.startsWith('--cwd='));
  const cwd = cwdFlag ? cwdFlag.slice(6) : (opts.cwd || process.cwd());
  const cmd = (args[0] || 'status').toLowerCase();
  const scope = flags.has('--global') ? 'global' : 'project';

  if (cmd === 'status') return status(cwd, opts);
  if (cmd === 'unplug') return unplug(cwd, opts, { yes: flags.has('--yes'), denyRules: flags.has('--deny-rules') });
  if (cmd === 'off' && flags.has('--all')) {
    const changes = offEverywhere(cwd, opts);
    return [STAND_DOWN, '', ...changes.map((c) => '  ' + c), '', status(cwd, opts)].join('\n');
  }
  if (cmd === 'on' || cmd === 'off') {
    const changes = setMode(cmd, scope, cwd, opts);
    return [cmd === 'on' ? CLOCK_IN : STAND_DOWN, '', ...changes.map((c) => '  ' + c), '', status(cwd, opts)].join('\n');
  }
  return 'usage: otto-mode.mjs on|off|status|unplug [--global|--all] [--yes] [--deny-rules] [--cwd=DIR]';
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
