# Spec — The floors gate (v22.15.0)

**Status:** design complete; build not started. No agent, skill, hook or script was modified by this pass.
**Author:** Vector (Architect) · **Date:** 2026-07-31 · **Branch:** `feature/pace-and-waves`
**Supersedes the prose option in:** the floors-in-Otto recommendation from the dials audit (finding #1).

---

## 0. What this fixes, in one line

`docs/spec-dials-contract-22.15.0.md` §2 wrote **four floors** into all 13 robot files. The robots can only
*notice* a floor; **only Otto can route**, and Otto was deliberately not given the block. Two of the four
floors are therefore stated in thirteen files that cannot act on them and zero files that can.

**The decision (Andrew, 2026-07-31): gate it, don't write it.** Writing the floors into
`agents/otto-foreman.md` spends the scarcest budget in the repo — 244 characters of G9 headroom
(`scripts/validate.mjs:583`, ceiling 67,500, current 67,256) — on a rule held by discipline, and
`feedback_robotinc_gate_discipline` already records that a rule held only by discipline **will** rot
silently.

### The economic argument, stated once

A prose rule in `agents/otto-foreman.md` is billed **on every turn, forever**. A hook's deny reason is billed
**only when the mistake is actually made**. `hooks/otto-payroll.mjs:155-157` already states this principle:

> // Token-budgeted (≤80 tokens) because it is paid every time a mistake is made,
> // not once. It instructs routing; it does not merely refuse.

This spec's target is **zero required characters in `agents/otto-foreman.md`.** §7 names the one optional
23-character edit and argues both sides.

---

## 1. Evidence base — what a hook can actually observe

Everything below is grounded in `docs/hook-events.md`, which is byte-captured or source-extracted from a real
binary, not read from documentation. **Where a claim is not covered by that page, it is labelled
`UNVERIFIED` and repeated in §8.** Nothing in this design may be built on an `UNVERIFIED` claim without
running the corresponding spike first.

### 1.1 Registered today — `hooks/hooks.json`

| Event | Matcher | Hooks registered |
|---|---|---|
| `SessionStart` | `startup` | `echo` tag; `otto-facts.mjs` |
| `SessionStart` | `compact` | `otto-goal-compact.mjs` |
| `SubagentStop` | *(none)* | `otto-trace.mjs`; `otto-state.mjs` |
| `PostToolUse` | `Task` | `otto-state.mjs`; `otto-goal-audit.mjs` |
| `PreToolUse` | `Task` | `otto-payroll.mjs` |

**There is no hook on `Bash`, `Write`, or `Edit` today.** Three of the four floors need one. That is the
single largest new surface this spec introduces, and §6 argues its cost.

### 1.2 Verified payload facts this design leans on

| Fact | Source | Strength |
|---|---|---|
| `PreToolUse` fires for **every** tool call; the gateway is keyed only by `t.name`, with one hardcoded exemption (`END_CONVERSATION_TOOL_NAME`) | `docs/hook-events.md:25-37` | Source-extracted from the `2.1.218` binary |
| A `PreToolUse` `deny` reason reaches **the model**, as a real `{type:"tool_result", is_error:true}` block pushed into conversation history | `docs/hook-events.md:68-109` | Source-extracted; called "the design's load-bearing claim" |
| `PostToolUse` **cannot** block — the call already ran | `hooks/otto-goal-audit.mjs:26` | Stated in shipped code |
| `SubagentStop` stdout is **not** shown to the user or injected into the model | `hooks/otto-trace.mjs:4-6` | Stated in shipped code, from the hooks docs |
| Delivered `tool_name` is `"Agent"`, never `"Task"` | `docs/hook-events.md:39-58`, `:221` | Live-captured (PostToolUse), source-extracted (PreToolUse) |
| `payload.agent_type` names the **dispatching** agent, e.g. `"robotinc:otto-foreman"` | `docs/hook-events.md:111-126`, `:189` | Live-captured (PostToolUse), source-extracted (PreToolUse) |
| `payload.permission_mode` is present on both PreToolUse and PostToolUse | `docs/hook-events.md:119`, `:188` | Source-extracted + live-captured |
| `SubagentStop` carries `agent_transcript_path` — a real path to the subagent's own JSONL | `docs/hook-events.md:240-244`; consumed at `hooks/otto-trace.mjs:217-253` | Live-captured, and shipped code reads it today |
| `tool_response.toolStats` = `{readCount, bashCount, otherToolCount, …}` | `docs/hook-events.md:210` | Live-captured |
| Backgrounded dispatches (default since `2.1.211`) fire `PostToolUse` at **dispatch** time with `status:"async_launched"` and **no** `content` | `docs/hook-events.md:277-301` | Live-captured |
| A `SubagentStop` payload carries **no** token or duration field; those are derived from the transcript | `hooks/otto-trace.mjs:112-120` | "CHECKED, NOT ASSUMED" against a real capture |

### 1.3 The two precedents, and what each one proves

**Blocking — `hooks/otto-payroll.mjs`.** PreToolUse, `permissionDecision: "deny"`, with three properties this
spec reuses wholesale:

1. **Deny once per session, allow on the second attempt** (`:19-23`, `:296-300`). The escape hatch is the
   whole reason the gate is tolerable: it interrupts a reflex, it never walls anyone off.
2. **Fail-open on every error path**, load-bearing, not an afterthought (`:32-36`):
   > // A gate that can brick the Agent tool on one bad day is strictly worse than the gap it closes
3. **Silent on allow** — zero output, zero writes (`:38-41`).

**Flagging — `hooks/otto-goal-audit.mjs`.** PostToolUse, appends one line to `.claude/otto-goal-flags.log`,
never a permission decision, fail-silent throughout. Its own header (`:20-26`) is explicit that it does
**pure string-presence checking, no semantic validation** — the discipline this spec inherits.

---

## 2. The detectability verdict — ranked, honest

**This is the section to read if you read nothing else.** A gate that claims to enforce something it cannot
observe is worse than no gate, because it manufactures false confidence.

| # | Floor | Verdict | Confidence | Enforcement |
|---|---|---|---|---|
| 1a | Never commit to `main` | **Cleanly detectable** | High | Deny-once |
| 2 | Security fires on deps / auth / payments | **Detectable as an obligation, not as an outcome** | Medium-high | Deny-once at the *next* dispatch |
| 1b | Never a secret in a file | **Partially detectable** — known credential shapes only | Medium | Deny-once, narrow patterns |
| 4 | A human yes on every one-way door | **The "yes" is undetectable. The *bypass* is.** | — | Flag / `ask` |
| 3 | A real test pass before anything ships | **Weakest. One-directional at best.** | Low | Flag only. Never deny. |

### 2.1 Floor 1a — never commit to `main`. Cleanly detectable.

Two independent facts, both mechanical, both cheap:

- **The act:** `tool_input.command` on a `PreToolUse(Bash)` event, matched against
  `/\bgit\s+(commit|push|merge)\b/`. *(Field name `UNVERIFIED` — §8, S2.)*
- **The branch:** read `<cwd>/.git/HEAD` directly. A checked-out branch yields
  `ref: refs/heads/<name>`. Pure `readFileSync`, no subprocess, no `git` binary needed, no PATH assumption.
  A detached HEAD yields a bare SHA and is treated as "not main" — fail-open.

The predicate is `command matches a write verb` **AND** `HEAD resolves to main|master`. Both sides are
strings. There is no inference and no natural language anywhere in it. **This is the one floor where a gate
is unambiguously better than prose**, and it is the floor `agents/otto-foreman.md:905` and
`agents/bitforge-engineer.md:16` already state twice in prose and still cannot enforce.

> **Scope, and one permanent gap — settled 2026-08-01, after the floor-1a build raised it.**
>
> **The rule is HEAD-resolution, and only HEAD-resolution:** a write verb (`commit`, `push`, `merge`) while
> `.git/HEAD` resolves to `main`/`master`. A `git commit` on a feature branch never trips it. `.git/HEAD` is
> a file that says exactly one thing — there is no grammar to parse and nothing to infer.
>
> **An earlier draft of this section also proposed keying on the *destination*** — treating
> `git push <remote> main` as a hit even from a non-main HEAD, while calling that same command "legitimate and
> common" one sentence earlier. **That refinement is withdrawn, and the contradiction was the tell.**
>
> It is right in intent and wrong as an instrument. **A command string names a destination; it never names a
> delivery.** `git push origin main` from a feature branch pushes the local `main` ref, which may carry five
> commits or nothing at all — and the string is byte-identical either way. The same match also misses every
> other real route to main: `git push --all`, `git push origin HEAD:main`, any explicit refspec, a shell
> variable, a user alias, `gh pr merge --admin`. And `\bmain\b` false-positives on a branch named
> `main-refactor`. **A rule that false-positives on a no-op AND false-negatives on `--all` does not partially
> enforce the floor — it teaches the user that the gate is noisy *and* unreliable, which is the uninstall path
> §4 is built to avoid.** Against this gate's primary constraint (never fire on Andrew), a rare false deny on a
> legitimate push is not a small cost; it is the whole gate.
>
> **Answerable another way, and still rejected — on cost, not on principle.** `git rev-list origin/main..main
> --count` would genuinely distinguish a delivery from a no-op. It is refused because §3.3 forbids a
> subprocess on the `PreToolUse(Bash)` hot path, and it would add a `git`-on-PATH dependency plus a
> correctly-fetched remote ref. **Not impossible. Not affordable at the latency and confidence this gate
> requires.**
>
> **So: a named, permanent gap, not a pending task.** A push that delivers commits to `main` from a non-main
> HEAD is **out of scope by construction.** It is not silent — it is a Bash call the human can see, it still
> passes the permission prompt (floor 4), and a merge to `main` still triggers `skills/release-checklist`.
> Reopen this only with new evidence about the **instrument**, never about the intent; the intent was never in
> doubt.
>
> **The gap is pinned by a passing test so it cannot be quietly re-added.** **`M2b`** — HEAD is
> `feature/x`, command is `git push origin main` → **must ALLOW**, branch `not-main`. Anyone who "helpfully"
> adds the destination rule in six months turns `M2b` red and has to read this paragraph to find out why. That
> is the difference between a decision recorded in a document and a decision that holds.

### 2.2 Floor 2 — security fires. Detectable as an obligation, never as an outcome.

**The trap to avoid:** a hook cannot verify "Cipherplate audited this." It can verify "a dependency manifest
changed and Cipherplate has not been dispatched since." Those are different claims and only the second is
observable. The gate must only ever assert the second.

**Two-stage design — this is the core mechanism of the spec.**

**Stage A — record the obligation (SubagentStop).** When a robot's run ends, determine whether its work
touched a floor-2 surface. Two candidate observations, in preference order:

- **(preferred, `UNVERIFIED`)** Scan the subagent's own transcript at `payload.agent_transcript_path` for
  `tool_use` blocks whose inputs name a floor-2 path. `hooks/otto-trace.mjs:217-253` already reads and
  JSON-parses this exact file for tokens and tier, so the read is free and proven; **what is unproven is
  whether the transcript contains `tool_use` content blocks with their inputs intact.** §8, S1. This is the
  single most important spike in the spec.
- **(fallback, verified-adjacent)** Read the working tree instead: `git diff --name-only HEAD` in
  `payload.cwd`. Independent of transcript shape, but requires spawning a subprocess — which **no hook in
  this plugin does today**, and which introduces a `git`-on-PATH dependency the plugin has so far avoided.
  Fail-open on any spawn failure, non-zero exit, or 5s timeout.

Floor-2 surfaces, matched on path:

```
package.json · package-lock.json · pnpm-lock.yaml · yarn.lock · requirements.txt ·
Pipfile · pyproject.toml · Cargo.toml · go.mod · Gemfile · composer.json
…and any path matching /auth|login|signin|session|token|oauth|password|credential|
                        payment|billing|checkout|stripe|invoice|subscription/i
```

**Stage B — collect the obligation (PreToolUse, matcher `Task`).** On Otto's *next* dispatch: if an
obligation is outstanding and `tool_input.subagent_type` is not `cipherplate-security`, **deny once**, with a
reason that names the file that created the obligation and instructs the routing.

**Why stage B is the whole design.** `SubagentStop` stdout reaches nobody (`hooks/otto-trace.mjs:4-6`), so a
flag written there is only read if Otto goes looking — which is discipline again, the thing we are removing. A
`PreToolUse` deny reason, by contrast, **lands in the model's conversation history as a real `tool_result`**
(`docs/hook-events.md:68-109`). Stage B converts an unobservable outcome ("did security fire?") into an
observable one ("was Cipherplate dispatched before the obligation cleared?") **and delivers it at the exact
moment Otto is making a routing decision.** That is the difference between a log and a gate.

The obligation clears when a `cipherplate-security` dispatch completes, or on the second attempt (escape
hatch), or at session TTL.

### 2.3 Floor 1b — never a secret in a file. Partially detectable, and the partiality matters.

Detectable at `PreToolUse(Write|Edit)` by scanning `tool_input.content` / `tool_input.new_string` for
**prefixed, self-identifying credential formats only**:

```
sk-[A-Za-z0-9]{20,}        ghp_[A-Za-z0-9]{36}      github_pat_[A-Za-z0-9_]{50,}
AKIA[0-9A-Z]{16}           xox[baprs]-[A-Za-z0-9-]+ -----BEGIN [A-Z ]*PRIVATE KEY-----
AIza[0-9A-Za-z_-]{35}      glpat-[A-Za-z0-9_-]{20}  postgres(ql)?://[^:]+:[^@]+@
```

**Explicitly rejected: entropy heuristics.** A Shannon-entropy or base64-length detector false-positives on
content hashes, lockfile integrity fields, minified assets, SVG data URIs and UUID fixtures — all of which
this repo writes routinely. `skills/dep-audit`'s own guardrail names the consequence: *a wall of noise trains
the user to stop reading.* A gate that cries wolf on `package-lock.json` gets switched off in a week, and
then floor 1b is enforced by nothing at all.

**What this cannot see, stated plainly:**

- A secret written via a Bash heredoc or `>` redirect rather than the Write tool.
- An unprefixed secret — a bare 32-char hex API key, a password, a private URL with an embedded token that
  does not match the DSN pattern above.
- A secret already on disk. This is a write-time gate, not a repo scan. `skills/dep-audit` step 1 owns that,
  and remains the real answer.

**So floor 1b's gate catches the common, high-confidence cases and misses a long tail.** That is worth
shipping — but it must never be described, in the deny reason or anywhere else, as "no secrets present."

### 2.4 Floor 4 — a human yes. The "yes" is not observable. The *bypass* is.

**Plainly: this floor cannot be gated.** There is no hook event that reports whether a human approved a
specific act. `SessionStart`, `PreToolUse`, `PostToolUse`, `SubagentStop` and `Stop` between them carry no
field expressing human consent to anything.

**And it does not need one, because Claude Code's permission system already IS floor 4's enforcement.** Every
one-way door in the floor — a deploy, a send, a payment — routes through a tool call, and a tool call routes
through the permission prompt. The floor is enforced today, by the harness, not by us.

**The one thing a gate can genuinely add:** detect when that enforcement has been *switched off*.
`payload.permission_mode` is a verified field, and the captured example in `docs/hook-events.md:188` reads
literally:

```json
  "permission_mode": "bypassPermissions",
```

That is a real capture from this machine. When `permission_mode === 'bypassPermissions'` and the command
being run matches a one-way-door shape (`git push`, `npm publish`, `gh release create`, `vercel deploy`,
`terraform apply`, `stripe …`), the human's own safety net is down and nobody has told them.

**Enforcement: flag, or `ask` if the spike allows — never deny.** Denying inside `bypassPermissions` would
break the exact mode the human deliberately chose, which is the fastest possible route to the gate being
uninstalled. §8, S4 covers whether `permissionDecision: "ask"` is available; if it is, this check is the best
possible use of it — it restores one prompt at one moment without touching the mode.

**Accepted gap:** a human who runs in `bypassPermissions` and dismisses the flag has no floor-4 enforcement
from RobotInc. That is their call to make and the gate should not pretend otherwise.

### 2.5 Floor 3 — a real test pass before shipping. The weakest, and the most tempting to overclaim.

Two words carry the whole difficulty. **"Real"** and **"ships."**

**"Ships" is partially observable.** It is a Bash command — `git push`, `git merge` into main, `npm publish`,
`gh release create`, a deploy invocation. Same `PreToolUse(Bash)` surface as floor 1a. Fine.

**"A real test pass" is not observable with any instrument this plugin has.** The candidates, honestly rated:

| Signal | What it proves | Verdict |
|---|---|---|
| `tool_response.toolStats.bashCount === 0` (verified field, `docs/hook-events.md:210`) | The robot ran **no** commands at all, so it certainly ran no tests | **Sound, but one-directional.** Proves absence only. |
| `bashCount > 0` | A command ran. Could have been `ls`. | Proves nothing. |
| Transcript scan for a test-shaped command (`npm test`, `pytest`, `vitest`, `cargo test`) | A test command was *invoked* | Better — but `UNVERIFIED` (§8, S1), and invocation ≠ pass |
| Parsing test output for a pass count | Would prove the pass | **Rejected.** Every runner has a different format; this is the natural-language frontier that killed the terminal-clear detector twice (`agents/otto-foreman.md:151-157`). Do not. |

**Therefore: floor 3 is a flag, never a deny, in v1. Argued, not conceded.**

1. The observation is too weak to justify blocking. A wrongly-blocked `git push` is the single most enraging
   thing this gate could do, and the failure mode that matters is not "the gate missed one" — it is **"the
   user switched the gate off,"** after which every floor is unenforced, not just this one.
2. The one sound signal (`bashCount === 0`) proves absence, not presence. A gate built on it can honestly say
   *"no test run was observed"* and must never say *"tests passed."* The deny reason for floor 3 does not
   exist; the flag text must be phrased in the negative.
3. `skills/release-checklist` already owns this ground as prose, and its check 1 (`:30`) is the real
   instrument: *"did we actually watch it work?"* A weak hook competing with a strong skill makes the skill
   look redundant.

**Recorded for a future version, not now:** if the S1 transcript spike lands and a test-command invocation is
reliably observable, floor 3 could graduate from flag to `ask` at ship boundaries. It should never graduate to
`deny`.

---

## 3. Architecture

One new hook file, `hooks/otto-floors.mjs`, registered on four entries. One shared obligation ledger.

```
                        ┌─────────────────────────────────────────────┐
                        │        hooks/otto-floors.mjs (new)          │
                        │   pure fs · fail-open · silent on allow     │
                        └─────────────────────────────────────────────┘
                                          │
    ┌─────────────────┬───────────────────┼───────────────────┬──────────────────┐
    │                 │                   │                   │                  │
PreToolUse       PreToolUse          PreToolUse          SubagentStop        (no new
matcher: Bash    matcher: Write      matcher: Task        (append)            events)
   (NEW)          + Edit (NEW)        (append to
    │                 │                existing array)         │
    │                 │                   │                    │
    ▼                 ▼                   ▼                    ▼
 F1a  commit to    F1b  secret in     F2-B  collect        F2-A  record
      main             a file               obligation           obligation
 F3   ship act     deny-once          deny-once           (transcript or
      w/o test                                             git diff)
      → FLAG                                                     │
 F4   one-way door                                               │
      in bypass                                                  ▼
      → FLAG/ask                                    ┌──────────────────────────┐
                                                    │ <config>/.otto-floors.json│
                                                    │  session-scoped · TTL 48h │
                                                    │  cap 50 sessions          │
                                                    │  own lock: .otto-floors.lock│
                                                    └──────────────────────────┘
                                                                 │
                                                    ┌────────────┴─────────────┐
                                                    │ .claude/otto-floors.log  │
                                                    │  flags only · cap 20     │
                                                    │  (F3, F4 land here)      │
                                                    └──────────────────────────┘
```

### 3.1 State — the obligation ledger

Modelled directly on `hooks/otto-payroll.mjs`'s session tracker (`:49-57`, `:167-211`), because it is proven
and because a second, differently-shaped state file is a second thing to get wrong.

```
<config>/.otto-floors.json
{
  "<session_id>": {
    "lastSeen": "2026-07-31T14:22:10.114Z",
    "obligations": [
      { "floor": 2, "trigger": "package.json", "by": "bitforge-engineer", "at": "…", "denied": false }
    ],
    "denied": ["floor1a:<cmd-hash>", "floor2"]   // the once-per-session escape-hatch keys
  }
}
```

- **TTL 48h**, **cap 50 sessions**, oldest-`lastSeen` evicted first — identical constants and identical
  reasoning to `otto-payroll.mjs:55-57` ("safety backstops, not tuned budgets").
- **A third lock directory**, `.otto-floors.lock`. `otto-state.mjs` uses `.otto-state.lock` and
  `otto-goal-lib.mjs` uses `.otto-goal.lock` specifically so two `PostToolUse` hooks on the same matcher never
  contend (`hooks/otto-goal-audit.mjs:53-56`). This hook adds a third `PreToolUse(Task)` participant and a
  second `SubagentStop` writer; it gets its own.
- **Unreadable or corrupt ledger → allow.** Never deny because state could not be read
  (`otto-payroll.mjs:194-196`).

### 3.2 Scoping — the gate must never stand in front of the human's own hands

`hooks/otto-payroll.mjs:279-284` establishes the rule:

> // Branch 1 — the dispatcher is not Otto (agent_type not "robotinc:*"). This
> // gate governs only Otto's own dispatches; it never stands in front of the
> // human's own direct Claude Code use, in any project.

**For `PreToolUse(Task)` this transfers unchanged.** For `PreToolUse(Bash|Write|Edit)` it does **not**, and
this is the sharpest open risk in the spec.

Otto is pinned as the main-thread agent via `settings.json`. If `agent_type` is `"robotinc:otto-foreman"` for
the main thread, then **a Bash command the human types themselves is indistinguishable from one Otto issues**,
and a floor-1a deny would land on the human's own `git commit`. That is unacceptable and would end the
feature.

- **`UNVERIFIED` — §8, S3.** Must be resolved before any Bash-matcher hook ships.
- **Fallback if the spike shows they are indistinguishable:** scope the Bash checks to
  `agent_type` values that are a robot **other than** `otto-foreman`. Bitforge is the robot that commits;
  Otto's own hands-on commits go ungated. That is a real coverage loss, named here rather than discovered
  later, and it is strictly better than gating the human.

### 3.3 Performance — a constraint, not a footnote

`PreToolUse(Bash)` fires on **every** Bash call, in **every** project, for **every** user, with a 5s timeout
each. The current gates fire only on `Task`, which is rare. This is a different order of magnitude.

Mandatory design rules, to be gated in review:

- **Cheap regex first, file reads second.** If the command does not match a write-verb or ship-verb pattern,
  return before touching the filesystem. The overwhelming majority of Bash calls exit on the first regex.
- **No subprocess on the hot path.** `.git/HEAD` is a `readFileSync`, not `git branch --show-current`.
- **No state write on allow.** `otto-payroll.mjs:38-41` — silent on allow, zero writes.
- **No `import` of anything but `node:fs`/`node:path`/`node:os`/`node:url`.** Hook scripts are invoked
  standalone via `node <file>` and cannot import each other (`hooks/otto-trace.mjs:70-73`); the `bareType()`
  duplication precedent applies.

---

## 4. Fail-open vs fail-closed — argued per check

**The governing risk is not a missed violation. It is an uninstalled gate.** A floor that blocks a legitimate
act teaches the user to disable hooks, after which every floor is unenforced. Every decision below is made
against that asymmetry.

| Check | Decision | Argument |
|---|---|---|
| **F1a** commit/merge to main | **Deny-once**, fail-open on all errors | Highest-confidence predicate in the spec; both sides are string matches. The undo of a wrong deny is one extra call — the payroll escape hatch. Blocking is proportionate. |
| **F2** security obligation | **Deny-once**, fail-open | The deny fires on a *dispatch*, not on the human's work — the cheapest possible thing to interrupt. It costs Otto one extra Task call and delivers the routing instruction into his context at the moment he is routing. |
| **F1b** secret in a file | **Deny-once**, fail-open, narrow patterns only | A prefixed credential in a Write payload is close to unambiguous. But the pattern list is the entire safety margin: any widening toward entropy heuristics flips this row to "flag" or the gate gets uninstalled. |
| **F3** test before ship | **Flag only. Never deny.** | The observation cannot support a block (§2.5). A wrongly-blocked push is the highest-cost false positive available, and the sound signal is one-directional. |
| **F4** one-way door in bypass mode | **Flag; `ask` if S4 confirms it** | Denying inside `bypassPermissions` breaks the mode the human chose. `ask` restores one prompt without touching the mode — the correct strength, if it exists. |
| **Every error path, every check** | **Allow** | `otto-payroll.mjs:32-36`, verbatim doctrine: a gate that can brick a tool on one bad day is strictly worse than the gap it closes. |

### 4.1 The deny reasons

Token-budgeted, ≤80 tokens each, following `otto-payroll.mjs:159-161`: **instruct the routing, do not merely
refuse.** Exported as pure functions so the negative test can assert them verbatim.

```
F1a  This commits to `main`. RobotInc never commits to main — feature branches only, and the
     merge is the human's call, not yours. Branch first, or say to the human in one line that
     this genuinely belongs on main and run it again — the second call goes through.

F2   <trigger> changed and security has not run since. Dependencies, auth and payments are a
     floor — they do not scale with the tier. Dispatch cipherplate-security first, or say in
     one line why it does not apply and dispatch again — the second call goes through.

F1b  This writes what looks like a live credential (<pattern-name>) into <path>. Secrets live
     in `.env`, git-ignored, read via env vars. Move it, or if this is a placeholder or a
     fixture, say so in one line and write it again — the second call goes through.
```

**Note the shape of all three:** they name the rule, name the fix, and name the escape hatch. None of them
asserts that anything is safe.

---

## 5. What CANNOT be gated — named plainly

Andrew asked for this to be stated without hedging. Five items.

1. **Floor 4's human "yes."** Not observable by any hook event. Enforced by Claude Code's permission system,
   which is the correct owner. RobotInc adds only bypass-mode detection (§2.4). **Accepted gap.**
2. **Whether a test actually PASSED.** Requires parsing arbitrary runner output. Explicitly refused — this is
   the natural-language frontier that has already produced two deleted detectors in this codebase
   (`agents/otto-foreman.md:151-157`). **Accepted gap; `skills/release-checklist` check 1 remains the real
   instrument.**
3. **Whether Cipherplate's audit was any GOOD.** The gate observes that a dispatch happened, not that it
   found anything. A robot that returns "looks fine" clears the obligation identically to one that did the
   work. **Accepted gap — and the reason floor 2's deny reason says "has not run since," never "is unaudited."**
4. **Secrets written outside the Write/Edit tools**, and secrets already on disk. §2.3. **Accepted gap;
   `skills/dep-audit` owns the repo scan.**
5. **The semantic correctness of any tier or gear choice.** Out of scope by construction, exactly as
   `hooks/otto-goal-audit.mjs:20-26` scopes itself to string presence. This gate checks floors, never
   judgment.

**One meta-gap worth naming:** this design makes the floors bind at the *dispatcher* and at the *tool
boundary*. It does not make them bind at the point a robot decides not to mention something. Nothing can. The
§2 prose block in the 13 robot files stays exactly where it is and does the job the gate cannot — that is why
this spec deletes nothing.

---

## 6. Cost

| Item | Cost |
|---|---|
| `agents/otto-foreman.md` | **0 characters required.** G9 headroom untouched. |
| Always-on token cost | **0.** Hooks are not context. |
| New runtime dependency | None beyond `node`, which `otto-trace.mjs` already requires and which is already documented as a best-effort dependency (`scripts/validate.mjs:634-645`) |
| New hook events | 3 registrations (`PreToolUse:Bash`, `PreToolUse:Write`, `PreToolUse:Edit`) + 2 appends |
| Per-Bash-call latency | One regex against the command string on the ~95% path; one `readFileSync` of `.git/HEAD` on the rest |
| Deny cost, when it fires | ≤80 tokens, once per session per floor |

**The comparison this spec exists to make:** the prose alternative costs ~300 characters in a file billed
every turn, forever, and enforces nothing. This costs zero characters and enforces three of four floors
partially and one cleanly.

---

## 7. The residue — the one optional edit to `agents/otto-foreman.md`

**Required: zero characters.** But the dials audit found a live contradiction that the gate will now make
audible rather than resolve. `agents/otto-foreman.md:610`:

> | **A small change** — a fix, a tweak, some copy | The owner, straight to it. A branch if it touches code. Nothing else. |

Otto reads *"Nothing else,"* dispatches accordingly, and gets denied by F2. He will comply — a deny is
mechanical — but he will be confused, and confusion in the main thread costs more than 23 characters.

**Option A — leave it (0 chars).** The deny reason arrives at the exact moment and teaches the rule better
than anticipatory prose does. Prose that pre-announces a gate is the discipline we are removing.

**Option B — a 23-character edit (recommended).**

```diff
- A branch if it touches code. Nothing else. |
+ A branch if it touches code. Nothing else — unless a floor fires. |
```

`+23 chars` → `agents/otto-foreman.md` goes 67,256 → 67,279 against the 67,500 ceiling. **221 characters of
headroom remain.** No trim needed to buy it.

**I recommend B.** It removes a documented contradiction for less than a tenth of available headroom, and a
contradiction left in place gets rediscovered by the next audit at far higher cost than 23 characters.

**If a trim is ever wanted anyway** — and G9 is a ratchet nobody raises — the honest candidate is
`agents/otto-foreman.md:194-209`, the `otto-state.md` header-comment template plus its bracket-choice
footnote: ~1,100 characters of once-per-project boilerplate paid on every turn. Moving the template into
`hooks/otto-state.mjs` (which already writes that file) would recover roughly 4× the entire G9 headroom. **Out
of scope for this spec — named as the obvious future trim, not proposed here.**

---

## 8. Spikes — every UNVERIFIED claim, and what resolves it

**Hard rule: no code is written against any row below until its spike returns.** `docs/hook-events.md:311-315`
already set this precedent for the payroll gate and was right to.

| # | Claim | Why it matters | The spike |
|---|---|---|---|
| **S1** | The subagent transcript at `agent_transcript_path` contains `tool_use` content blocks **with their inputs intact** | Floor 2 stage A's preferred path, and floor 3's only route to graduation. `hooks/otto-trace.mjs` reads this file today but only touches `timestamp`, `message.usage`, `message.role`, `message.content` text blocks — it never proves tool_use blocks are there | Read one real `subagents/agent-<id>.jsonl` off disk from a completed dispatch and grep for `"type":"tool_use"`. **Read-only, zero risk, ~5 minutes.** Do this one first. |
| **S2** | `PreToolUse(Bash)` delivers the command as `tool_input.command` | Floors 1a, 3-ship and 4 all key on it. `docs/hook-events.md` captured `Task` only; the generic-gateway claim (`:25-37`) proves the *event fires*, not the *field name* | Register a throwaway `PreToolUse` hook with matcher `"Bash"` that appends stdin to a log, run one `git status`, read the JSON. Use the reproducible procedure at `docs/hook-events.md:162-170`. **Delete the harness afterward** — that page's own warning at `:157-160` |
| **S3** | `agent_type` distinguishes the human's main-thread Bash call from Otto's | §3.2 — if it does not, the gate would stand in front of the human's own hands, which ends the feature | Same capture as S2: run a Bash command by hand, then have Otto run one, compare `agent_type` on the two payloads |
| **S4** | `PreToolUse` supports `permissionDecision: "ask"` and it reaches the human | The correct strength for floors 3 and 4. `docs/hook-events.md:68-109` source-extracts the `"deny"` branch specifically; `"ask"` is documented but not captured here | Extend the S2 harness to return `"ask"` once, observe whether a prompt appears |
| **S5** | `hooks.json` `matcher` accepts alternation (`"Write\|Edit"`) or requires separate entries | Registration shape only; cosmetic. `docs/hook-events.md:229-235` warns that a wrong registration fails **silently** — the reason this is a spike and not an assumption | Register both shapes, fire each tool once, see which logs |

**If S1 fails,** floor 2 falls back to the `git diff --name-only` subprocess (§2.2), which costs a `git` PATH
dependency and a process spawn. **If S3 fails,** the Bash-matcher checks narrow per §3.2's fallback. **If S2
fails,** floors 1a, 3 and 4 have no instrument at all and this spec reduces to floor 2 plus floor 1b — say so
out loud rather than shipping something that silently never fires.

---

## 9. The negative test — a hard requirement, not an appendix

**A gate nobody proved can fail is not a gate.** `feedback_robotinc_gate_discipline`, in Andrew's own words:
*a rule held only by discipline WILL rot silently — gate every rule, and negative-test every gate.*

New file: **`scripts/test-otto-floors.mjs`**, following the exact conventions of
`scripts/test-otto-payroll.mjs` and `scripts/test-no-unbounded-loop.mjs` — `record()`/`assert()`, synthetic
payloads, real filesystem I/O against a scratch config dir, **no mocking**, `N/N passed` and `process.exit(1)`
on any failure.

The hook must export `evaluate(payload, opts)` returning a structured decision
(`{decision, branch, floor, reason}`), exactly as `hooks/otto-payroll.mjs:271` does, so every assertion below
is deterministic and none of them requires a live session.

### 9.1 Mutation proofs — the deliberate violation and the named error

Each row states the mutation, and **the exact failure that must result**. A test that only asserts green is
not a negative test.

| # | Deliberate violation | Must produce |
|---|---|---|
| **M1** | `PreToolUse(Bash)`, `command: "git commit -m x"`, scratch repo with `.git/HEAD` = `ref: refs/heads/main` | `decision: 'deny'`, `floor: '1a'`, reason contains `never commits to main` |
| **M2** | Same command, `.git/HEAD` = `ref: refs/heads/feature/x` | `decision: 'allow'`, `branch: 'not-main'` — **the false-positive proof** |
| **M2b** | HEAD is `feature/x`, command is `git push origin main` | must ALLOW, branch `not-main` — pins the permanent, deliberate gap (§2.1): a command string names a destination, never a delivery, so this hook does not key on push destination at all |
| **M3** | M1 repeated in the same `session_id` | `decision: 'allow'`, `branch: 'denied-once'` — the escape hatch |
| **M4** | `PreToolUse(Write)`, content contains `sk-` + 24 chars | `decision: 'deny'`, `floor: '1b'`, reason names the pattern |
| **M5** | `PreToolUse(Write)`, content is a `package-lock.json` integrity field (`sha512-…`, 88 base64 chars) | `decision: 'allow'` — **the entropy-false-positive proof, and the one that keeps the gate installed** |
| **M6** | `SubagentStop` recording a `package.json` touch, then `PreToolUse(Task)` dispatching `robotinc:bitforge-engineer` | `decision: 'deny'`, `floor: '2'`, reason names `package.json` |
| **M7** | Same, but dispatching `robotinc:cipherplate-security` | `decision: 'allow'`, `branch: 'obligation-target'` |
| **M8** | Obligation recorded, `cipherplate-security` completes, then any dispatch | `decision: 'allow'`, `branch: 'obligation-cleared'` |
| **M9** | `PreToolUse(Bash)`, `command: "git push"`, no test observed this session | `decision: 'allow'` **with a flag written** — floor 3 must **never** deny. Assert the allow *and* assert the flag line exists |
| **M10** | `permission_mode: 'bypassPermissions'` + `command: "npm publish"` | `decision: 'allow'` with a floor-4 flag. Assert allow. |
| **M11** | `agent_type: 'some-other-plugin:agent'` (or whatever S3 establishes as "the human") | `decision: 'allow'`, `branch: 'foreign-dispatcher'` — **the never-gate-the-human proof** |

### 9.2 Fail-open proofs — the rows most likely to rot

These are the tests that matter in two years, because fail-open is the property a well-meaning future edit
quietly removes.

| # | Condition | Must produce |
|---|---|---|
| **F1** | Malformed JSON payload | `allow` |
| **F2** | `.otto-floors.json` corrupt / unparseable | `allow` |
| **F3** | Config dir unwritable | `allow` |
| **F4** | `.git/HEAD` missing or a detached-HEAD SHA | `allow` |
| **F5** | `tool_input` absent entirely | `allow` |
| **F6** | Any unexpected throw inside a check | `allow` |

### 9.3 Live red-proof — required before merge, not optional

The unit tests prove the predicate. They do **not** prove the hook is *registered correctly* — and
`docs/hook-events.md:229-235` documents that a mis-registered hook **fails silently, with no error anywhere a
human would see it.** That is exactly how this gate would ship dead.

So, once, by hand, in a scratch repo:

1. Register the hook. Create a branch `main`. Run `git commit`.
2. **Confirm the deny actually appears and that Otto quotes the reason back** — this is the proof the reason
   reached the model as a `tool_result`, i.e. `docs/hook-events.md`'s claim 3 holding in reality rather than
   in source.
3. Run the same commit again. Confirm it goes through.
4. Delete the scratch repo and the harness.

### 9.4 Gate the gate

`scripts/validate.mjs` must be extended, or this whole spec is itself held by discipline:

- **`EXPECTED_HOOK_FILES` at `scripts/validate.mjs:676-680` must gain `otto-floors.mjs`** — until it does,
  `validate.mjs:682` fails with *"unexpected files in hooks/"*. This is a **build blocker**, not a nicety.
- A new G-gate asserting `scripts/test-otto-floors.mjs` exists **and** that `hooks/hooks.json` registers
  `otto-floors.mjs` on every event the hook's own header claims. A hook that stops being registered must fail
  CI, not fail silently.
- The existing no-builtin-list scan (`validate.mjs:694-701`) already applies to every `hooks/*.mjs` — the new
  file inherits it free, and must not introduce a name list.

---

## 10. Build order

Strictly sequential — each step's output gates the next.

1. **S1, S2, S3** (§8). Read-only or throwaway-harness. **Nothing is written until these return.**
2. Report the spike results and re-confirm scope. If S2 or S3 failed, the shape of this spec changes and it
   comes back to design before it goes to build.
3. `hooks/otto-floors.mjs` — floor 1a only, `evaluate()` exported, fail-open throughout.
4. `scripts/test-otto-floors.mjs` — M1, M2, M3, M11, F1-F6. **Red first**: assert the tests fail against a
   deliberately broken predicate before they pass against the real one.
5. `validate.mjs` §9.4 changes. Confirm green.
6. §9.3 live red-proof, by hand.
7. Floor 2 (stages A and B), + M6, M7, M8.
8. Floor 1b, + M4, M5.
9. Floors 3 and 4 as flags, + M9, M10.

**Steps 1-6 are a shippable increment on their own.** Floor 1a alone — cleanly detectable, deny-once,
mutation-proved — is worth more than all four floors written as prose in a file billed every turn.

---

## 11. Open risks, raised by the architect

**11.1 — `PreToolUse(Bash)` is a new surface with a new blast radius.** Today every RobotInc hook fires on
rare events (`Task`, `SubagentStop`, session start). This one fires on every shell command any user runs in
any project. The fail-open discipline is what makes that safe, and it is exactly the property a future
"helpful" refactor removes. §9.2 is the defence; it must not be trimmed.

**11.2 — The obligation ledger can go stale in a way the user cannot see.** An obligation recorded and never
cleared will deny the *next* dispatch in that session, possibly long after the context that created it has
scrolled away. The TTL and the escape hatch bound the damage, but the deny reason must always name the
**trigger file and the robot that touched it**, or Otto is being interrupted by something he cannot place.

**11.3 — This spec cannot verify its own premise.** The claim is that gating beats prose because prose rots.
That is a claim about the future. The honest check is the ledger: after ~20 post-merge sessions, count floor-2
denies and compare against how many of those dispatches would have skipped security. **If the deny count is
zero, either the floors were never being violated — in which case finding #1 was theoretical and this gate
bought nothing — or the gate is not firing.** Those two look identical from the outside and only the live
red-proof (§9.3) distinguishes them. **That check belongs in the release, not after it** — same conclusion,
same reasoning, as `docs/spec-dials-contract-22.15.0.md` §7.3.

**11.4 — Floor 3 will look like a failure to anyone who reads the table quickly.** It is the floor most people
would most want gated, and it is the one this spec declines to gate. That decision should be restated out loud
at review rather than buried in §2.5, because the pressure to "just block the push if no tests ran" will
return, and the answer is the same each time: the signal cannot support it, and a wrong block costs the whole
gate.
