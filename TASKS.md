# v22.15.0 — Speed and efficiency: TASKS

**Branch:** `feature/pace-and-waves` · **Status:** release-prep complete, ready for QA and merge · **Gate:** Floor 1a live red-proof + Glitchtrap full-branch pass

---

## Release artifacts (complete)

- [x] **Version bump** (22.14.0 → 22.15.0)
  - `.claude-plugin/plugin.json`: version field updated
  - `RobotInc.md`: frontmatter version updated
  - Status: done

- [x] **CHANGELOG.md entry for v22.15.0**
  - Honest summary of three mechanisms (rigor tiers, concurrent dispatch, prompt trim)
  - Flow mode section (offer model, exits, never persisted)
  - Floors gate section (floor 1a shipped, floor 2 deferred)
  - Ledger duration guard: plain statement that duration_ms was corrupt in 12% of rows carrying 87% of time; historical figures carry defect
  - No unproven claims; outstanding proofs recorded as deferred
  - Status: done

- [x] **TASKS.md re-sequencing**
  - Moved from v22.14.0 payroll rule to v22.15.0 status
  - Recorded known-outstanding items that must survive into next release
  - Status: done

---

## Validation (complete)

- [x] **Version consistency check**
  - Grep all `22.14.0` references: only worktree stale copies and spec context remain
  - `.claude-plugin/plugin.json` and `RobotInc.md` both at 22.15.0
  - Status: done

- [x] **Test suite baseline**
  - `node scripts/validate.mjs`: ✓ valid (13 robots + otto-foreman, 38 skills, 3 commands, 8 hook scripts)
  - `test-audit-ledger-durations.mjs`: 14/14 ✓
  - `test-no-unbounded-loop.mjs`: 11/11 ✓
  - `test-otto-facts.mjs`: 49/49 ✓
  - `test-otto-floors.mjs`: 20/20 ✓
  - `test-otto-goal.mjs`: 20/20 ✓
  - `test-otto-payroll.mjs`: 16/16 ✓
  - `test-otto-state.mjs`: 52/52 ✓
  - `test-otto-trace.mjs`: 50/50 ✓
  - `test-spend-report.mjs`: 42/42 ✓
  - **Total: 274/274 passed** ✓
  - Status: done

---

## Known outstanding items (do not drop)

### Floor 1a live red-proof (in flight with Glitchtrap)

- [ ] **Glitchtrap: Floor 1a live capture** (concurrent, ~30–60 min)
  - **Why this matters:** Floor 1a (commit-to-main denial) is shipped in code but acceptance test is still live.
  - **Procedure:** Real session on RobotInc repo; dispatch a robot; trigger a bash/powershell commit to main
  - **Expected:** denial message, reason named, rollback instruction shown, second attempt allowed
  - **Cannot be automated; must be manual before merge**
  - Status: in flight with Glitchtrap

### QA gate before merge

- [ ] **Glitchtrap: Full-branch QA pass**
  - Wave 1: rigor-tier routing on WORKSHOP/T1/T2/T3 dispatches
  - Wave 2: concurrent dispatch parallelism + blocking calls respect
  - Wave 3: flow mode (offer, acceptance, continuous run, exit triggers)
  - Wave 4: floors gate edge cases (commit blocking, deny-once scope, rollback paths)
  - Wave 5: regression (all prior-release functionality still green)
  - Status: todo

### Floor 2 deferred to v22.16.0

- [ ] **Floor 2 (security obligation ledger) → v22.16.0**
  - Spec complete in `docs/spec-floors-gate-22.15.0.md`
  - Implementation deferred pending schema confirmation and team review
  - Status: deferred, not this release

### Browser-reader coverage gap

- [ ] **DOM-level test harness for viewer/spend.html and viewer/index.html**
  - Currently no DOM/browser tests; coverage gap from v22.13.0
  - literal-`"null"` bug (v22.8.3) was fixed and hand-verified; no regression harness exists
  - Status: known gap, deferred to future release

- [ ] **Symlinked `.git` case in floors hook (worktree edge case)**
  - Real `git worktree add` tests cover submodule and worktree cases
  - Symlinked `.git` directory (rare; user-custom setup) is untested
  - Risk assessed low (real repo structures tested green; symlink follows standard path APIs)
  - Status: known edge case, low risk

### Andrew's local install state

- **Andrew's local RobotInc is pinned to v22.13.0** (installed via `/plugin install` at that time)
- **v22.14.0 shipped and merged; v22.15.0 ships same session**
- Nothing shipped since 22.13 is live on his machine
- Post-merge install: `claude plugin update robotinc@robotinc` brings v22.15.0 to his session (local `~/.claude` remains unchanged)
- Status: informational, no action needed

### Post-merge validation: WORKSHOP token re-measurement

- [ ] **Post-merge: Run 10+ WORKSHOP-tier builds and measure token medians**
  - **Why:** Flow mode's speed claim cannot be validated before real use; post-merge measurement on real work proves or disproves it
  - **Target medians (gate threshold):** WORKSHOP 138K / T1 53K / T2 113K / T3 156K
  - **Acceptance:** if WORKSHOP median ≤ 138K and other tiers in range, flow mode's premise validated
  - **Failure case:** if WORKSHOP median > 145K (>5% creep), escalate to Otto and Andrew before declaring success
  - Status: deferred to post-merge, must complete before v22.16.0 gates open
  - Owner: Glitchtrap (measurement) + Baudrate (spend audit)

---

## Rollback (if needed)

- **Before merge:** `git reset --hard HEAD~0` (on feature branch)
- **After merge to main:** `git revert <merge-commit-id>` (creates new revert commit)
- **Config cleanup (if deployed):** remove flow-mode hook entry from `hooks/hooks.json`

All changes are reversible before shipping; post-ship revert is standard git practice. Flow mode never persists to disk, so a revert restores code only (user's active session is unaffected).

---

## Notes

### Constraints held

- **G9 ratchet on `agents/otto-foreman.md`:** 67,500 chars, 132 spare — never raised. Prompt trim is on schedule.
- **No duration-based claims:** historical duration_ms is corrupt; acceptance test is token medians only (WORKSHOP 138K / T1 53K / T2 113K / T3 156K).
- **Flow mode never written to disk:** exits clean, state isolation verified, no config persistence.
- **Floor 1a only:** floor 2 explicitly deferred; no obligation ledger check shipped this release.

### What stayed working

- All prior-release rigor: payroll rule (v22.14), spend reporting (v22.13), goal contracts (v22.11–12), facts + relay-state (v22.8), trace attribution (v22.8.3)
- Offline-first: no network calls, all gates local to `<cwd>` and `<config>`
- Backcompat: old command-line calls still route correctly; tier defaults to `T2` if omitted
