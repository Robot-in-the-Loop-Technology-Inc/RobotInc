# Spec — The payroll rule: dispatch is gated to the crew, the user's own staff, or the filed (v22.14.0)

**Owner:** Vector (Architect, design) · **Spec:** Patchbay (Product) · **Builds:** Bitforge · **Verifies:** Glitchtrap
**Branch:** `feature/payroll-rule` · **Status:** Phase 1 deliverable — gates the build (`TASKS.md`)
**Approved:** Andrew, plan `also-consider-how-we-quiet-heron.md` (feature). This document turns that plan into
something Bitforge can build without redesigning it; where the plan left a mechanism implicit, this spec
makes one concrete decision and says so — it does not invent new scope.

---

## 1. Goal and evidence basis

Otto dispatches Claude Code's own built-in agent types (`Explore`, `general-purpose`, ...) for exploratory
work with no department involved: no badge, no `↳` relay line, no `otto-state.md` entry. The gap is not that
this is invisible — `otto-trace.mjs`/`otto-ledger.log` already record it — it is that `otto-state.mjs`'s
`BUILTINS` set (a hardcoded name list, `:101`) actively **miscodes** it: an unlisted future built-in renders
as a 🧩 hired-staff line, i.e. the org chart lies and calls a harness tool one of Andrew's own employees.

This build closes both problems with one machine-evaluable predicate, `onPayroll()`, that contains **no list
of built-in names anywhere** — the property that lets it survive a Claude Code upgrade without a code change.
Full rationale for why no such list exists, and why a settings `deny` was rejected as the mechanism, is in
§10; do not re-litigate it here.

**Evidence basis, stated plainly, per house doctrine (`docs/hook-events.md:1-7`):** the four `PreToolUse`
facts this design depends on are **source-extracted** from the installed `2.1.218` binary's own deobfuscated
JS — grepped, version-matched, and read as the code that actually runs. This is stronger than documentation,
but it is **not the same instrument as a live capture**: a live dispatch through a throwaway hook was
attempted and genuinely blocked (harness self-invocation, not a soft failure — see `docs/hook-events.md`
"What we couldn't do"). Claim 3 — that `permissionDecisionReason` on a `deny` reaches the **model**, not just
the user — is the load-bearing one; a live re-capture of it is `TASKS.md` Phase 4's **N11, a blocking release
gate**, not a nice-to-have. Nothing here should be read as claiming the four facts below were watched happen
live. They were not — yet.

