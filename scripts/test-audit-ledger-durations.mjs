#!/usr/bin/env node
// Test suite for the v22.15.0 validator assertion — viewer/server.mjs's
// findLedgerAnomalies()/describeLedgerAnomaly() (the cross-row duration
// sanity check: no row's duration_ms may exceed LEDGER_ANOMALY_FACTOR times
// the wall-clock gap to the row before it) and scripts/audit-ledger-
// durations.mjs (the standalone CLI that runs it against a real ledger).
// Real filesystem I/O against scratch temp directories; no mocking, no
// framework, no dependency — same convention as every other test-*.mjs here.
//
//   node scripts/test-audit-ledger-durations.mjs

import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findLedgerAnomalies, describeLedgerAnomaly, LEDGER_ANOMALY_FACTOR } from '../viewer/server.mjs';
import { auditLedgerFile } from './audit-ledger-durations.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLI_PATH = join(REPO, 'scripts', 'audit-ledger-durations.mjs');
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

function scratchLedger(lines) {
  const dir = mkdtempSync(join(tmpdir(), 'ledger-audit-'));
  scratchDirs.push(dir);
  const p = join(dir, 'otto-ledger.log');
  writeFileSync(p, lines.join('\n') + '\n', 'utf8');
  return p;
}

// A clean, plausible sequence: each row's duration is well under FACTOR x
// the gap to the row before it.
const CLEAN_ROWS = [
  { ts: '2026-07-22T10:00:00.000Z', durationMs: 90000, robot: 'Sonar' },
  { ts: '2026-07-22T10:05:00.000Z', durationMs: 60000, robot: 'Vector' }, // 300s gap, 60s duration
  { ts: '2026-07-22T10:10:00.000Z', durationMs: 120000, robot: 'Bitforge' }, // 300s gap, 120s duration
];

// ============================================================ findLedgerAnomalies (pure)

record('findLedgerAnomalies: a clean, plausible sequence returns zero anomalies', () => {
  const anomalies = findLedgerAnomalies(CLEAN_ROWS);
  assert(anomalies.length === 0, `expected 0 anomalies, got ${JSON.stringify(anomalies)}`);
});

record('findLedgerAnomalies: a seeded bad row (duration >> factor x gap) is named, exact fields', () => {
  const rows = [
    { ts: '2026-07-22T10:00:00.000Z', durationMs: 60000, robot: 'Sonar' },
    // gap to previous = 60000ms (1 minute). duration = 61 minutes -- 61x the gap.
    { ts: '2026-07-22T10:01:00.000Z', durationMs: 61 * 60 * 1000, robot: 'Vector' },
  ];
  const anomalies = findLedgerAnomalies(rows);
  assert(anomalies.length === 1, `expected exactly 1 anomaly, got ${JSON.stringify(anomalies)}`);
  const a = anomalies[0];
  assert(a.index === 1, `expected index 1, got ${a.index}`);
  assert(a.robot === 'Vector', `expected robot Vector, got ${a.robot}`);
  assert(a.gapMs === 60000, `expected gapMs 60000, got ${a.gapMs}`);
  assert(a.factor === LEDGER_ANOMALY_FACTOR, `expected the default factor, got ${a.factor}`);
});

record('findLedgerAnomalies: a row at EXACTLY factor x the gap is NOT flagged (fencepost — only strictly greater trips it)', () => {
  const rows = [
    { ts: '2026-07-22T10:00:00.000Z', durationMs: 1000, robot: 'A' },
    { ts: '2026-07-22T10:01:00.000Z', durationMs: 60000 * LEDGER_ANOMALY_FACTOR, robot: 'B' }, // exactly 10x the 60000ms gap
  ];
  assert(findLedgerAnomalies(rows).length === 0, 'a row at exactly the factor must not be flagged');
});

record('findLedgerAnomalies: a row one unit OVER factor x the gap IS flagged (fencepost, other side)', () => {
  const rows = [
    { ts: '2026-07-22T10:00:00.000Z', durationMs: 1000, robot: 'A' },
    { ts: '2026-07-22T10:01:00.000Z', durationMs: 60000 * LEDGER_ANOMALY_FACTOR + 1, robot: 'B' },
  ];
  assert(findLedgerAnomalies(rows).length === 1, 'a row one unit past the factor must be flagged');
});

record('findLedgerAnomalies: a row with durationMs: null (the write-time guard already declined it) is NEVER flagged here', () => {
  const rows = [
    { ts: '2026-07-22T10:00:00.000Z', durationMs: 1000, robot: 'A' },
    { ts: '2026-07-22T10:00:01.000Z', durationMs: null, robot: 'B' },
  ];
  assert(findLedgerAnomalies(rows).length === 0, 'a null duration must never be flagged — it already carries no claim');
});

record('findLedgerAnomalies: same-timestamp or out-of-order rows (gapMs <= 0) are NEVER flagged — concurrent dispatch waves, no reliable basis', () => {
  const sameTs = [
    { ts: '2026-07-22T10:00:00.000Z', durationMs: 5000, robot: 'A' },
    { ts: '2026-07-22T10:00:00.000Z', durationMs: 999999, robot: 'B' }, // same instant -- two robots in one wave
  ];
  assert(findLedgerAnomalies(sameTs).length === 0, 'a zero-gap pair must never be flagged');

  const outOfOrder = [
    { ts: '2026-07-22T10:00:05.000Z', durationMs: 5000, robot: 'A' },
    { ts: '2026-07-22T10:00:00.000Z', durationMs: 999999, robot: 'B' }, // written out of chronological order
  ];
  assert(findLedgerAnomalies(outOfOrder).length === 0, 'a negative-gap (out-of-order) pair must never be flagged');
});

