# v22.14.0 — The payroll rule: TASKS

**Branch:** `feature/payroll-rule` · **Blocked on:** phase 1 spec approval · **Release gate:** N11 live capture

---

## Phase 1: Specification (GATE)

These tasks must complete before build starts.

- [ ] **Patchbay: Write spec** `docs/spec-payroll-rule-22.14.0.md`
  - House format, per `docs/spec-facts-inventory-22.8.0.md` template including §11
  - Must cover: four capture claims, onPayroll() predicate shape, deny UX, assimilation flow, cost accounting
  - Status: todo
  
- [ ] **Andrew: Approve spec**
  - Sign-off before Bitforge begins build
  - Status: todo

---

## Phase 2: Branch & sequence (COMPLETE)

- [x] **Gantry: Create `feature/payroll-rule` branch**
- [x] **Gantry: Rescue uncommitted `docs/hook-events.md` from main**
- [x] **Gantry: Verify main is clean**
- [x] **Gantry: Write TASKS.md**

---

## Phase 3: Build — Bitforge

Do not start until phase 1 is approved. Each task is atomic (build + unit test). Run full regression after all changes land.

### Core gate: `hooks/otto-payroll.mjs`

- [x] **Build `hooks/otto-payroll.mjs` (new file)**
  - Export `onPayroll(type)` function: machine-evaluable predicate
  - Check: `type ∈ ROBOTS` (stock 13 + otto-foreman, pre-validated)
  - Check: `type ∈ readdir(<config>/agents/*.md)` (user's own agents)
  - Check: `type ∈ readdir(<cwd>/.claude/agents/*.md)` (project-level agents)
  - Check: `type ∈ otto-org.json hired IDs` (third-party filed)
  - All unmatched types are unowned; nothing is hardcoded or filtered from Anthropic's list
  - Reuse `listMdBasenames()` from `hooks/otto-facts.mjs:288-297`
  - Fail-open: any readdir/parse error → return true (allow)
  - Verify: function is pure, string-only, no content reads
  - Status: todo

### Hook registration

- [x] **Update `hooks/hooks.json`**
  - Add new `PreToolUse` block
  - Matcher `"type": "command"` (per spike capture, not "script")
  - Path: `hooks/otto-payroll.mjs`
  - Verify: schema valid, hook fires on Agent/Task tool (spike claims 1 & 2)
  - Status: todo

### State entry deletion

- [x] **Update `hooks/otto-state.mjs` (delete BUILTINS)**
  - Delete `BUILTINS` set at lines 94–101
  - Delete skip flag at line 218 (`:218`)
  - Update `classify()` to call `onPayroll()` for the predicate check
  - Unowned types now render as 🤍 `(outside)` badge
  - Verify: `LINE_RE:157` group 3 still matches `(outside)`, `keyOfLine:246` fallback to raw name still works
  - Verify: test-otto-state.mjs N10 (full regression) passes
  - Status: todo

### Otto's copy

- [x] **Update `agents/otto-foreman.md` (~90 tokens)**
  - Insert into existing "Delegate by default" paragraph (no new heading)
  - Explain unowned unallocated types with context, not names
  - Reference the deny UX: "harness tool", "no badge", "dispatch to the department"
  - No mention of `Explore`, `Plan`, built-in names (costs ~30 more tokens, rots on fourth)
  - Verify: token count +~90, cached prefix still ~16.6–18.5k
  - Status: todo

### Hiring flow

- [x] **Update `skills/hiring-round/SKILL.md` (builtin sightings)**
  - Step 1: Read `<config>/otto-unowned.log` (sighting log from PreToolUse deny)
  - Step 2: Classify sightings using existing table (`SKILL.md:87-104`)
  - Step 4: Record decision `kind: "builtin"` + routing verb (`prefer`/`ignore`/unset)
  - Do not create new classify table; reuse and extend per existing shape
  - Verify: hiring flow treats builtin sightings same way as third-party agents
  - Status: todo

### Test suites

- [x] **Create `scripts/test-otto-payroll.mjs` (new file)**
  - Negative tests N1–N7 from approved plan:
    - N1: dispatch `robotinc:vector-architect` → allow, exit 0, nothing written
    - N2: user's own agent in `<config>/agents/db-migrator.md` → allow (never unowned)
    - N3: user's own `<config>/agents/Explore.md`, dispatch `Explore` → allow, no sighting
    - N4: unowned type, dispatch twice in session → 1st deny + sighting, 2nd allow
    - N5: dispatcher `agent_type=general-purpose` → no interference
    - N6: `<config>/agents` unreadable → fail-open, allow
    - N7: `<config>/agents/plan.md` + run department retirement → no deny proposal (cross-check tested, not enforced)
  - Verify: all green before build integration
  - Status: todo

- [x] **Update `scripts/validate.mjs` (inverted gate)**
  - Add: assert NO literal set of built-in names survives in `hooks/*.mjs`
  - This is NOT a check against Anthropic's list; it is a gate that *no* maintained list exists in our code
  - A future contributor who re-adds `BUILTINS` trips CI immediately
  - Verify: passes on clean build, fails on deliberate re-add of `BUILTINS`
  - Status: todo

- [x] **Update `scripts/test-otto-state.mjs` (invert assertions)**
  - ⚠️ **QA note (Glitchtrap reads this):** these assertions currently expect built-ins produce ZERO state
  - Under this design, an **overridden** built-in produces a 🤍 `(outside)` line
  - **Those assertions must invert** — this is expected, not a regression
  - Same warning shape as `docs/spec-facts-inventory-22.8.0.md` §6 ("length === 6" assertions)
  - Lines to update: `:185–205`, `:456–465`, `:601–605`, `:649–660`
  - Verify: test passes with inverted expectations
  - Status: todo

### Version bump

- [x] **Update version: CHANGELOG.md, `.claude-plugin/plugin.json`**
  - Bump to 22.14.0
  - CHANGELOG: new entry with payroll-rule summary
  - Verify: `claude plugin details` still reports correct version
  - Status: todo

### Build verification

- [x] **Run full regression suite**
  - `npm test` (all test files)
  - `node scripts/validate.mjs` (inverted gate, no-name-list check)
  - Verify: N10 (full regression: `test-otto-facts`, `test-otto-state`, `test-otto-goal`, `validate` green)
  - Status: todo

---

## Phase 4: Verification & Testing — Glitchtrap

**BLOCKING RELEASE GATE: N11 (live capture)**

These must pass before Otto signs off. N11 is the acceptance test that matters.

### Release gate: Live end-to-end capture (30 min)

- [ ] **RELEASE GATE: N11 — Live capture verification** (~30 min, blocking)
  - **Why this blocks:** Bitforge confirmed spike claims via binary source-extraction (strong, but not the same as live capture)
  - Specifically re-confirm claim 3: `permissionDecision: "deny"` reaches the **model** as a tool_result, not just the user
  - Procedure already written in `docs/hook-events.md`
  - Run interactive session with RobotInc repo as cwd; ask Otto for a broad codebase trace (triggers unowned dispatch)
  - Verify result: trace lands on a department robot with badge, `↳` relay line, and `otto-state.md` entry
  - This is the acceptance test; everything else is negative testing
  - **Cannot be automated; must be manual before shipping**
  - Status: todo

### Negative test matrix

- [ ] **Run negative tests N1–N10** (from `scripts/test-otto-payroll.mjs`)
  - N1: robotinc robot → allow, zero writes
  - N2: user's own agent → allow
  - N3: user-shadows built-in name → allow, no sighting
  - N4: unowned type twice in session → deny then allow
  - N5: dispatcher is built-in → no interference
  - N6: readdir error → fail-open
  - N7: negative check on deny proposal (model phrase, not enforced)
  - N8: Plan mode on → unaffected
  - N9: validate.mjs no-name-list gate passes; hardcoded BUILTINS re-add fails CI
  - N10: full regression (test-otto-facts, test-otto-state, test-otto-goal, validate all green)
  - Verify: all pass
  - Status: todo

### QA assertion inversion check

- [ ] **Verify test-otto-state.mjs assertions are inverted as expected**
  - Review lines `:185–205`, `:456–465`, `:601–605`, `:649–660`
  - Confirm: expected values changed from ZERO state to 🤍 `(outside)` line
  - Confirm: this is expected behavior, not a regression
  - Document in review: "Built-in overrides now produce (outside) entries as designed"
  - Status: todo

### POSIX gate

- [ ] **POSIX gate: run full suite on macOS**
  - Standard practice before release
  - All tests green on macOS + Linux before merge
  - Status: todo

---

## Phase 5: Integration & Release — Otto

- [ ] **Otto: Final sign-off**
  - Review gate: all phases passed, N11 live capture confirmed, no regressions
  - Status: todo

- [ ] **Merge to main**
  - Merge `feature/payroll-rule` → `main` (after final approval)
  - Status: todo

---

## Notes for the build

### Cost accounting (from approved plan)

| Item | Change |
|---|---|
| Always-on registry (2,933 tok) | +0 tokens — no new agent, skill, or description added |
| `agents/otto-foreman.md` | +~90 tokens in cached prefix |
| Gate, on-payroll dispatch | 0 tokens — one node spawn, 1–2 readdirs, <50ms budget |
| Gate, misroute | ≤80 tokens once per type per session (replacing ~100k Explore run) |
| Sighting log / otto-org.json | 0 always-on |
| **Total always-on** | **+~90 tokens** (all cached prefix, none in 2,933) |

### Known limits and design decisions

- **Deny cross-check (N7):** gates a proposal in the model's reply, not a file → cannot be deterministic, tested as negative not enforced
- **Department retirement denies:** same reverse-collision exposure as built-ins (noted in approved plan as future known-risk)
- **No capability-governance subsystem:** no `otto-capabilities.json`, no version diffing, no Anthropic agent scanner
- **No new maintained list of built-in names:** existing `BUILTINS` is deleted; no gate cross-checks against Anthropic's list

### Spike residual: all four claims confirmed

1. ✓ PreToolUse fires for Task/Agent tool on 2.1.218+
2. ✓ Delivered `tool_name` = `"Agent"` (Vector's spec correct; our prior capture was also correct)
3. ⚠️ `permissionDecision: "deny"` returns `permissionDecisionReason` to model (confirmed by source-extraction; re-confirmed live at N11 before shipping)
4. ✓ `payload.agent_type` names the dispatching agent on PreToolUse

---

## Rollback (if needed)

- **Before merge:** git reset --hard HEAD~1 (on feature branch)
- **After merge to main:** git revert `<merge-commit-id>` (creates new revert commit)
- **Config cleanup:** remove `PreToolUse` block from `hooks/hooks.json`

All changes are reversible before shipping; post-ship revert is standard git practice.
