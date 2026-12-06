#!/usr/bin/env node
// Negative test matrix for the payroll rule (v22.14.0) —
// hooks/otto-payroll.mjs and the inverted no-name-list gate. N1–N10 from
// docs/spec-payroll-rule-22.14.0.md §12. Real filesystem I/O against scratch
// temp directories; no mocking, no framework, no dependency.
//
//   node scripts/test-otto-payroll.mjs
//
// N11 (the live end-to-end capture) is deliberately NOT here: it needs a live
// interactive Claude Code session and is Glitchtrap's blocking release gate
// (TASKS.md Phase 4), not a build-time unit test.
//
// N7's honest limit, stated so nobody reads more into it: the department-
// retirement cross-check that stops a `deny` proposal for a name the user owns
// lives entirely in a model's judgment when composing its reply — no file, no
// hook. N7 here tests the HOOK-LEVEL fact that underpins it (a user-owned name
// is on the payroll, so the gate itself never denies it); the model-side
// deny-proposal behaviour is prompt-only and cannot be made deterministic. See
// spec §12's N7 note. Do not report N7 as "enforced" — it is tested, weaker.

import {
  mkdtempSync,
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { onPayroll, evaluate, denyReason } from '../hooks/otto-payroll.mjs';
import { detectBuiltinNameList } from './no-builtin-list.mjs';

// These suites exercise the crew-ON behaviour; the on/off switch has its own
// suite (scripts/test-otto-mode.mjs). Spawned hooks inherit this.
process.env.ROBOTINC_MODE = 'on';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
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

// A scratch <config> dir plus a scratch project cwd whose .claude dir exists —
// mirrors a real dispatch (a project with a .claude dir, a config dir elsewhere).
function freshConfig() {
  const configDir = mkdtempSync(join(tmpdir(), 'otto-payroll-config-'));
  const cwd = mkdtempSync(join(tmpdir(), 'otto-payroll-cwd-'));
  mkdirSync(join(cwd, '.claude'), { recursive: true });
  scratchDirs.push(configDir, cwd);
  return { configDir, cwd };
}

// A real PreToolUse(Agent) payload shape (docs/hook-events.md): tool_name is
// "Agent" (not "Task"), agent_type is the DISPATCHER (Otto), subagent_type is
// the target being dispatched.
function payrollPayload({ subagentType, dispatcher = 'robotinc:otto-foreman', sessionId = 'sess', cwd, toolName = 'Agent', permissionMode }) {
  return {
    tool_name: toolName,
    agent_type: dispatcher,
    session_id: sessionId,
    permission_mode: permissionMode,
    tool_input: { subagent_type: subagentType, description: 'a task', prompt: 'the task body' },
    cwd,
  };
}

function plantAgent(configDir, id, level = 'config', cwd) {
  const dir = level === 'config' ? join(configDir, 'agents') : join(cwd, '.claude', 'agents');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${id}.md`), `# ${id}\n`);
}

function plantOrg(configDir, obj) {
  writeFileSync(join(configDir, 'otto-org.json'), JSON.stringify(obj, null, 2));
}

const seenPath = (configDir) => join(configDir, '.otto-payroll-seen.json');
const unownedPath = (configDir) => join(configDir, 'otto-unowned.log');

function readUnowned(configDir) {
  if (!existsSync(unownedPath(configDir))) return [];
  return readFileSync(unownedPath(configDir), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));
}

// ---------------------------------------------------------------- N1