record('findLedgerAnomalies: the first row in the file is never flagged (no previous row to compare against)', () => {
  const rows = [{ ts: '2026-07-22T10:00:00.000Z', durationMs: 999999999, robot: 'A' }];
  assert(findLedgerAnomalies(rows).length === 0, 'a lone first row has no basis and must never be flagged');
});

record('findLedgerAnomalies: a custom factor argument overrides the default', () => {
  const rows = [
    { ts: '2026-07-22T10:00:00.000Z', durationMs: 1000, robot: 'A' },
    { ts: '2026-07-22T10:01:00.000Z', durationMs: 3 * 60000, robot: 'B' }, // 3x the 60000ms gap
  ];
  assert(findLedgerAnomalies(rows, 10).length === 0, 'must not flag at factor=10');
  assert(findLedgerAnomalies(rows, 2).length === 1, 'must flag at factor=2 (3x > 2x)');
});

record('describeLedgerAnomaly: names the row, the number, and the reason', () => {
  const a = { index: 5, ts: '2026-07-22T10:01:00.000Z', robot: 'Vector', durationMs: 3660000, gapMs: 60000, factor: 10 };
  const msg = describeLedgerAnomaly(a);
  assert(msg.includes('row 5'), `expected "row 5" in: ${msg}`);
  assert(msg.includes('Vector'), `expected robot name in: ${msg}`);
  assert(msg.includes('3660000'), `expected the duration value in: ${msg}`);
  assert(msg.includes('60000'), `expected the gap value in: ${msg}`);
});

// ============================================================ auditLedgerFile (file-level)

record('auditLedgerFile: a missing ledger path is ok, zero anomalies, not an error', () => {
  const result = auditLedgerFile('/nonexistent/path/otto-ledger.log');
  assert(result.ok === true && result.checked === 0, `expected a clean no-op result, got ${JSON.stringify(result)}`);
});

record('auditLedgerFile: a clean seeded ledger -> ok: true', () => {
  const p = scratchLedger(CLEAN_ROWS.map((r) => `${r.ts} ${r.robot} tokens=100 duration_ms=${r.durationMs}`));
  const result = auditLedgerFile(p);
  assert(result.ok === true && result.checked === 3, `expected ok/3 checked, got ${JSON.stringify(result)}`);
});

record('auditLedgerFile: RED — a seeded bad row (fabricated span) is caught, named, ok: false', () => {
  const p = scratchLedger([
    '2026-07-22T10:00:00.000Z Sonar tokens=100 duration_ms=60000',
    // 61 minutes claimed, only 1 minute of real wall-clock time elapsed.
    `2026-07-22T10:01:00.000Z Vector tokens=100 duration_ms=${61 * 60 * 1000}`,
  ]);
  const result = auditLedgerFile(p);
  assert(result.ok === false, 'expected ok: false on a seeded bad row');
  assert(result.anomalies.length === 1, `expected exactly 1 anomaly, got ${JSON.stringify(result.anomalies)}`);
  assert(result.anomalies[0].robot === 'Vector', `expected the bad row to name Vector, got ${JSON.stringify(result.anomalies[0])}`);
});

// ============================================================ real subprocess (the CLI)

record('CLI subprocess: a clean seeded ledger exits 0, silent on the anomaly count', () => {
  const p = scratchLedger(CLEAN_ROWS.map((r) => `${r.ts} ${r.robot} tokens=100 duration_ms=${r.durationMs}`));
  const res = spawnSync(process.execPath, [CLI_PATH, p], { encoding: 'utf8' });
  assert(res.status === 0, `expected exit 0 on a clean ledger, got ${res.status}, stdout: ${res.stdout}, stderr: ${res.stderr}`);
  assert(res.stdout.includes('clean'), `expected a "clean" confirmation, got: ${res.stdout}`);
});

record('CLI subprocess: RED by hand — a seeded bad row exits 1 and names the anomaly', () => {
  const p = scratchLedger([
    '2026-07-22T10:00:00.000Z Sonar tokens=100 duration_ms=60000',
    `2026-07-22T10:01:00.000Z Vector tokens=100 duration_ms=${61 * 60 * 1000}`,
  ]);
  const res = spawnSync(process.execPath, [CLI_PATH, p], { encoding: 'utf8' });
  assert(res.status === 1, `expected exit 1 on a seeded bad row, got ${res.status}, stdout: ${res.stdout}`);
  assert(res.stdout.includes('Vector'), `expected the offending robot named in stdout, got: ${res.stdout}`);
  assert(res.stdout.includes('not a plausible duration'), `expected the named reason in stdout, got: ${res.stdout}`);
});

// ---------------------------------------------------------------- verdict
for (const dir of scratchDirs) {
  try { rmSync(dir, { recursive: true, force: true }); } catch {}
}

const failed = results.filter((r) => !r.pass);
for (const r of results) {
  console.log(`${r.pass ? 'ok  ' : 'FAIL'} - ${r.name}`);
  if (!r.pass) console.log(`     ${r.detail}`);
}
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
