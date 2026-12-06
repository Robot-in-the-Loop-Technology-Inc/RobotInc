#!/usr/bin/env node
// Otto floors gate — PreToolUse hook (matcher: "Bash"). FLOOR 1a ONLY this
// build (docs/spec-floors-gate-22.15.0.md §2.1, §10 step 3): a dispatched
// robot attempting a commit/push/merge that lands on `main`/`master`. Floors
// 1b (secrets), 2 (security obligation) and 3/4 (flags) are NOT built here —
// see spec §10 for the remaining build order.
//
// WHY A HOOK, NOT MORE PROSE (spec §0): the four floors were already stated
// in all 13 robot files (docs/spec-dials-contract-22.15.0.md §2). A robot can
// only NOTICE a floor; only Otto can route, and Otto was deliberately not
// given the block. A prose rule is billed on every turn, forever, and rots
// silently the moment nobody is looking (feedback_robotinc_gate_discipline).
// This hook enforces floor 1a mechanically instead, at zero characters in
// agents/otto-foreman.md.
//
// THE PREDICATE (spec §2.1) — both sides are strings, no inference, no
// natural-language parsing anywhere:
//   `tool_input.command` matches a write verb (commit|push|merge)
//   AND
//   `<cwd>/.git/HEAD` resolves to `main` or `master` (direct readFileSync,
//   no subprocess, no dependency on `git` being on PATH). In a worktree
//   `<cwd>/.git` is a FILE (`gitdir: <path>`), not a directory — that pointer
//   is parsed and `<gitdir>/HEAD` is read instead, same direct-readFileSync
//   discipline, no subprocess either way.
// A detached HEAD (a bare SHA, no `ref:` prefix) is treated as "not main" —
// fail-open, matching the rest of this hook's discipline.
//
// NOT IMPLEMENTED THIS PASS, NAMED RATHER THAN GUESSED AT: spec §2.1's
// "scoping caveat" argues the matcher should also key on push DESTINATION
// (`git push <remote> main` while HEAD is a feature branch) — but the same
// paragraph calls `git push origin main` from a feature branch "legitimate
// and common," which a static string match cannot tell apart from the
// violation it also names. That refinement is not attempted here; see the
// build report for why (doctrine: do not invent a compromise, report back).
//
// SCOPING — THE SINGLE MOST IMPORTANT PROPERTY OF THIS HOOK (spec §3.2, and
// Otto's dispatch: "never gates the human" outranks "catches a robot"). S3
// (spike, DISPROVEN) found that `agent_type` cannot distinguish a Bash
// command Andrew typed himself from one Otto issued on his own initiative:
// `settings.json` pins `otto-foreman` as the main-thread agent, so every
// main-thread Bash tool_use is structurally identical either way — there is
// no second actor to key on. Therefore this hook fires ONLY when
// `agent_type` is a `robotinc:*` value OTHER than `robotinc:otto-foreman` —
// i.e. only inside a dispatched robot's own subagent execution. It NEVER
// fires on the main thread, whether the human typed the command or Otto did.
// This is a real, deliberate coverage loss (Otto's own hands-on commits go
// ungated) and is strictly better than gating the human — a gate that blocks
// the human gets uninstalled by Friday, which ends the whole feature.
//
// DENY-ONCE, ALLOW-ON-RETRY (mirrors hooks/otto-payroll.mjs's session
// tracker exactly, per spec §3.1: "modelled directly on it, because it is
// proven and because a second, differently-shaped state file is a second
// thing to get wrong"). The escape hatch is the whole reason the gate is
// tolerable: it interrupts a reflex, it never walls anyone off. No lock file
// for this pass — floor 1a is a single hook, single writer, on a single
// event, the same topology hooks/otto-payroll.mjs already runs without one;
// spec §3.1's `.otto-floors.lock` is for when floor 2 adds a SECOND writer
// (SubagentStop) onto the same ledger, which this build does not do.
//
// FAIL-OPEN IS LOAD-BEARING, NOT A FALLBACK AFTERTHOUGHT. Every failure
// path — a missing/corrupt `.git/HEAD`, an unreadable/corrupt ledger, an
// unwritable config dir, a malformed payload, any unexpected throw — ALLOWS
// the command. A gate that can brick a legitimate `git commit` on one bad
// day is strictly worse than the gap it closes (hooks/otto-payroll.mjs's own
// doctrine, verbatim).
//
// SILENT ON ALLOW: an allowed command (not Bash, not a robot dispatch, not a
// write verb, not main, denied-once already, or any fail-open path) prints
// NOTHING and exits 0. Only a first-sighting commit-to-main deny prints a
// `permissionDecision: "deny"` block.
//
// NO IMPORT of anything but node:fs/path/os/url — hook scripts are invoked
// standalone via `node <file>` and cannot import each other (spec §3.3,
// hooks/otto-trace.mjs:70-73's precedent). No hardcoded agent-name list
// lives here either; scripts/validate.mjs's inverted no-builtin-list scan
// applies to every hooks/*.mjs file for free.

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { isOn } from './otto-mode.mjs';