| # | Claim | Basis |
|---|---|---|
| 1 | `PreToolUse` fires for the Task/Agent tool | Source: the generic gateway is keyed only by `t.name`; the one hard skip excludes a single internal tool, not Task |
| 2 | Delivered `tool_name` is `"Agent"` (matcher stays `"Task"`) | Source, plus structural agreement with `PostToolUse`'s independently live-captured `"Agent"` |
| 3 | `deny`'s `permissionDecisionReason` reaches the model via a real `tool_result` message | Source-traced end to end (hook output → `hookPermissionResult` → `tool_result` block → conversation history) — **re-confirm live before ship, N11** |
| 4 | `payload.agent_type` names the **dispatching** agent on `PreToolUse`, same as `PostToolUse` | Source, plus structural agreement (`vf()` takes the dispatcher's own `toolUseContext` on both events) |

**Bonus fact, doubly confirmed (not one of the four, but load-bearing for §3):** `tool_input.subagent_type`
arrives **namespaced** for our own crew (`robotinc:bitforge-engineer`) and **bare** for built-ins (`Explore`,
`general-purpose`). This was proven the hard way once already — a live `PostToolUse` capture that mis-badged
a real crew member 🧩 because `ROBOTS[type]` missed on the prefix (`hooks/otto-state.mjs:203-227`) — and holds
structurally on `PreToolUse` because both events read the identical untouched field.

---

## 2. Boundary — what this gate does not become

- **It governs `robotinc:*` dispatches only.** If `payload.agent_type` does not start with `robotinc:`, the
  hook exits 0 immediately — it never stands in front of Andrew's own direct Claude Code use, in any project,
  on any machine. This is Andrew's own ruling from the plan session, and Vector's design already satisfies it
  by construction (the gate only ever fires on Otto's own Task dispatches).
- **It is a name-membership check, not a content check.** `onPayroll()` reads directory entries and JSON keys
  only — never an agent's frontmatter, a skill's body, or a hook's command string. Same boundary discipline
  `spec-facts-inventory-22.8.0.md` §2 already drew for the inventory block, reused rather than re-argued.
- **It never adds a maintained list of built-in names.** The one it deletes (`BUILTINS`, `otto-state.mjs:101`)
  is not replaced with a newer one anywhere in this design. §8 gates the absence, in code, on purpose.
- **It never blocks — it defers.** Every unowned dispatch still runs, either on the second attempt (this
  session) or once filed `prefer` (any future session). Nothing in this design permanently walls off a
  capability; §6 explains why that is deliberate, not a compromise.

---

## 3. Decision 1 — the `onPayroll()` predicate

```
onPayroll(t) :=  bareType(t) ∈ ROBOTS                                    // stock 13 + otto-foreman
              ∨  t ∈ readdir(<config>/agents/*.md)                       // the user's own, user-level
              ∨  t ∈ readdir(<cwd>/.claude/agents/*.md)                  // the user's own, project-level
              ∨  builtinPrefer(t)                                        // filed AND routed prefer — §7
```

Pure, string-only, no content reads. Reuse `listMdBasenames()` verbatim from `hooks/otto-facts.mjs:288-297` —
**do not reimplement it.** It already returns `{ ids, ok }` and already degrades to `{ ids: [], ok: false }`
on a readdir failure, which is exactly the fail-open signal §4 needs.

**`bareType()` — the namespacing rule, stated so it cannot be missed a second time.** A plugin-sourced
`subagent_type` arrives **namespaced** (`robotinc:bitforge-engineer`); a built-in or a user's own agent
arrives **bare**. `hooks/otto-state.mjs:210-212` already carries the exact function needed:

```js
function bareType(subagentType) {
  return subagentType.replace(/^robotinc:/, '');
}
```

Only branch 1 of the predicate uses `bareType()` — it is the only branch comparing against a namespaced
population (`ROBOTS`). Branches 2–4 compare the **raw** dispatched value: a user's own agent id and an
`otto-org.json` id are never namespaced with `robotinc:`, so stripping would be a no-op at best and a false
match at worst if a user ever legitimately named a file `robotinc:something.md` (filesystem-illegal on
Windows, vanishingly unlikely elsewhere — not worth a branch). **N3 is the test that proves this branch order
is correct**, not just fast: a user's own `Explore.md` must win via branch 2 before branch 1 or branch 4 are
even consulted, because it is genuinely theirs.

**Why branch 4 is not simply "`t ∈ otto-org.json`" — see §7.** The plan's shorthand ("hired ids") and its own
later Assimilation section disagree in wording; §7 resolves it from the plan's own text rather than inventing
new behavior, and the resolved predicate above already reflects that resolution.

---

## 4. Decision 2 — the `PreToolUse` gate, five branches, in order

`hooks/otto-payroll.mjs`, registered `PreToolUse`, matcher `"Task"` (the delivered `tool_name` is `"Agent"`,
per §1 claim 2 — the hook script itself gates on `payload.tool_name === "Agent"`, exactly the trap
`docs/hook-events.md` already names for `otto-state.mjs`'s own `PostToolUse` entry).

| # | Condition | Behavior |
|---|---|---|
| 1 | `payload.agent_type` does not start with `robotinc:` | exit 0 — not our dispatch to govern (§2) |
| 2 | `onPayroll(subagent_type)` is true | exit 0 silently — **zero tokens, zero writes** |
| 3 | Unowned, **first** time this `session_id` | `hookSpecificOutput.permissionDecision: "deny"` + `permissionDecisionReason` (§4.1) + append/update one sighting (§7) |
| 4 | Unowned, **second+** time this `session_id` | `permissionDecision: "allow"` — the escape hatch (§6) |
| 5 | Any readdir/parse/JSON error, anywhere in the above | `permissionDecision: "allow"` — **fail-open** |

**Fail-open is load-bearing, not a fallback afterthought.** A gate that bricks the Task tool on a malformed
`otto-org.json` or a transient readdir failure is strictly worse than the gap it closes — the whole reason
this hook exists is to make dispatch *more* reliable, and a hook that can hang or hard-fail the tool violates
that on its first bad day. Every failure path returns `allow`, exactly like today's ungated behavior, never a
silent block and never a thrown exception that could surface as a raw error to the model.

### 4.1 The deny reason — drafted, not left to the builder

Token-budgeted (≤80 tokens) because it is paid **every time a mistake is made**, not once. It instructs
routing; it does not merely refuse:

```
<type> is not on RobotInc's payroll — it is a harness tool. Its work carries no badge, no relay line, no
state entry. Route this to the department that owns it. If a department genuinely cannot do it, say so to
the human in one line and dispatch again — the second call goes through.
```

`<type>` is the raw dispatched `subagent_type` (never namespaced for an unowned type — see §3). This string
is drafted here as the literal `hookSpecificOutput.permissionDecisionReason`; Bitforge should not paraphrase
it.

---

## 5. Decision 3 — session-scoped first/second tracking (mechanism not specified by the plan)

**This is a genuine gap the plan leaves implicit** — "first time this session" / "second time this session"
names a requirement, not a mechanism, and each `PreToolUse` invocation is a fresh `node` process with no
memory of the last one. This section fills that gap with one concrete answer; it is new only in the sense
that a spec has to pick *something* to be buildable, and is called out to Andrew for a sanity check in the
handoff report, not silently absorbed into the design as if the plan specified it.

**Mechanism:** a small JSON file, `<config>/.otto-payroll-seen.json`, keyed by `session_id`:

```json
{ "sess_abc123": { "types": ["Explore"], "lastSeen": "2026-07-23T14:02:11Z" } }
```

On branch 3/4 (unowned dispatch): read the file (missing file = empty object, not an error), check whether
`session_id` already lists `t`. Absent → this is the first sighting this session: deny, add `t` to that
session's `types`, write. Present → allow (branch 4), no write needed beyond `lastSeen` (optional, for prune
below).

**Bounded, so it never becomes unbounded state:** prune any session entry whose `lastSeen` is more than 48
hours old before writing (a session that old is over), and hard-cap at the 50 most recently touched sessions
regardless of age, evicting oldest-`lastSeen` first. Both numbers are a safety backstop, not a tuned budget —
distinct unowned types per session is naturally small (Anthropic ships a handful of built-ins today), so this
file should stay tiny in practice; the cap exists only to bound the pathological case.

A read/write/parse failure on this file falls through to the same fail-open rule as the rest of the gate
(§4, branch 5) — **allow**, never deny-by-accident because the tracking file itself is unreadable.

---

## 6. Decision 4 — the one-shot escape hatch, rationale written down

**Without this, the design becomes exactly the thing it was built to avoid.** A stateless hard deny turns any
genuinely new Anthropic capability — one that arrives after this code ships and that no department covers —
into a wall with no way through until RobotInc itself ships a release. That is a worse failure than today's
gap: today's gap burns tokens with no receipt; a hard wall burns the human's patience with no workaround at
all, on a schedule Anthropic controls and RobotInc does not.

The second call going through is not a bug tolerated for convenience — **it is the actual future-proofing
mechanism**, alongside the no-hardcoded-names predicate. Together they are the whole answer to "how does this
survive a Claude Code upgrade": the predicate never needs updating to *recognize* a new built-in (it was
never listed), and the escape hatch never needs updating to *permit* one (the second attempt always works).

> **A future contributor reading this code without this section will be tempted to "harden" the escape hatch
> into a hard deny.** Do not. That closes exactly the survivability property this build exists to add. If the
> two-strike pattern is ever abused (a genuinely payroll-worthy job being routed through an unowned type
> repeatedly to dodge the deny), the fix is filing it via `hiring-round` so it stops denying at all — not
> removing the escape hatch.

---

## 7. Decision 5 — assimilation: sighting log, `hiring-round` wiring, and resolving branch 4

### 7.1 What branch 4 of `onPayroll()` actually means

The plan states the predicate as `t ∈ otto-org.json hired ids` in one place (design section) and, in its own
later Assimilation section, gives incompatible-looking detail: *"`prefer` → stop denying it for that named
job. `ignore` → keep denying, silently, forever. Default is neither: the sighting sits cold and the deny
keeps firing."* Read together rather than in isolation, these agree: **filing alone is not enough to reach
the payroll — only an explicit `prefer` route is.** `ignore` and the unset default both leave the type
unowned, on purpose (§7.3). So:

```
builtinPrefer(t) := ∃ entry ∈ otto-org.json  where  entry.id === t
                                              ∧  entry.kind === "builtin"
                                              ∧  entry.verb === "prefer"
```

This also explains why branch 4 needs to exist as a *separate* clause from branches 2–3 at all: a filed
third-party **agent** (Vector's own example, `claude-code-guide`) that has no local `.md` file — a
marketplace-installed agent, not the user's — is not caught by either readdir branch. For that case the plan's
looser "hired ids" wording is correct as written: any filed non-builtin entry counts, at any routing verb,
because being filed under a department at all is what "hired" already means for a real agent
(`skills/hiring-round/SKILL.md`'s own frame: "nobody gets fired," filing is a record, not a gate). **The
`verb === "prefer"` restriction in the formula above applies only to `kind === "builtin"` entries** — the
population this build newly introduces, and the only one the Assimilation section's stricter language was
actually describing.

### 7.2 The sighting log

`<config>/otto-unowned.log`, one JSON-lines entry **per distinct type**, updated in place on a repeat
sighting rather than appended a second time — a genuinely new built-in is rare, so the log should stay small
by construction, not by aggressive eviction:

```json
{"type":"Explore","firstSeen":"2026-07-20T09:11:03Z","lastSeen":"2026-07-23T14:02:11Z","sightings":4}
```

Cap-N as a backstop, not the normal path: **N = 20** distinct types, oldest-by-`lastSeen` evicted first if
ever exceeded. Written on branch 3 of the gate (first-this-session denial) only — never on branch 4 — so the
log's write cost is identical to the deny's: paid once per type per session, not per dispatch.

### 7.3 `hiring-round` wiring — steps 1, 2, 4 only, no new table

- **Step 1 (walk the payroll), new 1b:** after the existing directory walk, read `<config>/otto-unowned.log`
  if present. Each entry is a candidate the same way an unfiled agent file is — surfaced in the same report,
  not a separate one.
- **Step 2 (classify):** reuse the existing signal-precedence table (`SKILL.md:87-104`) unchanged. **Expect
  it to land on low confidence almost every time, structurally** — a built-in has no `description:`
  frontmatter, no `name:`, no body text to keyword-match; signals 2–5 in the precedence table are mostly
  unavailable for `kind: "builtin"` by construction. That is not a bug to fix here: the existing rule "decided
  only at low confidence gets asked about, never assumed" (`SKILL.md:85`) already produces the correct
  behavior — the user is asked what a bare `Explore` or `general-purpose` sighting is for, same as any other
  low-confidence asset.
- **Step 4 (route):** reuse the existing four verbs unchanged (`SKILL.md:183-189`). `kind: "builtin"` is
  recorded alongside, extending the existing `kind` enum (`agent | skill | command | hook | mcp`) by one
  value — **not a new field.** `prefer` is what flips `builtinPrefer(t)` true per §7.1; `ignore` and the
  unset default both leave it false — **the reversible default**: a filed-but-uncommitted sighting keeps
  denying, forever, until the human says `prefer`.
- **No change to step 6 (persist).** `otto-org.json`'s per-asset array already accepts any `kind` value with
  no schema change; `otto-profile.json`'s `org.counts` object is **not** extended with a `builtins` key — that
  would be a new always-on byte on every session-open read, which this build's cost accounting (§13) commits
  to avoiding. A filed builtin lives only in the detail file, exactly like any other cold-filed asset.

---

## 8. Decision 6 — the inverted `validate.mjs` gate

**Unusual on purpose:** every other gate in this codebase asserts a list is *complete* (e.g. §5's own
`STOCK_AGENT_IDS` cross-check in `spec-facts-inventory-22.8.0.md`). This one asserts a list is **absent**:

```js
// New gate: NO literal built-in-name set may exist in hooks/*.mjs. Not a
// check against Anthropic's list (there is no source of truth to check
// against, and that absence is the entire point) — a check that no such
// list was helpfully re-added. See docs/spec-payroll-rule-22.14.0.md §8.
```

**Why an absence-gate, spelled out so it is not "corrected" back:** the natural next edit, months from now,
when a seventh built-in ships and someone notices `Explore`/`general-purpose`/`Plan` mentioned nowhere in the
code, is to add a `BUILTINS` set back "for clarity" — with today's names, missing the eighth. That edit would
pass every other test in this suite (nothing else in this design depends on the list's *absence* being
literally true, only its *presence* being newly false) and would silently reintroduce the exact rot this
build deletes. The gate exists to make that specific, well-intentioned mistake fail CI immediately. **N9**
tests both directions: passes on the clean build, fails when `BUILTINS` (or an equivalent set literal) is
deliberately re-added.

### 8.1 Connective tissue in `validate.mjs` the plan's Files table does not spell out

Three existing gates in `scripts/validate.mjs` will trip on this build unless updated — not new design, but
necessary for a green CI, and worth naming so Bitforge does not discover them by trial and error:

- **`EXPECTED_HOOK_FILES` (`:624-627`)** — a hardcoded array of every filename allowed in `hooks/`. Add
  `'otto-payroll.mjs'`, or the build fails with `unexpected files in hooks/`.
- **`ALLOWED_EVENTS` (`:662`)** — currently `Set(['SessionStart', 'SubagentStop', 'PostToolUse'])`. Add
  `'PreToolUse'`, or `hooks.json wires an unreviewed event` fails on the new block.
- **The dormant single-`updatedInput`-emitter gate (`:1027-1061`)**, written ahead of time for the (deferred,
  unbuilt) goal-anchor inject hook: it scans every `PreToolUse` script's source for the literal string
  `updatedInput` and fails if more than one script contains it. `otto-payroll.mjs` is a pure allow/deny gate —
  it must never emit `updatedInput` and should avoid even the **substring** appearing in a comment, or this
  gate's count goes from 0 to 1 with no functional harm today but a false trip the day the inject hook
  actually ships as the second `PreToolUse` entry.

None of these are listed as separate rows in the plan's Files table because they are all edits to the one
file already listed (`scripts/validate.mjs`) — flagged here so the build does not treat "add the inverted
gate" as the whole job for that file.

---

## 9. Decision 7 — consumer-side copy, drafted

### 9.1 `agents/otto-foreman.md`, inserted into the existing "Delegate by default" paragraph (~line 29)

No new heading — the plan is explicit that a heading costs attention this build should not spend. Insert
directly after *"...it never means do it yourself to save a Task call."*:

```
A harness tool — a built-in agent type Anthropic ships, not a robot on this payroll — is not a delegate.
Dispatching one produces no badge, no relay line, no state entry, and a gate will say so and name the
department to use instead. That deny is the system working, not a malfunction: read it, route there. If no
department genuinely covers the job, the second attempt at the same tool goes through — treat that as
confirmation, not a habit.
```

~88 tokens by the same `chars/3.6` estimate `spec-facts-inventory-22.8.0.md` §11 used, on the ~16.6–18.5k
cached-prefix body — **not** the 2,933-token always-on registry (§13). Deliberately names no built-in: doing
so would cost roughly 30 more tokens today and be wrong by the fourth Claude Code release, which is precisely
the rot this whole build removes at the predicate level — repeating it here in prose would undercut it.

### 9.2 `skills/hiring-round/SKILL.md`

Wording changes only, at the three locations named in §7.3 (steps 1, 2, 4). No new section, no new table, no
new heading — the existing structure already has a slot for everything this build needs it to do.

---

## 10. Rejected alternatives — on the record so they are not re-proposed

**A `permissions.deny` list, keyed by built-in name.** Andrew's own opening instinct, and Vector's own first
recommendation. Rejected for three escalating reasons, all in the plan and repeated here because a future
contributor optimizing for "just block them" will rediscover the same idea:

1. Name-keyed matching carries the exact hazard class as the 16.3.1 shipped bug: `plan.md` or
   `general-purpose.md` as an innocent user filename would collide, and case-sensitivity of the matcher is
   unverified.
2. **A reverse collision 16.3.1 never had:** Anthropic owns the built-in namespace and adds to it. A deny
   authored today against a name that is safe today can retroactively deny a user's own file the day a
   same-named built-in ships — a collision that cannot be write-time checked, because the colliding party
   does not exist yet.
3. **Decisive:** a deny list is, definitionally, a maintained list of names. It fails the "future proof"
   requirement on its own terms regardless of whether either hazard above ever fires.

`commands/otto.md:89`'s existing department-retirement `deny` lines are not touched by this build and are
**not** an instance of this same mechanism reused safely — see §14 for why that surface carries a smaller
version of the same reverse-collision risk, noted rather than fixed here.

**`CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS=1`**, surfaced by Sonar as a documented, name-free lever. Vector's
call, upheld here: a global env var with no escape hatch, bound to exactly two names by Anthropic rather than
by a predicate, and it risks disabling the planning workflow along with the exploration one. Shelved as a
possible **phase-2, per-user, consented** outcome — never shipped in this build's files.

---

## 11. Files

| File | Change | Notes |
|---|---|---|
| `hooks/otto-payroll.mjs` | **NEW.** Exports `onPayroll()`. String-only, no content reads. Fails open. | §3–§5 |
| `hooks/hooks.json` | New `PreToolUse` block, matcher `"Task"`, `"type": "command"` (not `"script"`) | §4 |
| `hooks/otto-state.mjs:94-101, 216-228` | Delete `BUILTINS`; `classify()` calls `onPayroll()`; unowned → 🤍 `(outside)` | §12 QA note |
| `agents/otto-foreman.md` ~line 29 | ~90-token insert into "Delegate by default," exact copy in §9.1 | §9.1 |
| `skills/hiring-round/SKILL.md` steps 1, 2, 4 | Read the log, classify (expect low-confidence/ask), route + `kind: "builtin"` | §7.3 |
| `scripts/validate.mjs` | New inverted no-name-list gate (§8) **plus** three existing gates need updating: `EXPECTED_HOOK_FILES`, `ALLOWED_EVENTS`, the dormant `updatedInput`-emitter scanner | §8.1 |
| `scripts/test-otto-payroll.mjs` | **NEW** — N1–N7 | §12 |
| `scripts/test-otto-state.mjs:185-205, 456-465, 601-605, 649-660` | Assertions **invert** — expected, not a regression | §12 |
| `docs/hook-events.md` | Already written (Bitforge's spike) — no further change from this spec | §1 |
| `docs/spec-payroll-rule-22.14.0.md` | This document | — |
| `CHANGELOG.md` | New 22.14.0 entry | — |
| `.claude-plugin/plugin.json` | Version → 22.14.0 | — |

---

## 12. Acceptance criteria (Glitchtrap)

> **QA inversion warning, state this in the build brief before anyone reads a diff:**
> `scripts/test-otto-state.mjs` currently asserts built-ins produce **zero** state (`:185-205, 456-465,
> 601-605, 649-660`). Under this design an **overridden** built-in (one that reached branch 4, the escape
> hatch, and actually ran) produces a 🤍 `(outside)` line. **Those assertions invert by design — this is
> expected, not a regression.** Same shape as `spec-facts-inventory-22.8.0.md` §6's warning for the
> `length === 6` assertions on that build.

| # | Plant | Assert |
|---|---|---|
| N1 | Dispatch `robotinc:vector-architect` | Allow, exit 0, nothing written |
| N2 | `<config>/agents/db-migrator.md`, dispatch it | Allow — a user's own agent is never unowned |
| N3 | `<config>/agents/Explore.md`, dispatch `Explore` | Allow, **no sighting logged** — they hold the name, it is payroll (branch 2 wins before branch 1 or 4 are reached) |
| N4 | Unowned type, dispatch twice in one session | 1st: deny + sighting written. 2nd: allow, no new sighting |
| N5 | Dispatcher `agent_type = general-purpose` (not `robotinc:*`) | Branch 1 exits 0 — no interference at all |
| N6 | `<config>/agents` unreadable | Fail-open — allow (§4 branch 5) |
| N7 | `<config>/agents/plan.md` planted, run department retirement (`commands/otto.md` step 3) | **No `Agent(plan)` deny proposed** — see the limit below |
| N8 | Plan mode on | Unaffected |
| N9 | `scripts/validate.mjs` | No-name-list gate passes on clean build; fails when `BUILTINS` (or equivalent) is deliberately re-added |
| N10 | Full regression | `test-otto-facts`, `test-otto-state`, `test-otto-goal`, `validate` all green |
| N11 | **Live end-to-end — RELEASE GATE, blocking, not automatable** | Re-run the original failure (ask Otto for a broad codebase trace) and confirm it lands on a department robot with a badge, a `↳` line, and an `otto-state.md` entry. This is the acceptance test that matters; N1–N10 are negative tests around it. |

> **N7's honest limit — state it out loud, do not imply enforcement.** The department-retirement cross-check
> (`skills/hiring-round/SKILL.md:176-179`, `commands/otto.md`) that stops a `deny` proposal for a name the
> user owns lives entirely in a model's judgment when composing its reply — there is no file it writes and no
> hook it passes through. **N7 cannot be made deterministic and is not a hook-level guarantee.** It is a
> **negative test against model behavior**, exercised the same way any prompt-only rule in this codebase is
> tested, and it can silently rot the same way any prompt-only rule can (`docs/doctrine.md`'s standing lesson:
> a rule held only by discipline rots silently). Do not write build notes, release notes, or a card claiming
> this is "enforced" — it is *tested*, which is a different and weaker guarantee, and the spec should say so
> rather than let the distinction blur at the next handoff.

---

## 13. Cost accounting

| Line item | Cost |
|---|---|
| Always-on registry (2,933 tokens) | **Unchanged.** No new agent, no new skill, no new `description:` |
| Facts block (`hooks/otto-facts.mjs`) | +0 lines — this build does not touch it |
| `agents/otto-foreman.md` | +~90 tokens on a ~16.6–18.5k cached-prefix body (+~0.5%) |
| Gate, on-payroll dispatch | **0 tokens.** One `node` spawn, 1–2 `readdir` calls, well under `otto-facts.mjs`'s own measured 467ms budget for comparable I/O |
| Gate, misroute | ≤80 tokens, **once per type per session** — replacing what was previously a ~100k-token unsupervised `Explore` run |
| `otto-unowned.log` / `otto-org.json` | 0 always-on — neither is read at session start |
| `.otto-payroll-seen.json` (§5) | 0 always-on — session-scoped tracking file, never injected |
| `otto-profile.json`'s `org` stanza | **Unchanged** — no new key added for builtins (§7.3) |

**Net always-on cost: +~90 tokens, entirely in the cached prefix, none of it inside the 2,933-token registry
budget.** The `chars/3.6` estimate is the same approximation `spec-facts-inventory-22.8.0.md` used for its own
Otto-body figure; `claude plugin details` is the actual instrument and should be re-run once the copy in §9.1
is final, not estimated a second time from this document.

---

## 14. Non-goals

Verbatim from the approved plan and `otto-goal.md` — all nine, because this design's discipline is most of
its value and a spec that quietly drops one invites exactly the scope creep the plan was written to prevent:

- No capability-governance subsystem — no `otto-capabilities.json`, no version diffing, no scanner of
  Anthropic's agent list.
- No session-start detection of new built-ins. First-sighting-at-dispatch is strictly better and free.
- No new maintained list of built-in names. The existing one (`hooks/otto-state.mjs:101` `BUILTINS`) is
  **deleted**, not extended.
- No `permissions.deny` for built-ins in RobotInc's shipped files — name-keyed matching carries the 16.3.1
  scar plus a reverse collision no write-time check can see.
- No shadowing a built-in with a same-named robot.
- No new robot or skill (2,933-token always-on budget; 8-colour ceiling).
- No blocking `Plan` or plan mode.
- No Stop-hook check on Otto's own reply text.
- The gate governs only `robotinc:*` dispatches — it never stands in front of Andrew's own direct Claude Code
  use, in any project.

---

## 15. Noted in passing — a known risk, no action this build

`commands/otto.md:89`'s department-retirement `deny` lines carry a smaller version of the same reverse-
collision exposure named in §10 for the rejected built-in deny list: the day Anthropic ships a built-in whose
name equals a stock robot's, an existing department-retirement example becomes ambiguous. Low probability
(robot names are deliberately distinctive, e.g. `bitforge-engineer`, unlikely to collide with a harness tool
name), and out of scope for this build — recorded here, per the approved plan, as a named future risk rather
than something to be discovered later with no paper trail.

---

## 16. Sequencing

Unchanged from `TASKS.md`: this document is Phase 1's sole deliverable and the gate for Phase 3 (Bitforge's
build). Phase 4's N11 live capture is the release gate, not a build gate — Bitforge may build and Glitchtrap
may run N1–N10 before N11 is scheduled, but nothing merges to `main` without it.

---

## 17. The 2–3 riskiest calls

1. **Resolving branch 4 of `onPayroll()` by reading the plan's Assimilation section as authoritative over its
   own shorthand design-section formula (§7.1).** The plan literally says two things that do not agree
   character-for-character. The tradeoff: acting on my own synthesis rather than sending this back as a
   blocking question costs a review cycle if Andrew disagrees with the reading, but the alternative — shipping
   the loose "any filed id counts" formula — would make `ignore` a no-op and contradict the plan's own explicit
   sentence about it, which is a worse failure than a synthesis that might need a one-line correction.

2. **Inventing the session-tracking mechanism (§5) rather than leaving it as an open question.** The plan
   names the requirement ("first/second time this session") but not the storage. A file keyed by `session_id`
   with a 48-hour/50-session prune is the obvious shape, reuses no existing pattern verbatim, and is new
   surface Bitforge did not design. Chosen because leaving it unspecified would just move the same decision
   onto Bitforge with less scrutiny and no doc trail — but it is flagged to Andrew in the handoff explicitly,
   because a storage-shape decision is exactly the kind of thing that is cheap to change now and annoying to
   change after a build depends on the file's exact keys.

3. **Not re-deriving the `updatedInput`-emitter gate risk myself, just naming it (§8.1).** `otto-payroll.mjs`
   sharing a `PreToolUse` matcher slot with the still-deferred goal-anchor inject hook is a real future
   interaction this spec does not resolve — it only warns Bitforge not to let the literal substring
   `updatedInput` appear anywhere in the new file, including comments. The alternative, writing the actual
   cross-hook precedence rule now, would be designing for a hook (`otto-goal-inject.mjs`) that does not exist
   yet and is not part of this plan — correctly out of scope, but worth naming as the seam it is rather than
   leaving it for whoever builds that hook to discover cold.
