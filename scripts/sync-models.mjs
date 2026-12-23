#!/usr/bin/env node
// Stamp every robot's and skill's `model:` frontmatter from config/model-tiers.json.
//
//   node scripts/sync-models.mjs           rewrite any file that disagrees
//   node scripts/sync-models.mjs --check   write nothing; exit 1 on drift
//
// WHY THIS EXISTS (v24.0.0): Claude Code reads a literal `model:` line from each
// agent and skill file, so the alias has to be IN the file. Before this, the
// alias was hand-typed in 53 files, enumerated again in the validator, and
// copied into four hand-maintained tables that had already drifted. Now a file
// declares nothing: the tier map decides, this script stamps, and
// scripts/validate.mjs fails CI when the two disagree.
//
// Otto (agents/otto-foreman.md) is the main thread and is always `inherit`:
// he runs on whatever model the human's session runs on.

import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
export const MAIN_THREAD_ID = 'otto-foreman';
// An alias is a short lowercase word. A dated or versioned model ID
// (claude-..., anything with a digit run) pins a release and is refused.
export const ALIAS_RE = /^[a-z][a-z-]{1,23}$/;

export function loadTiers(repo = REPO) {
  const cfg = JSON.parse(readFileSync(join(repo, 'config', 'model-tiers.json'), 'utf8'));
  const problems = [];
  const tiers = cfg.tiers || {};
  if (!Object.keys(tiers).length) problems.push('config/model-tiers.json: "tiers" is empty');
  for (const [tier, alias] of Object.entries(tiers)) {
    if (!ALIAS_RE.test(String(alias)) || /^claude/.test(String(alias))) {
      problems.push(`config/model-tiers.json: tier "${tier}" -> "${alias}" is not a bare alias (a dated/versioned model ID pins one release; use the alias so new models arrive without an edit)`);
    }
  }
  if (!tiers[cfg.default]) problems.push(`config/model-tiers.json: default tier "${cfg.default}" is not defined in "tiers"`);
  for (const kind of ['agents', 'skills']) {
    for (const [id, tier] of Object.entries(cfg[kind] || {})) {
      if (!tiers[tier] && !(kind === 'skills' && tier === 'inherit')) problems.push(`config/model-tiers.json: ${kind}.${id} names unknown tier "${tier}"`);
    }
  }
  return { cfg, tiers, problems };
}

// -> [{ path, id, kind, tier, want, have }]
export function plan(repo = REPO) {
  const { cfg, tiers } = loadTiers(repo);
  const rows = [];
  for (const f of readdirSync(join(repo, 'agents')).filter((x) => x.endsWith('.md'))) {
    const id = f.replace(/\.md$/, '');
    const tier = id === MAIN_THREAD_ID ? null : ((cfg.agents || {})[id] || cfg.default);
    rows.push({ path: join('agents', f), id, kind: 'agent', tier, want: tier ? tiers[tier] : 'inherit' });
  }
  for (const d of readdirSync(join(repo, 'skills'))) {
    const p = join('skills', d, 'SKILL.md');
    if (!existsSync(join(repo, p))) continue;
    const tier = (cfg.skills || {})[d] || cfg.default;
    // "inherit": a protocol skill that runs inside whoever invoked it (Otto on the
    // session's model, a robot on its own tier) instead of forcing a switch.
    rows.push({ path: p, id: d, kind: 'skill', tier, want: tier === 'inherit' ? 'inherit' : tiers[tier] });
  }
  for (const r of rows) {
    const src = readFileSync(join(repo, r.path), 'utf8');
    r.have = (src.match(/^model: (.*)$/m) || [])[1] ?? null;
  }
  return rows;
}

export function drift(repo = REPO) {
  const { cfg } = loadTiers(repo);
  const rows = plan(repo);
  const out = rows.filter((r) => r.have !== r.want).map((r) => `${r.path}: model is "${r.have}", tier map says "${r.want}"${r.tier ? ` (${r.tier})` : ''} — run node scripts/sync-models.mjs`);
  const ids = { agents: new Set(rows.filter((r) => r.kind === 'agent').map((r) => r.id)), skills: new Set(rows.filter((r) => r.kind === 'skill').map((r) => r.id)) };
  for (const kind of ['agents', 'skills']) {
    for (const id of Object.keys(cfg[kind] || {})) {
      if (!ids[kind].has(id)) out.push(`config/model-tiers.json: ${kind}.${id} does not exist in ${kind}/`);
    }
  }
  return out;
}

function main() {
  const check = process.argv.includes('--check');
  const { problems } = loadTiers();
  if (problems.length) { for (const p of problems) console.error(`✗ ${p}`); process.exit(1); }
  if (check) {
    const d = drift();
    for (const line of d) console.error(`✗ ${line}`);
    console.log(d.length ? `${d.length} file(s) out of sync` : 'model tiers in sync');
    process.exit(d.length ? 1 : 0);
  }
  let changed = 0;
  for (const r of plan()) {
    if (r.have === r.want) continue;
    const full = join(REPO, r.path);
    const src = readFileSync(full, 'utf8');
    if (r.have === null) { console.error(`✗ ${r.path}: no model: line to stamp`); process.exitCode = 1; continue; }
    writeFileSync(full, src.replace(/^model: .*$/m, `model: ${r.want}`));
    console.log(`stamped ${r.path}: ${r.have} -> ${r.want}`);
    changed++;
  }
  console.log(changed ? `${changed} file(s) updated` : 'model tiers already in sync');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