const LEDGER_FILE = '.otto-floors.json';
// Safety backstops, not tuned budgets — identical constants and identical
// reasoning to otto-payroll.mjs:55-57.
const SESSION_TTL_MS = 48 * 60 * 60 * 1000; // a session older than this is over
const MAX_SESSIONS = 50; // hard cap on tracked sessions, oldest-lastSeen evicted first

const WRITE_VERB = /\bgit\s+(commit|push|merge)\b/;
const MAIN_BRANCH = /^(main|master)$/;

function configDirOf(env, home) {
  return env.CLAUDE_CONFIG_DIR || join(home, '.claude');
}

// -------------------------------------------------------------- the branch read

// In a worktree, `<cwd>/.git` is a FILE (`gitdir: <path to the real gitdir>`),
// not a directory — `<cwd>/.git/HEAD` cannot exist there. Parse the pointer
// and hand back `<gitdir>/HEAD` instead. Pure `readFileSync`/`statSync`, no
// subprocess, no `git` on PATH (spec §2.1, unchanged). Any unparseable or
// unreadable pointer returns `null` — same fail-open discipline as every
// other branch in this file, never a throw.
function worktreeHeadPath(gitFilePath, cwd) {
  const pointer = readFileSync(gitFilePath, 'utf8').trim();
  const m = pointer.match(/^gitdir:\s*(.+)$/);
  if (!m) return null;
  const gitdir = m[1].trim();
  return join(isAbsolute(gitdir) ? gitdir : join(cwd, gitdir), 'HEAD');
}

