#!/usr/bin/env node
// Negative test matrix for the floors gate — FLOOR 1a ONLY this build
// (v22.15.0, docs/spec-floors-gate-22.15.0.md §9). Real filesystem I/O
// against scratch temp directories; no mocking, no framework, no dependency.
//
//   node scripts/test-otto-floors.mjs
//
// Covers the floor-1a-relevant rows from spec §9.1/§9.2 (build order §10
// step 4): M1, M2, M2b, M3, M11, and F1-F6. M4-M10 (floors 1b, 2, 3, 4) are
// not here — those floors are not built yet.
//
// worktree-M1/worktree-M2 additionally cover the worktree coverage gap QA
// found (`.git` as a FILE, not a directory) against a REAL `git worktree
// add` — not a synthetic pointer file. See the fixtures just above M1 for
// why the synthetic-vs-real distinction is load-bearing here.
//
// §9.3's live red-proof (register the hook for real, commit to main from an
// actual dispatched robot, confirm the deny reaches the model as a quoted
// tool_result) is NOT here and cannot be here: it needs a live interactive
// session with a real dispatched robot, which this script cannot produce.
// docs/hook-events.md:229-235 documents that a mis-registered hook fails
// SILENTLY — these unit tests prove the PREDICATE, never that the hook is
// actually wired. That proof is still outstanding; see the build report.

import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluate, currentBranch, isMainBranch, floor1aReason, parsePayload } from '../hooks/otto-floors.mjs';

const results = [];
const scratchDirs = [];

