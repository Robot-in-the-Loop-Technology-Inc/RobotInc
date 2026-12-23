#!/usr/bin/env node
// Otto payroll gate — PreToolUse hook (matcher: "Task"; the delivered event's
// own tool_name is "Agent", the same doc-vs-reality split otto-state.mjs's
// PostToolUse entry already carries — see docs/hook-events.md and gate on
// payload.tool_name === "Agent", never "Task").
//
// THE PROBLEM THIS FILE EXISTS TO CLOSE (docs/spec-payroll-rule-22.14.0.md):
// Otto sometimes dispatches Claude Code's own built-in agent types (the
// harness's tools, not a robot on this payroll) for exploratory work. That
// work carries no badge, no relay line, no otto-state.md entry — and worse,
// otto-state.mjs's old hardcoded name list actively MIS-coded an unlisted
// future one as a 🧩 hired-staff line, i.e. the org chart called a harness
// tool one of the human's own employees.
//
// THE FIX, IN ONE MACHINE-EVALUABLE PREDICATE: onPayroll(). A dispatch target
// is on the payroll iff it is (1) a stock robot, (2) one of the user's own
// agents (user- or project-level), or (3) filed in otto-org.json — a real
// hired agent at any routing verb, a built-in ONLY with an explicit `prefer`.
// Everything else is UNOWNED. Through 23.x an unowned dispatch was denied once
// per session and allowed on the second attempt. Since v24.0.0 it is ALLOWED
// and LOGGED (otto-unowned.log, once per session per type): the deny bought a
// wasted round trip on small asks and stopped nothing. The predicate, the log
// and the hiring round's use of it are unchanged.
//
// NO LIST OF BUILT-IN NAMES EXISTS ANYWHERE HERE, on purpose. The predicate
// recognizes the payroll by membership, never the harness by an enumerated
// name list — which is exactly what lets it survive a Claude Code upgrade that
// ships an eighth built-in without a single code change. scripts/validate.mjs
// gates the ABSENCE of such a list in code (the inverted no-name-list gate,
// spec §8); do not re-add one "for clarity."
//
// FAIL-OPEN IS LOAD-BEARING, NOT A FALLBACK AFTERTHOUGHT. Every failure path —
// a readdir error, a malformed otto-org.json, an unwritable tracking file, any
// unexpected throw — ALLOWS the dispatch. A gate that can brick the Agent tool
// on one bad day is strictly worse than the gap it closes; this hook exists to
// make dispatch MORE reliable, never a new way for it to hard-fail.
//
// SILENT ON ALLOW: an allowed dispatch (on payroll, second attempt, or any
// fail-open path) prints NOTHING and exits 0 — a hook with no opinion, which
// falls through to normal permission flow. Since v24.0.0 an unowned
// dispatch is logged and allowed too: this hook never prints a deny.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { STOCK_AGENT_IDS, listMdBasenames } from './otto-facts.mjs';
import { isOn } from './otto-mode.mjs';

// Session-scoped first/second tracking (spec §5) and the sighting log (§7.2).
const SEEN_FILE = '.otto-payroll-seen.json';
const UNOWNED_LOG = 'otto-unowned.log';
// Safety backstops, not tuned budgets — distinct unowned types per session is
// naturally tiny (Anthropic ships a handful of built-ins today), so these files
// stay small by construction; the caps only bound the pathological case.
const SESSION_TTL_MS = 48 * 60 * 60 * 1000; // a session older than this is over
const MAX_SESSIONS = 50; // hard cap on tracked sessions, oldest-lastSeen evicted first
const MAX_SIGHTINGS = 20; // hard cap on distinct sighted types, oldest-lastSeen first

// A plugin-sourced subagent_type is delivered NAMESPACED
// ("robotinc:vector-architect"); a built-in or a user's own agent arrives
// BARE. Only the ROBOTS/STOCK check (branch 1) compares against a namespaced
// population, so only it strips — branches 2–4 compare the raw dispatched
// value, which is never legitimately "robotinc:"-prefixed on disk or in the
// org file. Identical rule to hooks/otto-state.mjs's own bareType().
function bareType(type) {
  return type.replace(/^robotinc:/, '');
}

function configDirOf(env, home) {
  return env.CLAUDE_CONFIG_DIR || join(home, '.claude');
}

// -------------------------------------------------------------- the predicate

