#!/usr/bin/env node
// Otto shift board — the hook that makes sure nothing goes quiet.
//
// THE PROBLEMS THIS FILE CLOSES (v24.0.0):
//   1. A robot dispatched in the background kept working after Otto's turn
//      ended, and nothing told the human who was still out or for how long.
//   2. A dispatch that died left a "working" marker forever.
//   3. `/otto off` mid-session left Otto's prompt loaded; after a resume or a
//      compaction nothing reminded him he was switched off, so he routed again.
//   4. Nobody knew which skills were actually used, so none could be improved
//      or retired on evidence.
//
// ONE script, four events (branching on hook_event_name):
//   Stop                      crew ON  -> a user-visible one-line notice naming
//                             every robot still running (from Claude Code's own
//                             `background_tasks` list) and how long it has been
//                             out; anything past STALL_MIN is flagged. Markers
//                             older than EXPIRE_MIN whose task is gone are
//                             closed out as "did not return".
//   SessionStart              (resume | clear | compact) crew OFF and Otto is
//   UserPromptSubmit          the main agent -> one line of context telling him
//                             he is dormant. Silent in every other case.
//   PostToolUse (Skill)       crew ON  -> append "<ISO> <skill>" to
//                             <config>/otto-skill-usage.log (names only).
//
// VERIFIED LIVE on Claude Code 2.1.357 (docs/spec-right-sized-24.0.0.md §2):
//   - A Stop hook's {"systemMessage": "..."} IS shown to the human
//     ("Stop says: ..."). A SubagentStop hook's is NOT, which is why there is
//     no per-robot "finished" notice here: it would be a line nobody sees.
//   - The Stop payload carries background_tasks: [{id, type, status,
//     description, agent_type}], and main-session payloads carry agent_type
//     when a main agent is set.
//
// FAIL-SAFE, same footing as every hook here: any error -> silent exit 0.
// Nothing in this file is load-bearing; the completion contract lives in
// Otto's prompt and this is its mechanical backstop.

import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { isOn } from './otto-mode.mjs';
import { DORMANT_LINE, configDirOf } from './otto-mode.mjs';
import { ROBOTS, pendingDir, sanitizeAgentId, run as runState } from './otto-state.mjs';

export const STALL_MIN = 15;   // out this long -> "may be stuck"
export const EXPIRE_MIN = 90;  // marker this old with no live task -> "did not return"
export const USAGE_LOG = 'otto-skill-usage.log';
const USAGE_LOG_MAX = 200_000; // bytes; halve when exceeded
const OTTO_MAIN = /(^|:)otto-foreman$/;

function bare(type) {
  return String(type || '').split(':').pop();
}

function who(agentType) {
  const r = ROBOTS[bare(agentType)];
  return r ? `${r[0]} ${r[1]} (${r[2]})` : bare(agentType) || 'a helper';
}

function readMarker(dir, id) {
  try {
    return JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8'));
  } catch {
    return null;
  }
}

function minutesSince(iso, now) {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 60000)) : null;
}

// -> the notice text, or null when nobody is out.
export function stopNotice(payload, opts = {}) {
  const env = opts.env || process.env;
  const home = opts.home || homedir();
  const now = opts.now || Date.now();
  const dir = pendingDir(env, home);
  const running = (payload.background_tasks || [])
    .filter((t) => t && t.type === 'subagent' && t.status === 'running');

  // Close out dead markers: old, and Claude Code no longer lists the task.
  try {
    const live = new Set(running.map((t) => sanitizeAgentId(t.id)));
    for (const f of existsSync(dir) ? readdirSync(dir) : []) {
      if (!f.endsWith('.json')) continue;
      const id = f.slice(0, -5);
      if (live.has(id)) continue;
      const m = readMarker(dir, id);
      const age = m ? minutesSince(m.ts, now) : minutesSince(statSync(join(dir, f)).mtime.toISOString(), now);
      if (age !== null && age >= EXPIRE_MIN) {
        runState({ hook_event_name: 'SubagentStop', agent_id: id, last_assistant_message: 'did not return' }, { env, home });
      }
    }
  } catch {
    // sweep is best-effort
  }

  if (!running.length) return null;
  const parts = running.slice(0, 6).map((t) => {
    const m = readMarker(dir, sanitizeAgentId(t.id));
    const age = m ? minutesSince(m.ts, now) : null;
    const desc = String(t.description || (m && m.description) || 'working').slice(0, 60);
    const time = age === null ? '' : age >= STALL_MIN ? `, ${age} min — may be stuck` : `, ${age} min`;
    return `${who(t.agent_type)}: ${desc}${time}`;
  });
  const more = running.length > 6 ? ` (+${running.length - 6} more)` : '';
  const stuck = parts.some((p) => p.includes('may be stuck'));
  return `RobotInc — still working in the background: ${parts.join(' · ')}${more}. `
    + (stuck ? 'Ask "check on them" if one looks stuck. ' : '')
    + 'Each result is reported here when it lands.';
}

export function logSkill(payload, opts = {}) {
  const env = opts.env || process.env;
  const home = opts.home || homedir();
  const skill = String(payload.tool_input?.skill || '').replace(/[^A-Za-z0-9:_-]/g, '').slice(0, 80);
  if (!skill) return;
  const dir = configDirOf(env, home);
  const path = join(dir, USAGE_LOG);
  mkdirSync(dir, { recursive: true });
  try {
    if (statSync(path).size > USAGE_LOG_MAX) {
      const lines = readFileSync(path, 'utf8').split('\n');
      writeFileSync(path, lines.slice(Math.floor(lines.length / 2)).join('\n'));
    }
  } catch {
    // no log yet
  }
  appendFileSync(path, `${new Date(opts.now || Date.now()).toISOString()} ${skill}\n`);
}

// Returns the text to print on stdout (or '' for nothing).
export function run(payload, opts = {}) {
  const on = opts.on;
  const ev = payload.hook_event_name;
  if (ev === 'SessionStart' || ev === 'UserPromptSubmit') {
    // Only the mismatch state speaks: switched off, yet Otto's prompt is loaded.
    if (!on && OTTO_MAIN.test(String(payload.agent_type || ''))) return DORMANT_LINE;
    return '';
  }
  if (!on) return '';
  if (ev === 'Stop') {
    const msg = stopNotice(payload, opts);
    return msg ? JSON.stringify({ systemMessage: msg }) : '';
  }
  if (ev === 'PostToolUse' && payload.tool_name === 'Skill') {
    logSkill(payload, opts);
  }
  return '';
}

function isMainModule() {
  return process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isMainModule()) {
  try {
    const payload = JSON.parse(readFileSync(0, 'utf8') || '{}');
    // On/off switch (hooks/otto-mode.mjs). Unlike every other hook, OFF is not
    // an unconditional exit here: the dormant reminder is the one thing that
    // must speak while the crew is off.
    const on = isOn(payload.cwd || process.cwd());
    const out = run(payload, { on });
    if (out) console.log(out);
  } catch {
    // fail soft, always
  }
  process.exit(0);
}
