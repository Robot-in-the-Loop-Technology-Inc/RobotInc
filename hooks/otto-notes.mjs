#!/usr/bin/env node
// Otto notes cap — keeps what the crew remembers small, mechanically.
//
// WHY THIS EXISTS (v24.0.0): shop notes and minuted decisions are read back
// into briefs, so every saved line is paid for again each time it is read. The
// `shop-notes` skill states hard limits, but a limit that lives only in a
// prompt is a habit, and a memory file that grows a line a week becomes the
// "mile-long list" that quietly eats a session. This hook is the enforcement.
//
// WHAT IT DOES: a PreToolUse hook on Write and Edit. If the target is one of
// the crew's memory files and the write would leave it over its limit WITHOUT
// making it smaller, the write is denied with a plain reason telling the
// writer to replace the weakest line in the same edit. It never trims a file
// itself: dropping a person's note is their decision, never a hook's.
//
//   <config>/otto-lessons/<robot>.md   10 notes, 1,500 characters
//   ./.claude/otto-lessons.md          10 notes, 1,500 characters
//   ./.claude/otto-decisions.md         8 decisions
//
// A write that SHRINKS an over-limit file is always allowed, so pruning a file
// that was already too big (edited by hand, or written before this hook) works
// one line at a time.
//
// HONEST LIMITS: it sees Write and Edit only. A shell append (`echo >> file`)
// or a hand edit is not seen; the next Write or Edit to that file is then held
// to the limit. Crew off -> no opinion. Any error -> silent allow (fail-open),
// the same footing as every other hook here.

import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isOn } from './otto-mode.mjs';

export const NOTE_CAP = 10;
export const NOTE_CHARS = 1500;
export const DECISION_CAP = 8;

// Which memory file is this, if any?
export function kindOf(filePath) {
  if (!filePath) return null;
  const name = basename(filePath);
  const parent = basename(dirname(filePath));
  if (name === 'otto-decisions.md' && parent === '.claude') return 'decisions';
  if (name === 'otto-lessons.md' && parent === '.claude') return 'notes';
  if (parent === 'otto-lessons' && name.endsWith('.md')) return 'notes';
  return null;
}

// A note is a top-level "- " line; a decision is a line that starts with a date.
export function countEntries(kind, text) {
  const re = kind === 'decisions' ? /^\d{4}-\d{2}-\d{2}\b/ : /^- /;
  return String(text || '').split('\n').filter((l) => re.test(l)).length;
}

// The file's content after the tool call, or null if it cannot be worked out.
export function resultingContent(toolName, input, before) {
  if (toolName === 'Write') return typeof input.content === 'string' ? input.content : null;
  if (toolName === 'Edit') {
    if (typeof input.old_string !== 'string' || typeof input.new_string !== 'string') return null;
    if (before === null || !before.includes(input.old_string)) return null; // the tool itself will reject it
    return input.replace_all
      ? before.split(input.old_string).join(input.new_string)
      : before.replace(input.old_string, () => input.new_string);
  }
  return null;
}

function reason(kind, entries, chars) {
  if (kind === 'decisions') {
    return `RobotInc: this project's decisions file is at its limit (${DECISION_CAP}); this write would leave ${entries}. `
      + 'Replace a line in the same edit instead of adding one: first a decision whose "revisit if" has come true, '
      + 'then one a newer decision supersedes, then the oldest. Tell the human which line left.';
  }
  const why = entries > NOTE_CAP
    ? `${entries} notes (limit ${NOTE_CAP})`
    : `${chars} characters (limit ${NOTE_CHARS})`;
  return `RobotInc: this shop-notes file would be over its limit: ${why}. `
    + 'Replace the weakest note in the same edit instead of adding one (lowest confidence, then oldest), '
    + 'or shorten the note. Tell the human which note left.';
}

export function evaluate(payload, opts = {}) {
  try {
    const toolName = payload && payload.tool_name;
    if (toolName !== 'Write' && toolName !== 'Edit') return { decision: 'allow', branch: 'other-tool' };
    const input = (payload && payload.tool_input) || {};
    const raw = input.file_path;
    if (!raw) return { decision: 'allow', branch: 'no-path' };
    const filePath = resolve(payload.cwd || process.cwd(), raw);
    const kind = kindOf(filePath);
    if (!kind) return { decision: 'allow', branch: 'not-memory' };

    const read = opts.readFile || ((p) => (existsSync(p) ? readFileSync(p, 'utf8') : null));
    const before = read(filePath);
    const after = resultingContent(toolName, input, before);
    if (after === null) return { decision: 'allow', branch: 'unknown-result' };

    const beforeEntries = countEntries(kind, before);
    const afterEntries = countEntries(kind, after);
    const beforeChars = (before || '').length;
    const afterChars = after.length;
    const cap = kind === 'decisions' ? DECISION_CAP : NOTE_CAP;

    const tooMany = afterEntries > cap && afterEntries >= beforeEntries;
    const tooLong = kind === 'notes' && afterChars > NOTE_CHARS && afterChars >= beforeChars;
    if (tooMany && afterEntries === beforeEntries && afterChars < beforeChars) {
      return { decision: 'allow', branch: 'shortening' }; // same count, less text: a step toward the limit
    }
    if (tooMany || tooLong) {
      return { decision: 'deny', branch: tooMany ? 'too-many' : 'too-long', kind, reason: reason(kind, afterEntries, afterChars) };
    }
    return { decision: 'allow', branch: 'within-limit' };
  } catch {
    return { decision: 'allow', branch: 'error' }; // fail-open
  }
}

function isMainModule() {
  return process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isMainModule()) {
  try {
    let raw = '';
    try { raw = readFileSync(0, 'utf8'); } catch { raw = ''; }
    const payload = JSON.parse(raw || '{}');
    if (!isOn(payload.cwd || process.cwd())) process.exit(0);
    const result = evaluate(payload);
    if (result.decision === 'deny') {
      console.log(JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason: result.reason,
        },
      }));
    }
  } catch {
    // fail-open: print nothing
  }
  process.exit(0);
}