// Pure(ish), string-only: reads directory entries and JSON keys, never an
// agent's frontmatter, a skill's body, or a hook's command string. Returns
// TRUE (= on payroll = allow) on ANY error, so the predicate itself can never
// brick a dispatch. See spec §3.
export function onPayroll(type, opts = {}) {
  try {
    const env = opts.env || process.env;
    const home = opts.home || homedir();
    const configDir = opts.configDir || configDirOf(env, home);
    const cwd = opts.cwd || process.cwd();

    // Branch 1 — the stock crew (13 robots + otto-foreman). The only branch
    // comparing a namespaced population, so the only one that strips.
    if (STOCK_AGENT_IDS.has(bareType(type))) return true;

    // Branch 2 — the user's own agents, user-level. `ok: false` is a real
    // readdir error (dir exists but unreadable): fail OPEN.
    const userAgents = listMdBasenames(join(configDir, 'agents'));
    if (!userAgents.ok) return true;
    if (userAgents.ids.includes(type)) return true;

    // Branch 3 — the user's own agents, project-level. N3's ordering point:
    // a user who owns `Explore.md` reaches the payroll HERE, before branch 1
    // or 4 are consulted, because it is genuinely theirs.
    const projectAgents = listMdBasenames(join(cwd, '.claude', 'agents'));
    if (!projectAgents.ok) return true;
    if (projectAgents.ids.includes(type)) return true;

    // Branch 4 — filed in otto-org.json. A real hired agent (any routing verb)
    // counts because being filed under a department is what "hired" means; a
    // built-in counts ONLY with an explicit `prefer` route (spec §7.1).
    return filedOnPayroll(type, join(configDir, 'otto-org.json'));
  } catch {
    return true; // fail-open — the predicate never denies by accident
  }
}

// Branch 4 detail. `ignore` and the unset default both leave a built-in
// unowned, on purpose (§7.3, the reversible default): a filed-but-uncommitted
// built-in sighting keeps denying, forever, until the human says `prefer`.
function filedOnPayroll(type, orgPath) {
  if (!existsSync(orgPath)) return false;
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(orgPath, 'utf8'));
  } catch {
    return true; // an unreadable/corrupt personnel file must never deny — fail open
  }
  for (const entry of collectEntries(parsed)) {
    if (!entry || entry.id !== type) continue;
    if (entry.kind === 'builtin') {
      if (entry.verb === 'prefer') return true; // the only door onto the payroll for a built-in
      continue; // ignore / unset built-in stays unowned
    }
    return true; // a filed real agent counts at any verb
  }
  return false;
}

// Schema-agnostic on purpose: otto-org.json is the "full personnel file," and
// this build must not depend on where inside it a filed asset sits. Collect
// every object carrying a string `id` (a filed asset), depth-bounded so a
// pathological JSON can never spin. Objects without an `id` (e.g. `shadowed`
// entries keyed by `robot`) simply never match a dispatched type.
function collectEntries(node, depth = 0, acc = []) {
  if (depth > 6 || node === null || typeof node !== 'object') return acc;
  if (Array.isArray(node)) {
    for (const item of node) collectEntries(item, depth + 1, acc);
    return acc;
  }
  if (typeof node.id === 'string') acc.push(node);
  for (const key of Object.keys(node)) {
    const value = node[key];
    if (value && typeof value === 'object') collectEntries(value, depth + 1, acc);
  }
  return acc;
}

// -------------------------------------------------------------- the deny reason

// Token-budgeted (≤80 tokens) because it is paid every time a mistake is made,
// not once. It instructs routing; it does not merely refuse. Verbatim from
// spec §4.1 — <type> is the raw dispatched subagent_type (never namespaced for
// an unowned type). Do not paraphrase this.
export function denyReason(type) {
  return `${type} is not on RobotInc's payroll — it is a harness tool. Its work carries no badge, no relay line, no state entry. Route this to the department that owns it. If a department genuinely cannot do it, say so to the human in one line and dispatch again — the second call goes through.`;
}

// -------------------------------------------------------------- session tracker

// Prune any session older than the TTL, then hard-cap at the most-recently-
// touched MAX_SESSIONS. Both are safety backstops (§5), never the normal path.
function pruneSessions(data, now) {
  for (const sid of Object.keys(data)) {
    const lastSeen = Date.parse(data[sid] && data[sid].lastSeen);
    if (!Number.isFinite(lastSeen) || now - lastSeen > SESSION_TTL_MS) delete data[sid];
  }
  const sids = Object.keys(data);
  if (sids.length > MAX_SESSIONS) {
    sids.sort((a, b) => Date.parse(data[b].lastSeen) - Date.parse(data[a].lastSeen));
    for (const sid of sids.slice(MAX_SESSIONS)) delete data[sid];
  }
}

// Returns 'deny' (this is the FIRST sighting of `type` this session — recorded
// and persisted) or 'allow' (a second+ sighting this session, OR any read/
// write/parse failure on the tracking file itself). A MISSING file is not a
// failure — it is an empty object, i.e. this dispatch is a first sighting.
// A genuine read/write error falls through to fail-open ALLOW, never a
// deny-by-accident because the tracker is unreadable (§5).
function trackerDecision(configDir, sessionId, type) {
  const path = join(configDir, SEEN_FILE);
  const now = Date.now();
  let data = {};
  try {
    if (existsSync(path)) {
      data = JSON.parse(readFileSync(path, 'utf8'));
      if (!data || typeof data !== 'object' || Array.isArray(data)) data = {};
    }
  } catch {
    return 'allow'; // §5: an unreadable/corrupt tracker fails OPEN
  }

  const entry = data[sessionId];
  const seenTypes = entry && Array.isArray(entry.types) ? entry.types : [];
  if (seenTypes.includes(type)) return 'allow'; // §4 branch 4 — the escape hatch

  data[sessionId] = { types: [...seenTypes, type], lastSeen: new Date(now).toISOString() };
  pruneSessions(data, now);
  try {
    if (!existsSync(configDir)) return 'allow'; // no config dir to persist into — fail open
    writeFileSync(path, JSON.stringify(data), 'utf8');
  } catch {
    return 'allow'; // §5: can't persist the sighting — fail open rather than deny with no record
  }
  return 'deny';
}