// Returns the checked-out branch name for a normal checkout (`ref:
// refs/heads/<name>`), or `null` for a detached HEAD (a bare SHA — no `ref:`
// prefix) or any read failure (no `.git`, not a repo, permissions, a
// submodule oddity, a malformed worktree pointer). `null` is always "not
// main."
export function currentBranch(cwd) {
  try {
    const gitPath = join(cwd, '.git');
    const headPath = statSync(gitPath).isFile() ? worktreeHeadPath(gitPath, cwd) : join(gitPath, 'HEAD');
    if (!headPath) return null;
    const head = readFileSync(headPath, 'utf8').trim();
    const m = head.match(/^ref:\s*refs\/heads\/(.+)$/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

export function isMainBranch(name) {
  return typeof name === 'string' && MAIN_BRANCH.test(name);
}

// -------------------------------------------------------------- the deny reason

// Token-budgeted (spec §4.1), verbatim — names the rule, the fix, and the
// escape hatch; never asserts anything is safe. Exported so the negative
// test can assert it exactly, same convention as otto-payroll.mjs's
// denyReason().
export function floor1aReason() {
  return "This commits to `main`. RobotInc never commits to main — feature branches only, and the merge is "
    + "the human's call, not yours. Branch first, or say to the human in one line that this genuinely belongs "
    + 'on main and run it again — the second call goes through.';
}

// -------------------------------------------------------------- escape-hatch ledger

// Prune any session older than the TTL, then hard-cap at the most-recently-
// touched MAX_SESSIONS. Both are safety backstops, never the normal path —
// identical shape to otto-payroll.mjs's pruneSessions().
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

// A cheap, deterministic, non-cryptographic digest — this key only needs to
// be stable and short (it never leaves the local ledger, and collisions just
// mean two different commands share one escape-hatch slot, which is strictly
// fail-open, never fail-closed).
function hashKey(command) {
  let h = 0;
  for (let i = 0; i < command.length; i++) h = (h * 31 + command.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// Returns 'deny' (first sighting of this key this session — recorded and
// persisted), 'escape' (a second+ sighting — the escape hatch), or
// 'ledger-error' (any read/write/parse failure, or an unwritable config
// dir). A MISSING ledger is not an error — it is an empty object, i.e. this
// is a first sighting. Mirrors otto-payroll.mjs's trackerDecision() exactly.
function deniedOnceDecision(configDir, sessionId, key) {
  const path = join(configDir, LEDGER_FILE);
  const now = Date.now();
  let data = {};
  try {
    if (existsSync(path)) {
      data = JSON.parse(readFileSync(path, 'utf8'));
      if (!data || typeof data !== 'object' || Array.isArray(data)) data = {};
    }
  } catch {
    return 'ledger-error'; // an unreadable/corrupt ledger fails OPEN
  }

  const entry = data[sessionId];
  const denied = entry && Array.isArray(entry.denied) ? entry.denied : [];
  if (denied.includes(key)) return 'escape'; // the escape hatch

  data[sessionId] = { denied: [...denied, key], lastSeen: new Date(now).toISOString() };
  pruneSessions(data, now);
  try {
    if (!existsSync(configDir)) return 'ledger-error'; // no config dir to persist into
    writeFileSync(path, JSON.stringify(data), 'utf8');
  } catch {
    return 'ledger-error'; // can't persist the deny — fail open rather than deny with no record
  }
  return 'deny';
}

// -------------------------------------------------------------- payload parsing

// Any JSON.parse failure on stdin returns `{}` rather than throwing — an
// empty payload flows straight through evaluate()'s own fail-open branches
// (not Bash, no command). Exported so a malformed-JSON proof is a
// deterministic unit assertion rather than a live-process spawn.
export function parsePayload(raw) {
  try {
    const parsed = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

// -------------------------------------------------------------- the gate

// Returns a structured decision so scripts/test-otto-floors.mjs can assert
// it deterministically; the main module translates 'deny' into the
// PreToolUse stdout block and treats everything else as a silent allow. Any
// unexpected throw anywhere in here falls through to the outer fail-open
// ALLOW (spec §4, "every error path, every check: allow").
export function evaluate(payload, opts = {}) {
  try {
    // Only a Bash call carries a shell command worth inspecting.
    if (!payload || payload.tool_name !== 'Bash') return { decision: 'allow', branch: 'not-bash' };

    // Scoping (spec §3.2, S3 DISPROVEN): the main thread cannot be told apart
    // from Otto's own hands via agent_type, so this floor governs ONLY a
    // dispatched robot other than otto-foreman. It never stands in front of
    // the main thread, human or Otto, at all.
    const dispatcher = String(payload.agent_type || '');
    if (!dispatcher.startsWith('robotinc:') || dispatcher === 'robotinc:otto-foreman') {
      return { decision: 'allow', branch: 'foreign-dispatcher' };
    }

    const command = payload.tool_input && payload.tool_input.command;
    if (!command || typeof command !== 'string') return { decision: 'allow', branch: 'no-command' };

    // Cheap regex first (spec §3.3) — the overwhelming majority of Bash calls
    // exit here, before any filesystem read.
    if (!WRITE_VERB.test(command)) return { decision: 'allow', branch: 'not-a-write-verb' };

    const cwd = opts.cwd || payload.cwd || process.cwd();
    const branch = currentBranch(cwd);
    if (!isMainBranch(branch)) return { decision: 'allow', branch: 'not-main' };

    const env = opts.env || process.env;
    const home = opts.home || homedir();
    const configDir = opts.configDir || configDirOf(env, home);
    const sessionId = String(payload.session_id || '');
    const key = `floor1a:${hashKey(command)}`;

    const trackerResult = deniedOnceDecision(configDir, sessionId, key);
    if (trackerResult === 'escape') return { decision: 'allow', branch: 'denied-once' };
    if (trackerResult === 'ledger-error') return { decision: 'allow', branch: 'ledger-error' };
    return { decision: 'deny', floor: '1a', branch: 'commit-to-main', reason: floor1aReason() };
  } catch {
    return { decision: 'allow', branch: 'error' }; // fail-open, no exception in a check ever denies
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
    const payload = parsePayload(readStdin());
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
    // Every allow path prints nothing — a silent exit 0 lets the command through.
  } catch {
    // Fail-open: on ANY unexpected error emit nothing, exactly as if this
    // gate did not exist.
  }
  process.exit(0);
}
