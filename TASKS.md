# v24.0.0 — Right-sized company: TASKS

**Branch:** `claude/determined-johnson-46owjo` · **Status:** built, validated, pushed; not merged · **Record:** `docs/spec-right-sized-24.0.0.md`

## Done

- [x] Lanes (Desk / One robot / Team / Company) replace "Delegate by default" in Otto's prompt
- [x] Completion contract: foreground default, relay as it lands, Stop notice, marker close-out (`hooks/otto-shift.mjs`)
- [x] The switch: project-root resolver, `off --all`, status doctor, `unplug`, dormant reminder
- [x] Model tiers: `config/model-tiers.json`, `scripts/sync-models.mjs`, `model_tiers=` fact, no model names in prose
- [x] Otto 68K → 19.5K; robots ~16K → ~5.3K typical; `crew-handbook`, `session-open`, `goal-anchor`, `spend-footer`
- [x] `huddle`, `shop-notes`, `skill-stocktake`, `second-look`; pace dial (quick / normal / thorough); memory limits enforced by `hooks/otto-notes.mjs`; 38 skills strengthened
- [x] Validator gates, tests (339 passing), docs, changelog, version

## Open — needs a real session, in this order

- [ ] **Run a real build in the Company lane** and read the result: goal anchor fires, one huddle, waves relayed as they land, spend footer at the end.
- [ ] **Measure the prompts.** After a week of normal use, `node scripts/audit-ledger-durations.mjs`: compare median tokens and duration per dispatch against the 23.x baseline (WORKSHOP median 138K tokens, 6.3 min). If quality dropped anywhere, the fix is a shop note or a line back in that robot's file, not the whole block.
- [ ] **Run one piece of work at the thorough pace** and check it is worth the extra time: meeting before the plan, review on everything, four-line look back.
- [ ] **Say yes to a minuted decision and a shop note in a real session,** then confirm a later session uses them and that the ninth decision replaces rather than adds.
- [ ] **Watch the Desk lane for over-reach.** If Otto answers something at the Desk that should have gone to an owner (money, legal, security), tighten the "It needs a robot when" list in his prompt.
- [ ] `/otto off --all` and `/otto unplug --yes` in an interactive session on a machine with several projects.
- [ ] A switched-off session through a real resume and a real compaction.
- [ ] Windows and macOS pass of `scripts/test-otto-mode.mjs` and `scripts/test-otto-shift.mjs`.

## Deferred, deliberately

- [ ] Split `roll-call` (20K) and `hiring-round` (17K) under the 8K skill ratchet. Needs a fresh first-meeting measurement; both run once per user.
- [ ] Single hook dispatcher (one node process per event). ~35 ms per dispatch; requires rewriting the validator's per-script wiring gates.
- [ ] `/otto status`: compare installed version with the latest release.
- [ ] Viewer: show huddles and the "still out" list live.

## Carried from 22.15.0 (history)

> Kept as the record of the 22.15.0 branch. "Flow mode" was prompt text, never a hook, and was replaced by
> pace in 24.0.0; the 67,500-character ceiling is now 20,000. Only the floor 1a live red-proof, floor 2 and the
> browser-reader gap below are still open.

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