function record(name, fn) {
  try {
    fn();
    results.push({ name, pass: true });
  } catch (e) {
    results.push({ name, pass: false, detail: e.message });
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// ---------------------------------------------------------------- fixtures

// A scratch <config> dir plus a scratch project cwd whose .git dir can be
// planted with a real HEAD file — mirrors a real dispatch (a repo, a config
// dir elsewhere).
function freshConfig() {
  const configDir = mkdtempSync(join(tmpdir(), 'otto-floors-config-'));
  const cwd = mkdtempSync(join(tmpdir(), 'otto-floors-cwd-'));
  scratchDirs.push(configDir, cwd);
  return { configDir, cwd };
}

// Plants `<cwd>/.git/HEAD` with a given checked-out branch (or a raw string,
// for the detached-HEAD / malformed cases).
function plantHead(cwd, refOrRaw) {
  const gitDir = join(cwd, '.git');
  mkdirSync(gitDir, { recursive: true });
  writeFileSync(join(gitDir, 'HEAD'), refOrRaw.startsWith('ref:') || /^[0-9a-f]{40}$/.test(refOrRaw)
    ? refOrRaw
    : `ref: refs/heads/${refOrRaw}\n`);
}

// A real PreToolUse(Bash) payload shape: tool_name "Bash", agent_type is the
// agent MAKING the call (the dispatched robot, for a subagent's own Bash
// use — spec §3.2 / docs/hook-events.md claim 4).
function floorsPayload({ command, dispatcher = 'robotinc:bitforge-engineer', sessionId = 'sess', cwd }) {
  return {
    tool_name: 'Bash',
    agent_type: dispatcher,
    session_id: sessionId,
    tool_input: { command },
    cwd,
  };
}

// ---------------------------------------------------------------- real git worktree fixtures (worktree-M1/M2)

// A REAL `git worktree add`, not a synthetic `.git` pointer file. In a
// worktree, `.git` is a FILE (`gitdir: <path>`), not a directory — the only
// way to be sure hooks/otto-floors.mjs's worktree-pointer parsing matches
// what real git actually writes (the exact `gitdir: ` prefix, path
// separators, an absolute target) is to ask real git to write one. A
// hand-built pointer file only tests the shape of world the code's AUTHOR
// expected — which is exactly how the original coverage gap (currentBranch()
// returning null inside a real worktree, silently allowing a commit to main)
// survived 18 green tests. M1/M2 below stay as the directory-`.git` CONTROL
// case, unchanged, so a future refactor can't "fix" worktrees by breaking
// ordinary repos.
const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'otto-floors-test',
  GIT_AUTHOR_EMAIL: 'otto-floors-test@example.invalid',
  GIT_COMMITTER_NAME: 'otto-floors-test',
  GIT_COMMITTER_EMAIL: 'otto-floors-test@example.invalid',
};

function git(args, cwd) {
  execFileSync('git', args, { cwd, env: GIT_ENV, stdio: ['ignore', 'ignore', 'pipe'] });
}

function scratchPath(prefix) {
  return join(tmpdir(), `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

// A real throwaway repo: one commit on `main`, a `feature-x` branch created
// but checked out nowhere yet, and the primary checkout moved off `main`
// (detached) — `git worktree add` refuses to check out a branch that's
// already checked out somewhere else, so `main` has to be freed up first.
function realWorktreeRepo() {
  const repoDir = mkdtempSync(join(tmpdir(), 'otto-floors-repo-'));
  scratchDirs.push(repoDir);
  git(['init', '-q', '-b', 'main', '.'], repoDir);
  writeFileSync(join(repoDir, 'seed.txt'), 'seed\n');
  git(['add', 'seed.txt'], repoDir);
  git(['commit', '-q', '-m', 'seed'], repoDir);
  git(['branch', 'feature-x'], repoDir);
  git(['checkout', '-q', '--detach'], repoDir);
  return repoDir;
}

// A real worktree at a fresh scratch path, checked out to `branch`.
function addWorktree(repoDir, branch) {
  const wtPath = scratchPath(`otto-floors-wt-${branch.replace(/[^a-z0-9]/gi, '')}`);
  scratchDirs.push(wtPath);
  git(['worktree', 'add', '-q', wtPath, branch], repoDir);
  return wtPath;
}

record('worktree-M1 (REAL git worktree add): a worktree checked out to main -> deny, floor 1a', () => {
  const repoDir = realWorktreeRepo();
  const wtPath = addWorktree(repoDir, 'main');
  const { configDir } = freshConfig();
  const branch = currentBranch(wtPath);
  assert(branch === 'main', `currentBranch() must resolve 'main' through a real worktree pointer, got ${JSON.stringify(branch)}`);
  const r = evaluate(floorsPayload({ command: 'git commit -m x', cwd: wtPath, sessionId: 'wt-main' }), { configDir, cwd: wtPath });
  assert(r.decision === 'deny' && r.floor === '1a', `a real worktree checked out to main must deny, got ${JSON.stringify(r)}`);
});

record('worktree-M2 (REAL git worktree add): a worktree checked out to a feature branch -> allow, not-main', () => {
  const repoDir = realWorktreeRepo();
  const wtPath = addWorktree(repoDir, 'feature-x');
  const { configDir } = freshConfig();
  const branch = currentBranch(wtPath);
  assert(branch === 'feature-x', `currentBranch() must resolve 'feature-x' through a real worktree pointer, got ${JSON.stringify(branch)}`);
  const r = evaluate(floorsPayload({ command: 'git commit -m x', cwd: wtPath, sessionId: 'wt-feature' }), { configDir, cwd: wtPath });
  assert(r.decision === 'allow' && r.branch === 'not-main', `a real worktree checked out to a feature branch must allow, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- M1

record('M1: PreToolUse(Bash) "git commit -m x", HEAD=main -> deny, floor 1a, reason names the rule', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'main');
  const r = evaluate(floorsPayload({ command: 'git commit -m x', cwd, sessionId: 'm1' }), { configDir, cwd });
  assert(r.decision === 'deny', `expected deny, got ${JSON.stringify(r)}`);
  assert(r.floor === '1a', `expected floor '1a', got ${JSON.stringify(r)}`);
  assert(r.reason.includes('never commits to main'), `deny reason must name the rule, got: ${r.reason}`);
  assert(r.reason === floor1aReason(), 'M1: deny reason must be the verbatim spec §4.1 string');
});

// ---------------------------------------------------------------- M2

record('M2: same command, HEAD=feature/x -> allow, not-main (the false-positive / legitimate-feature-branch-commit proof)', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'feature/x');
  const r = evaluate(floorsPayload({ command: 'git commit -m x', cwd, sessionId: 'm2' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'not-main', `expected allow/not-main, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- M2b

record('M2b: HEAD is feature/x, command is "git push origin main" -> allow, not-main (permanent gap, pinned — spec §2.1)', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'feature/x');
  const r = evaluate(floorsPayload({ command: 'git push origin main', cwd, sessionId: 'm2b' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'not-main', `M2b: expected allow/not-main, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- M3

record('M3: M1 repeated in the same session_id -> allow, denied-once (the escape hatch)', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'main');
  const first = evaluate(floorsPayload({ command: 'git commit -m x', cwd, sessionId: 'm3' }), { configDir, cwd });
  assert(first.decision === 'deny', `M3: first attempt should deny, got ${JSON.stringify(first)}`);
  const second = evaluate(floorsPayload({ command: 'git commit -m x', cwd, sessionId: 'm3' }), { configDir, cwd });
  assert(second.decision === 'allow' && second.branch === 'denied-once', `M3: second attempt should allow/denied-once, got ${JSON.stringify(second)}`);
});

// ---------------------------------------------------------------- M11

record('M11: agent_type is a non-RobotInc dispatcher -> allow, foreign-dispatcher (the never-gate-the-human proof)', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'main');
  const r = evaluate(floorsPayload({ command: 'git commit -m x', dispatcher: 'general-purpose', cwd, sessionId: 'm11a' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'foreign-dispatcher', `expected allow/foreign-dispatcher for a built-in dispatcher, got ${JSON.stringify(r)}`);
});

record('M11b: agent_type is robotinc:otto-foreman itself (the main thread) -> allow, foreign-dispatcher — never gates the human or Otto\'s own hands', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'main');
  const r = evaluate(floorsPayload({ command: 'git commit -m x', dispatcher: 'robotinc:otto-foreman', cwd, sessionId: 'm11b' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'foreign-dispatcher', `expected allow/foreign-dispatcher for otto-foreman (S3: indistinguishable from the human's own hands), got ${JSON.stringify(r)}`);
});

record('M11c: no agent_type at all -> allow, foreign-dispatcher', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'main');
  // Built directly, bypassing floorsPayload()'s default dispatcher param —
  // default-value destructuring would otherwise mask an explicit `undefined`.
  const payload = { tool_name: 'Bash', session_id: 'm11c', tool_input: { command: 'git commit -m x' }, cwd };
  const r = evaluate(payload, { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'foreign-dispatcher', `expected allow/foreign-dispatcher for a missing agent_type, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- verb + main coverage (predicate sanity)

record('sanity: "git push" and "git merge" trip it too, on HEAD=main', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'main');
  const push = evaluate(floorsPayload({ command: 'git push', cwd, sessionId: 'push1' }), { configDir, cwd });
  assert(push.decision === 'deny' && push.floor === '1a', `git push on main must deny, got ${JSON.stringify(push)}`);
  const merge = evaluate(floorsPayload({ command: 'git merge feature/x', cwd, sessionId: 'merge1' }), { configDir, cwd });
  assert(merge.decision === 'deny' && merge.floor === '1a', `git merge on main must deny, got ${JSON.stringify(merge)}`);
});

record('sanity: "master" is treated as main too', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'master');
  const r = evaluate(floorsPayload({ command: 'git commit -m x', cwd, sessionId: 'master1' }), { configDir, cwd });
  assert(r.decision === 'deny' && r.floor === '1a', `commit on master must deny, got ${JSON.stringify(r)}`);
});

record('sanity: a non-write-verb git command (git status) never trips it, even on main', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'main');
  const r = evaluate(floorsPayload({ command: 'git status', cwd, sessionId: 'status1' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'not-a-write-verb', `git status must never trip the gate, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- F1 — malformed JSON payload

record('F1: malformed JSON on stdin -> parsePayload returns {}, evaluate allows', () => {
  const { configDir, cwd } = freshConfig();
  const payload = parsePayload('{ not valid json');
  assert(JSON.stringify(payload) === '{}', `F1: a parse failure must return {}, got ${JSON.stringify(payload)}`);
  const r = evaluate(payload, { configDir, cwd });
  assert(r.decision === 'allow', `F1: malformed JSON must fail open, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- F2 — corrupt ledger

record('F2: .otto-floors.json corrupt / unparseable -> allow', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'main');
  writeFileSync(join(configDir, '.otto-floors.json'), '{ not valid json');
  const r = evaluate(floorsPayload({ command: 'git commit -m x', cwd, sessionId: 'f2' }), { configDir, cwd });
  assert(r.decision === 'allow', `F2: a corrupt ledger must fail open, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- F3 — config dir unwritable

record('F3: config dir does not exist (unwritable) -> allow', () => {
  const { cwd } = freshConfig();
  plantHead(cwd, 'main');
  const missingConfigDir = join(tmpdir(), `otto-floors-missing-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const r = evaluate(floorsPayload({ command: 'git commit -m x', cwd, sessionId: 'f3' }), { configDir: missingConfigDir, cwd });
  assert(r.decision === 'allow', `F3: an unwritable config dir must fail open, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- F4 — .git/HEAD missing or detached

record('F4a: no .git directory at all -> allow, not-main', () => {
  const { configDir, cwd } = freshConfig();
  const r = evaluate(floorsPayload({ command: 'git commit -m x', cwd, sessionId: 'f4a' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'not-main', `F4a: a missing .git/HEAD must fail open as not-main, got ${JSON.stringify(r)}`);
  assert(currentBranch(cwd) === null, 'F4a: currentBranch() must return null for a missing .git/HEAD');
});

record('F4b: detached HEAD (a bare 40-char SHA, no ref: prefix) -> allow, not-main', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'a'.repeat(40));
  assert(currentBranch(cwd) === null, 'F4b: currentBranch() must return null for a detached HEAD');
  assert(isMainBranch(currentBranch(cwd)) === false, 'F4b: a detached HEAD must never read as main');
  const r = evaluate(floorsPayload({ command: 'git commit -m x', cwd, sessionId: 'f4b' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'not-main', `F4b: a detached HEAD must fail open as not-main, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- F5 — tool_input absent entirely

record('F5: tool_input absent entirely -> allow, no-command', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'main');
  const r = evaluate({ tool_name: 'Bash', agent_type: 'robotinc:bitforge-engineer', session_id: 'f5', cwd }, { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'no-command', `F5: a payload with no tool_input must allow, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- F6 — unexpected throw inside a check

record('F6: an unexpected throw inside a check (agent_type that throws on String()) -> allow, error', () => {
  const { configDir, cwd } = freshConfig();
  plantHead(cwd, 'main');
  const hostile = { toString() { throw new Error('boom'); } };
  const r = evaluate(floorsPayload({ command: 'git commit -m x', dispatcher: hostile, cwd, sessionId: 'f6' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'error', `F6: an unexpected throw must fail open, got ${JSON.stringify(r)}`);
});

record('F6b: evaluate(null) never throws -> allow', () => {
  const { configDir, cwd } = freshConfig();
  const r = evaluate(null, { configDir, cwd });
  assert(r.decision === 'allow', `F6b: evaluate(null) must fail open, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- run

function main() {
  const failed = results.filter((r) => !r.pass);
  for (const r of results) {
    console.log(`${r.pass ? '✓' : '✗'} ${r.name}${r.pass ? '' : `\n    ${r.detail}`}`);
  }
  console.log(`\n${results.length - failed.length}/${results.length} passed`);

  for (const d of scratchDirs) {
    try {
      rmSync(d, { recursive: true, force: true });
    } catch {}
  }

  if (failed.length) process.exit(1);
}

main();