record('N1: dispatch robotinc:vector-architect -> allow, on-payroll, nothing written', () => {
  const { configDir, cwd } = freshConfig();
  const r = evaluate(payrollPayload({ subagentType: 'robotinc:vector-architect', cwd, sessionId: 'n1' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'on-payroll', `expected allow/on-payroll, got ${JSON.stringify(r)}`);
  assert(!existsSync(seenPath(configDir)), 'N1: no session tracker should be written for an on-payroll dispatch');
  assert(!existsSync(unownedPath(configDir)), 'N1: no sighting log should be written for an on-payroll dispatch');
});

// ---------------------------------------------------------------- N2

record('N2: user\'s own agent (<config>/agents/db-migrator.md) -> allow, never unowned', () => {
  const { configDir, cwd } = freshConfig();
  plantAgent(configDir, 'db-migrator');
  const r = evaluate(payrollPayload({ subagentType: 'db-migrator', cwd, sessionId: 'n2' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'on-payroll', `expected allow/on-payroll, got ${JSON.stringify(r)}`);
  assert(onPayroll('db-migrator', { configDir, cwd }) === true, 'N2: a user\'s own user-level agent must be on the payroll');
  assert(!existsSync(unownedPath(configDir)), 'N2: a user\'s own agent is never a sighting');
});

record('N2b: user\'s own PROJECT-level agent (<cwd>/.claude/agents/) -> on payroll too', () => {
  const { configDir, cwd } = freshConfig();
  plantAgent(configDir, 'proj-tool', 'project', cwd);
  assert(onPayroll('proj-tool', { configDir, cwd }) === true, 'N2b: a project-level agent must be on the payroll');
});

// ---------------------------------------------------------------- N3

record('N3: user shadows a built-in name (<config>/agents/Explore.md) -> allow, NO sighting (branch 2 wins before branch 1/4)', () => {
  const { configDir, cwd } = freshConfig();
  plantAgent(configDir, 'Explore');
  const r = evaluate(payrollPayload({ subagentType: 'Explore', cwd, sessionId: 'n3' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'on-payroll', `expected allow/on-payroll, got ${JSON.stringify(r)}`);
  assert(!existsSync(unownedPath(configDir)), 'N3: a user who holds the name Explore has it on payroll — never logged as a sighting');
});

// ---------------------------------------------------------------- N4 (THE broad-trace failure, in miniature)

record('N4: unowned type dispatched twice in one session -> 1st deny + sighting, 2nd allow (escape hatch), no new sighting', () => {
  const { configDir, cwd } = freshConfig();
  const first = evaluate(payrollPayload({ subagentType: 'Explore', cwd, sessionId: 'n4' }), { configDir, cwd });
  assert(first.decision === 'deny' && first.branch === 'unowned-first', `1st should deny, got ${JSON.stringify(first)}`);
  assert(first.reason === denyReason('Explore'), 'N4: deny reason must be the verbatim spec §4.1 string with the raw type');
  assert(first.reason.includes("is not on RobotInc's payroll"), 'N4: deny reason wording drifted');
  assert(existsSync(seenPath(configDir)), 'N4: first sighting must persist the session tracker');
  let log = readUnowned(configDir);
  assert(log.length === 1 && log[0].type === 'Explore' && log[0].sightings === 1, `N4: sighting log wrong after 1st deny: ${JSON.stringify(log)}`);

  const second = evaluate(payrollPayload({ subagentType: 'Explore', cwd, sessionId: 'n4' }), { configDir, cwd });
  assert(second.decision === 'allow' && second.branch === 'unowned-repeat', `2nd should allow (escape hatch), got ${JSON.stringify(second)}`);
  log = readUnowned(configDir);
  assert(log.length === 1 && log[0].sightings === 1, `N4: branch 4 must not log a second sighting: ${JSON.stringify(log)}`);
});

record('N4b: broad-codebase-trace scenario — Otto dispatches general-purpose, denied then routed on the second call', () => {
  // The exact real failure the feature exists to close (spec §1 / N11), at the
  // unit level: a broad exploratory dispatch of an unowned harness type is
  // denied with the routing reason, then goes through on the retry.
  const { configDir, cwd } = freshConfig();
  const p = () => payrollPayload({ subagentType: 'general-purpose', cwd, sessionId: 'trace' });
  const denyR = evaluate(p(), { configDir, cwd });
  assert(denyR.decision === 'deny' && denyR.reason.includes('Route this to the department that owns it'), `broad-trace should deny with routing guidance, got ${JSON.stringify(denyR)}`);
  const allowR = evaluate(p(), { configDir, cwd });
  assert(allowR.decision === 'allow', 'broad-trace second attempt must go through');
});

// ---------------------------------------------------------------- N5

record('N5: dispatcher agent_type = general-purpose (not robotinc:*) -> no interference, no writes', () => {
  const { configDir, cwd } = freshConfig();
  const r = evaluate(payrollPayload({ subagentType: 'Explore', dispatcher: 'general-purpose', cwd, sessionId: 'n5' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'foreign-dispatcher', `expected allow/foreign-dispatcher, got ${JSON.stringify(r)}`);
  assert(!existsSync(seenPath(configDir)) && !existsSync(unownedPath(configDir)), 'N5: a foreign dispatcher must trigger zero writes — the gate never stands in front of it');
});

// ---------------------------------------------------------------- N6

record('N6: <config>/agents unreadable (a readdir error) -> fail-open, allow', () => {
  const { configDir, cwd } = freshConfig();
  // Force a real readdir error: put a FILE where the agents/ dir is expected,
  // so readdirSync throws ENOTDIR (cross-platform, no chmod needed).
  writeFileSync(join(configDir, 'agents'), 'not a directory');
  const r = evaluate(payrollPayload({ subagentType: 'Explore', cwd, sessionId: 'n6' }), { configDir, cwd });
  assert(r.decision === 'allow', `N6: a readdir error must fail OPEN (allow), got ${JSON.stringify(r)}`);
  assert(onPayroll('Explore', { configDir, cwd }) === true, 'N6: onPayroll fails open to true on a readdir error');
});

// ---------------------------------------------------------------- N7

record('N7: <config>/agents/plan.md planted -> a user-owned name is on the payroll, so the gate never denies it (the model-side deny-proposal cross-check is prompt-only, not tested here)', () => {
  const { configDir, cwd } = freshConfig();
  plantAgent(configDir, 'plan');
  assert(onPayroll('plan', { configDir, cwd }) === true, 'N7: a name the user owns must be on the payroll');
  const r = evaluate(payrollPayload({ subagentType: 'plan', cwd, sessionId: 'n7' }), { configDir, cwd });
  assert(r.decision === 'allow' && r.branch === 'on-payroll', `N7: an owned name must never be denied by the gate, got ${JSON.stringify(r)}`);
  // NOTE: the department-retirement cross-check that stops a `deny` PROPOSAL for
  // this name lives in a model's reply, not in this hook — it cannot be made
  // deterministic and is a negative test against model behaviour (spec §12).
});

// ---------------------------------------------------------------- N8

record('N8: plan mode on -> unaffected (the gate ignores permission_mode entirely)', () => {
  const { configDir, cwd } = freshConfig();
  // On-payroll dispatch under plan mode still allows...
  const onPay = evaluate(payrollPayload({ subagentType: 'robotinc:vector-architect', cwd, sessionId: 'n8a', permissionMode: 'plan' }), { configDir, cwd });
  assert(onPay.decision === 'allow' && onPay.branch === 'on-payroll', `N8: plan mode must not change an on-payroll allow, got ${JSON.stringify(onPay)}`);
  // ...and an unowned dispatch under plan mode still denies-first, exactly as
  // without plan mode — the gate never reads permission_mode.
  const unowned = evaluate(payrollPayload({ subagentType: 'Explore', cwd, sessionId: 'n8b', permissionMode: 'plan' }), { configDir, cwd });
  assert(unowned.decision === 'deny' && unowned.branch === 'unowned-first', `N8: plan mode must not change the unowned deny, got ${JSON.stringify(unowned)}`);
});

// ---------------------------------------------------------------- filed-in-otto-org.json (branch 4) — resolution #1

record('branch 4: a filed BUILTIN is on the payroll ONLY with verb "prefer" — ignore/unset stay unowned', () => {
  const { configDir, cwd } = freshConfig();
  // A built-in filed but NOT preferred (verb "ignore") stays unowned.
  plantOrg(configDir, { assets: [{ id: 'Explore', kind: 'builtin', verb: 'ignore' }] });
  assert(onPayroll('Explore', { configDir, cwd }) === false, 'a filed builtin with verb "ignore" must stay OFF the payroll');
  // The unset default (no verb) also stays unowned.
  plantOrg(configDir, { assets: [{ id: 'Explore', kind: 'builtin' }] });
  assert(onPayroll('Explore', { configDir, cwd }) === false, 'a filed builtin with no verb must stay OFF the payroll');
  // Only an explicit "prefer" opens the door.
  plantOrg(configDir, { assets: [{ id: 'Explore', kind: 'builtin', verb: 'prefer' }] });
  assert(onPayroll('Explore', { configDir, cwd }) === true, 'a filed builtin with verb "prefer" must be ON the payroll');
});

record('branch 4: a filed REAL agent (no local file, marketplace-installed) counts at ANY verb', () => {
  const { configDir, cwd } = freshConfig();
  plantOrg(configDir, { assets: [{ id: 'claude-code-guide', kind: 'agent', verb: 'peer' }] });
  assert(onPayroll('claude-code-guide', { configDir, cwd }) === true, 'a filed real agent must be on the payroll at verb "peer"');
  plantOrg(configDir, { assets: [{ id: 'claude-code-guide', kind: 'agent', verb: 'ignore' }] });
  assert(onPayroll('claude-code-guide', { configDir, cwd }) === true, 'a filed real agent counts even at verb "ignore" — being filed is what "hired" means');
});

record('branch 4: a corrupt otto-org.json fails OPEN (on payroll), never denies', () => {
  const { configDir, cwd } = freshConfig();
  writeFileSync(join(configDir, 'otto-org.json'), '{ not valid json');
  assert(onPayroll('anything', { configDir, cwd }) === true, 'a corrupt personnel file must fail open, not deny');
});

// ---------------------------------------------------------------- N9

record('N9: the inverted no-name-list gate passes on the clean tree, fails on a re-added BUILTINS list', () => {
  // Clean-build direction: no shipped hooks/*.mjs carries a hardcoded built-in
  // name list.
  const hookFiles = readdirSync(join(REPO, 'hooks')).filter((f) => f.endsWith('.mjs'));
  for (const f of hookFiles) {
    const src = readFileSync(join(REPO, 'hooks', f), 'utf8');
    assert(!detectBuiltinNameList(src), `N9: hooks/${f} unexpectedly looks like it carries a built-in name list`);
  }
  // Re-add direction: a revived BUILTINS list (any of the telltale forms) trips it.
  assert(detectBuiltinNameList("const BUILTINS = new Set(['Explore', 'general-purpose', 'Plan'])"), 'N9: a re-added `const BUILTINS = new Set([...])` must trip the gate');
  assert(detectBuiltinNameList("export const BUILT_INS = ['Explore']"), 'N9: a re-added BUILT_INS array must trip the gate');
  assert(detectBuiltinNameList("HARNESS_AGENTS = new Set(['general-purpose'])"), 'N9: a re-added HARNESS_AGENTS set must trip the gate');
  // And it does NOT false-positive on our own legit lists (ROBOTS, STOCK_AGENT_IDS).
  assert(!detectBuiltinNameList("const ROBOTS = { 'bitforge-engineer': ['🔩','Bitforge','Engineer'] }"), 'N9: the ROBOTS map must not trip the gate');
  assert(!detectBuiltinNameList("export const STOCK_AGENT_IDS = new Set(['bitforge-engineer', 'vector-architect'])"), 'N9: STOCK_AGENT_IDS must not trip the gate');
});

// ---------------------------------------------------------------- fail-open sanity: a thrown-shape payload never denies

record('fail-open: a malformed payload (no tool_input) never denies', () => {
  const { configDir, cwd } = freshConfig();
  const r = evaluate({ tool_name: 'Agent', agent_type: 'robotinc:otto-foreman' }, { configDir, cwd });
  assert(r.decision === 'allow', `a payload with no subagent_type must allow, got ${JSON.stringify(r)}`);
});

// ---------------------------------------------------------------- N10 (full regression, subprocess sweep)

function runScript(script) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(REPO, 'scripts', script)], { stdio: 'ignore' });
    child.on('exit', (code) => resolve(code));
    child.on('error', () => resolve(1));
  });
}

async function testFullRegression() {
  const suites = ['validate.mjs', 'test-otto-facts.mjs', 'test-otto-state.mjs', 'test-otto-goal.mjs'];
  for (const s of suites) {
    const code = await runScript(s);
    assert(code === 0, `N10: ${s} exited ${code} (expected 0) — full regression is not green`);
  }
}

// ---------------------------------------------------------------- run

async function main() {
  try {
    await testFullRegression();
    results.push({ name: 'N10: full regression (validate + test-otto-facts + test-otto-state + test-otto-goal) all green', pass: true });
  } catch (e) {
    results.push({ name: 'N10: full regression (validate + test-otto-facts + test-otto-state + test-otto-goal) all green', pass: false, detail: e.message });
  }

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
