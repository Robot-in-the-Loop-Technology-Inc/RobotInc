#!/usr/bin/env node
// The validator assertion (v22.15.0) — a standalone, hand-runnable check that
// no row in a real otto-ledger.log claims a duration_ms more than
// LEDGER_ANOMALY_FACTOR times the wall-clock gap to the row before it.
// Read-only, never rewrites the log (it is append-only; see hooks/otto-
// trace.mjs's "LEDGER LINE FORMAT" comment) — this tool NAMES corrupt rows,
// it does not touch them.
//
// Deliberately NOT wired into scripts/validate.mjs's automated sweep: that
// script validates the shipped PLUGIN TREE and must stay green on a fresh
// clone with no ledger file at all. A real, lived-in ledger will have
// history predating this fix (append-only, never rewritten — see hooks/
// otto-trace.mjs), so pointing this at one is a genuinely one-time-red act
// by design, not a regression. Run it by hand:
//
//   node scripts/audit-ledger-durations.mjs [path-to-otto-ledger.log]
//
// With no argument, reads $CLAUDE_CONFIG_DIR/otto-ledger.log (or
// ~/.claude/otto-ledger.log). Exits 1 and names every anomalous row if any
// are found; exits 0 silently otherwise.

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { parseLedgerLine, findLedgerAnomalies, describeLedgerAnomaly, LEDGER_ANOMALY_FACTOR } from '../viewer/server.mjs';

function defaultLedgerPath() {
  const configDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
  return join(configDir, 'otto-ledger.log');
}

// Exported so the test suite can call this without spawning a subprocess for
// every case; the CLI entry point below is a thin wrapper around it.
export function auditLedgerFile(path) {
  if (!existsSync(path)) {
    return { ok: true, checked: 0, anomalies: [], note: `no ledger at ${path} — nothing to check` };
  }
  const lines = readFileSync(path, 'utf8').split(/\r?\n/).filter(Boolean);
  const rows = lines.map(parseLedgerLine).filter(Boolean);
  const anomalies = findLedgerAnomalies(rows);
  return { ok: anomalies.length === 0, checked: rows.length, anomalies };
}

function isMainModule() {
  return process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isMainModule()) {
  const path = process.argv[2] || defaultLedgerPath();
  const result = auditLedgerFile(path);
  console.log(`checked ${result.checked} row(s) in ${path} (factor=${LEDGER_ANOMALY_FACTOR})`);
  if (result.note) console.log(result.note);
  if (!result.ok) {
    console.log(`\n${result.anomalies.length} anomalous row(s):`);
    for (const a of result.anomalies) console.log(`  ✗ ${describeLedgerAnomaly(a)}`);
    process.exit(1);
  }
  console.log('clean — no row exceeds the factor.');
  process.exit(0);
}