// -------------------------------------------------------------- sighting log

// One JSON-lines entry per DISTINCT type, updated in place on a repeat rather
// than appended a second time (§7.2). Written on branch 3 (first-this-session
// deny) only — never on branch 4 — so its write cost equals the deny's: once
// per type per session. Fail-silent throughout: a sighting we cannot log is a
// missing line for hiring-round to surface, never a crash and never a wrongful
// gate decision (this runs AFTER the deny is already decided).
function logSighting(configDir, type) {
  const path = join(configDir, UNOWNED_LOG);
  const nowIso = new Date().toISOString();
  let entries = [];
  try {
    if (existsSync(path)) {
      entries = readFileSync(path, 'utf8')
        .split(/\r?\n/)
        .filter((line) => line.trim())
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter((entry) => entry && typeof entry.type === 'string');
    }
  } catch {
    return; // can't read the log — skip, never crash
  }

  const existing = entries.find((entry) => entry.type === type);
  if (existing) {
    existing.lastSeen = nowIso;
    existing.sightings = (existing.sightings || 1) + 1;
  } else {
    entries.push({ type, firstSeen: nowIso, lastSeen: nowIso, sightings: 1 });
  }

  if (entries.length > MAX_SIGHTINGS) {
    entries.sort((a, b) => String(b.lastSeen).localeCompare(String(a.lastSeen)));
    entries = entries.slice(0, MAX_SIGHTINGS);
  }

  try {
    if (!existsSync(configDir)) return;
    writeFileSync(path, entries.map((entry) => JSON.stringify(entry)).join('\n') + '\n', 'utf8');
  } catch {
    // fail-silent
  }
}

// -------------------------------------------------------------- the gate

// The five branches, in order (spec §4). Returns a structured decision so
// scripts/test-otto-payroll.mjs can assert it deterministically; the main
// module translates 'deny' into the PreToolUse stdout block and treats
// everything else as a silent allow. Any unexpected throw falls through to the
// outer fail-open ALLOW.
export function evaluate(payload, opts = {}) {
  try {
    // Not the Agent tool at all — nothing to gate.
    if (payload.tool_name !== 'Agent') return { decision: 'allow', branch: 'not-agent' };

    const type = payload.tool_input && payload.tool_input.subagent_type;
    if (!type) return { decision: 'allow', branch: 'no-type' };

    // Branch 1 — the dispatcher is not Otto (agent_type not "robotinc:*"). This
    // gate governs only Otto's own dispatches; it never stands in front of the
    // human's own direct Claude Code use, in any project.
    if (!String(payload.agent_type || '').startsWith('robotinc:')) {
      return { decision: 'allow', branch: 'foreign-dispatcher' };
    }

    // Branch 2 — on the payroll. Silent allow, zero writes.
    if (onPayroll(type, opts)) return { decision: 'allow', branch: 'on-payroll' };

    // Unowned. Since v24.0.0: log the first sighting this session and allow;
    // later sightings allow silently. Nothing here denies.
    const env = opts.env || process.env;
    const home = opts.home || homedir();
    const configDir = opts.configDir || configDirOf(env, home);
    const sessionId = String(payload.session_id || '');

    // v24.0.0 — LOG, DO NOT DENY. This used to deny the first sighting per
    // session and allow the second. The deny cost a full round trip on
    // exactly the small asks the lanes exist to make fast (a read-only search
    // from Otto's desk), and the escape hatch meant it never actually stopped
    // anything. The sighting is still logged once per session so the hiring
    // round can offer to file the tool under a department.
    if (trackerDecision(configDir, sessionId, type) === 'deny') {
      logSighting(configDir, type);
      return { decision: 'allow', branch: 'unowned-logged' };
    }
    return { decision: 'allow', branch: 'unowned-repeat' };
  } catch {
    return { decision: 'allow', branch: 'error' }; // §4 branch 5 — fail-open
  }
}

// -------------------------------------------------------------- entry point

function readStdin() {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function isMainModule() {
  return process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isMainModule()) {
  try {
    const payload = JSON.parse(readStdin() || '{}');
    // On/off switch (hooks/otto-mode.mjs): crew off -> this hook has no opinion.
    if (!isOn(payload.cwd || process.cwd())) process.exit(0);
    const result = evaluate(payload);
    if (result.decision === 'deny') {
      console.log(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason: result.reason,
          },
        })
      );
    }
    // Every allow path prints nothing — a silent exit 0 lets the dispatch through.
  } catch {
    // Fail-open: on ANY unexpected error emit nothing, so the dispatch is
    // allowed exactly as if this gate did not exist.
  }
  process.exit(0);
}
