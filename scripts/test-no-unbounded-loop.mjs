#!/usr/bin/env node
// Negative test for G4 (v22.15.0 Stage 3, docs/spec-dials-contract-22.15.0.md
// §8) — scripts/no-unbounded-loop.mjs. Pure unit tests against synthetic
// strings (no filesystem mutation, no real repo file touched) plus a
// real-tree sweep that pins the allowlist at EMPTY — its one entry
// (skills/scaffold-service/SKILL.md:33) was tier-scaled and removed in
// v22.15.0 — so a new one can never sneak in silently.
//
//   node scripts/test-no-unbounded-loop.mjs

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findUnboundedLoops } from './no-unbounded-loop.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];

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

// ------------------------------------------------------------ phrase hits

record('flags a bare "until clean" with nothing pinning it down', () => {
  const hits = findUnboundedLoops('read the logs, fix, and re-run until clean. Report what you ran.');
  assert(hits.length === 1 && hits[0].phrase === 'until clean', `expected one "until clean" hit, got ${JSON.stringify(hits)}`);
});

record('a nearby tier word clears "until clean"', () => {
  const hits = findUnboundedLoops('At WORKSHOP, read the logs, fix, and re-run until clean.');
  assert(hits.length === 0, `expected no hits with WORKSHOP nearby, got ${JSON.stringify(hits)}`);
});

record('a nearby explicit numeric cap clears "until clean"', () => {
  const hits = findUnboundedLoops('capped at 3 cycles: read the logs, fix, and re-run until clean.');
  assert(hits.length === 0, `expected no hits with an explicit cap nearby, got ${JSON.stringify(hits)}`);
});

record('flags "until green", "until it passes", and "in a loop" the same way', () => {
  for (const phrase of ['loop it until green', 'retry until it passes', 'run the test in a loop']) {
    const hits = findUnboundedLoops(phrase);
    assert(hits.length >= 1, `expected "${phrase}" to be flagged, got ${JSON.stringify(hits)}`);
  }
});

// ------------------------------------------------------------ bare counts

record('flags a bare "100× green" loop count with nothing pinning it down', () => {
  const hits = findUnboundedLoops('Prove it. Loop it 100× green. Then run the suite in random order and loop that.');
  assert(hits.some((h) => h.phrase === '100×'), `expected a "100×" hit, got ${JSON.stringify(hits)}`);
});

record('a nearby tier word clears the bare count', () => {
  const hits = findUnboundedLoops('At T3, loop it 100× green, then run the suite in random order and loop that.');
  assert(hits.length === 0, `expected no hits with T3 nearby, got ${JSON.stringify(hits)}`);
});

record('does not flag a decimal ratio ("1.25× for marketing")', () => {
  const hits = findUnboundedLoops('A modular scale — around 1.2× for dense UI, 1.25× for marketing.');
  assert(hits.length === 0, `decimal ratios must never trip the bare-count pattern, got ${JSON.stringify(hits)}`);
});

record('does not flag a Unicode hex-range notation ("U+255x")', () => {
  const hits = findUnboundedLoops('`╔═║╗╚╝` (U+255x) are core, single-width glyphs, run this once.');
  assert(hits.length === 0, `a hex range must never trip the bare-count pattern, got ${JSON.stringify(hits)}`);
});

record('does not flag a growth multiplier with no repetition verb ("becomes 10×")', () => {
  const hits = findUnboundedLoops('the idea is strong; here is how it becomes 10×.');
  assert(hits.length === 0, `a scale multiplier with no loop/run/retry verb must not trip the gate, got ${JSON.stringify(hits)}`);
});

// ------------------------------------------------------------ real-tree sweep

record('real tree: no unbounded-loop language anywhere — the allowlist stays empty', () => {
  const agentFiles = readdirSync(join(REPO, 'agents')).filter((f) => f.endsWith('.md'));
  const skillDirs = readdirSync(join(REPO, 'skills')).filter((d) => existsSync(join(REPO, 'skills', d, 'SKILL.md')));
  const targets = [
    ...agentFiles.map((f) => `agents/${f}`),
    ...skillDirs.map((d) => `skills/${d}/SKILL.md`),
  ];
  // Mirrors scripts/validate.mjs's G4_ALLOWLIST exactly. Kept as a separate
  // literal (not imported) on purpose: this test's job is to notice the day
  // validate.mjs's list drifts from what the tree actually contains, and an
  // import would let both sides drift together silently. Empty is the
  // expected, guarded state — its one former entry (scaffold-service) is
  // fixed, not exempted, so nothing belongs in this Set. If this assertion
  // ever needs a new entry, that is itself worth a second look before adding
  // one.
  const EXPECTED_ALLOWLIST = new Set([]);
  const found = new Set();
  for (const p of targets) {
    const src = readFileSync(join(REPO, p), 'utf8');
    for (const hit of findUnboundedLoops(src)) found.add(`${p}:${hit.line}`);
  }
  const unexpected = [...found].filter((k) => !EXPECTED_ALLOWLIST.has(k));
  assert(unexpected.length === 0, `unbounded-loop language found with no allowlist entry and no tier/cap nearby: ${unexpected.join(', ')}`);
  const missing = [...EXPECTED_ALLOWLIST].filter((k) => !found.has(k));
  assert(missing.length === 0, `expected allowlist entries no longer flagged by the detector (remove them from validate.mjs's G4_ALLOWLIST): ${missing.join(', ')}`);
});

// ------------------------------------------------------------ negative test proper (G4 must actually fire)

record('negative test: restoring bare "until clean" + bare "100×" wording into an otherwise-clean file trips the gate', () => {
  const clean = [
    '## Guardrails',
    '- Never add a retry.',
  ].join('\n');
  assert(findUnboundedLoops(clean).length === 0, 'sanity: the clean fixture must start with zero hits');

  const withRegression = [
    '## Steps',
    '1. Run the single test in a loop (50-100x). Then run the full suite in a loop.',
    '5. Prove it. Loop it 100x green.',
    '## Guardrails',
    '- Never add a retry.',
  ].join('\n');
  const hits = findUnboundedLoops(withRegression);
  assert(hits.length > 0, `restoring bare "until clean"/"100x" wording must trip the gate (red), got zero hits`);
});

// ------------------------------------------------------------ run

const failed = results.filter((r) => !r.pass);
for (const r of results) {
  console.log(`${r.pass ? '✓' : '✗'} ${r.name}${r.pass ? '' : `\n    ${r.detail}`}`);
}
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
