# Spec — Flow mode (v22.15.0)

**Status:** design complete; build **not recommended yet** — see §1.5 and §8. No agent, skill, hook or script
was modified by this pass.
**Author:** Vector (Architect) · **Date:** 2026-07-31 · **Branch:** `feature/pace-and-waves`
**Answers:** the anchor's *"or have an 'iterative mode' to help users get into a flowstate."*

> **Line-number note.** `agents/otto-foreman.md` line numbers below were read live and are exact — that file
> is not in Bitforge's concurrent edit set. The thirteen `agents/*.md` files **are** being edited right now, so
> they are cited by **anchor text**, never by line. Same discipline as
> `docs/spec-dials-contract-22.15.0.md` §4.2: *match on the heading text, not a line number — the numbers have
> already drifted once during this release.*

---

## 1. Is flow mode even the right fix? — measured, not reasoned

Otto asked for this to be answered from `otto-ledger.log` rather than from first principles. It was. **The
measurement changed my recommendation, and it also invalidates a claim in my own earlier spec.**

Source: `C:\Users\andre\.claude\otto-ledger.log`, 659 lines, 2026-07-15 → 2026-08-01, 100% parsed.
Tiered era (first `tier=` line onward, 2026-07-23): 249 dispatches, 23 sessions.

### 1.1 First, a correction: `duration_ms` is corrupt in the tail

| Test | Result |
|---|---|
| Dispatches claiming a start **before the ledger's own first line** | **7 / 659** |
| Dispatches claiming a duration **>10× the gap since the previous completion** | **136 / 658** |
| Dispatches claiming **>90 minutes** | **79 / 659 (12.0%)** — carrying **87.2%** of all claimed busy time |
| Longest single "dispatch" | **4,175 minutes — 69.6 hours** (Bitforge, WORKSHOP, 2026-07-31) |

`hooks/otto-trace.mjs:217-253` derives duration as `last transcript timestamp − first transcript timestamp`.
When a subagent transcript spans more than one run, that span is not a dispatch duration. **A 69-hour dispatch
did not happen.** The field is sound for short runs and unusable for the tail.

> **This invalidates the headline measurement in my own `docs/spec-dials-contract-22.15.0.md` §0**, which read:
> *"the median durations (WORKSHOP 22.1 min vs T3 16.2 min), the dial is both inverted and rarely turned down.
> This spec fixes the inversion."* **On duration, the inversion was an artifact of the corrupt tail.** With
> implausible rows excluded the tiers order correctly: WORKSHOP 6.3m · T1 3.7m · T2 11.5m · T3 14.3m — and
> excluding Bitforge entirely, 4.9 / 3.7 / 7.9 / 10.8. Monotonic. I got that wrong and it is in a shipped spec.

### 1.2 But the inversion is real — on the field that survives

`tokens` is the final message's own usage snapshot (`hooks/otto-trace.mjs:121-143`), bounded by the context
window, so it cannot inflate 36× the way a timestamp span can. It is not perfectly clean — a transcript
spanning runs inflates it too — but it is bounded, and the picture is consistent:

| Tier | n | Median tokens | Mean tokens |
|---|---|---|---|
| `WORKSHOP` | 52 | **138K** | 224K |
| `T1` | 15 | 53K | 62K |
| `T2` | 92 | 113K | 135K |
| `T3` | 73 | 156K | 163K |

**`WORKSHOP` costs more than `T2` and nearly as much as `T3`.** The dials release's premise survives on
better evidence than the evidence it was written on. Worth correcting the record rather than quietly letting
the right conclusion stand on the wrong number.

### 1.3 The waiting is mostly serialisation. Measured.

Completion timestamps are written by the hook at `SubagentStop` (`new Date()`), so unlike duration they are
trustworthy. Clustering completions tells us whether dispatches ran together:

| Window | Clusters (tiered era) | Cluster-size histogram | Dispatches landing with another |
|---|---|---|---|
| 120s | 194 | `{1: 150, 2: 36, 3: 7, 6: 1}` | **99 / 249 (39.8%)** |

**150 of 194 clusters are a single dispatch.** Sixty percent of dispatches ran alone. Distinct robots per
session runs `1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 4, 4, 4, 5, 6, 7, 8, 9, 11, 13` — the mode is one to four.

> My first analysis pass reported "77.8% of busy time recovered by concurrency." **That was entirely the
> corrupt-duration artifact** — inflated durations reach backwards and overlap everything. Stated here because
> a wrong number I caught myself is still a number that was briefly in this analysis.

### 1.4 And a third thing, which nobody named: re-dispatch churn

| Consecutive same-robot run length | Count |
|---|---|
| 1 | 147 |
| 2 | 23 |
| 3 | 9 |
| 4 | 3 |
| 5 | 2 |
| 7 | 1 |

**56 of 249 dispatches (22.5%) sit inside a run of three or more consecutive calls to the same robot** —
and **47 of those 56 are Bitforge.** That is the self-healing loop and the re-dispatch spiral, and it is
exactly what the dials release's *"capped at 2 cycles at `gear=small-change`, 3 at `WORKSHOP`/`T1`, 5 at
`T2`/`T3`"* (`agents/bitforge-engineer.md`, anchor: *"Before declaring done, run the project's
lint/typecheck/build"*) was aimed at. Independent confirmation the cap was well-aimed — and, per my dials
audit finding #3, evidence the cap's **5** at `T2`/`T3` is the wrong number, since Otto's own ladder fires at
three.

### 1.5 The verdict Otto asked for, plainly

**Serialisation is the bigger half. Flow mode is the smaller half — and smaller than my own earlier spec
implied.**

| Source of waiting | Size | The mechanism that fixes it |
|---|---|---|
| **Serialisation** — 60% of dispatches ran alone | **Largest** | **Waves** (`agents/otto-foreman.md:112-123`) |
| **Re-dispatch churn** — 22.5% inside a 3+ run, 84% of it Bitforge | **Middle** | The cycle cap, already written, unshipped |
| **Rigor depth** — `T3` − `WORKSHOP` ≈ 8 min, ~18K tokens median | **Smallest** | The dials release; flow mode |

**I would rather ship one mechanism that works than two that split the credit** — Otto's framing, and I agree
with it. Waves is that mechanism.

**Flow mode's honest value is not speed. It is *tone*.** The measured saving is real but modest; what it
actually buys is a crew that stops handing back a spec when the human wanted a nudge. That is worth building
— but it is a second-order win and it should not be sold as the fix for hours of waiting.

> **The sequencing consequence, and it is the recommendation:** flow mode floors Scale and Rigor to
> `WORKSHOP`. **`WORKSHOP` currently costs 138K median tokens — more than `T2`.** Flooring to a tier that is
> not yet cheap saves nothing. Flow mode is a *multiplier* on the dials release, and the dials release's
> effect is **unmeasured** (it is uncommitted as of this writing). Ship waves, ship dials, re-read the ledger
> after ~20 post-merge `WORKSHOP` dispatches — the check `docs/spec-dials-contract-22.15.0.md` §7.3 already
> owes — and **build flow mode only if `WORKSHOP` has actually come down.** See §8.

---

## 2. How it turns on and off

### 2.1 Rejected options, with reasons

| Option | Why not |
|---|---|
| **A slash command (`/flow`)** | Violates the standing principle at `agents/otto-foreman.md:220-225`: *"If they had to know `/otto` existed, you have already failed them."* A mode nobody discovers is a mode nobody uses. |
| **A profile field (`flowMode: true`)** | **Actively dangerous.** `otto-profile.json` is persistent across sessions. A mode that floors verification must not be able to outlive the session that asked for it (§4). This is the single worst option on the list. |
| **Silent inference from the human's phrasing** | This codebase has killed a natural-language classifier **twice** — the done/shipped detector (`agents/otto-foreman.md:151-157`) and the terminal-clear detector. Entering a verification-flooring mode on a guess repeats that mistake with higher stakes. |

### 2.2 The design: Otto offers, the human accepts. Never inferred into.

**The distinction that keeps this out of classifier territory: inference may trigger an *offer*. Only a human
yes flips the mode.** That is the same shape as the seat question and the routine offer — both proven, both
already in the file, neither writes state without a yes.

**Two doors in, one rule.**

**Door 1 — the human says so.** Any of *"let's iterate," "quick loop," "flow mode," "stop gold-plating," "just
poke at this with me," "don't write me a spec."* No command, no syntax, no vocabulary to learn. Otto confirms
in one line and starts.

**Door 2 — Otto notices and offers, once.** The observable signature, all three from state Otto already has:

- Three or more consecutive dispatches to the **same robot** on the **same files** — the churn signature §1.4
  measured at 22.5%, readable from `.claude/otto-state.md`'s own upserted lines.
- The human redirecting or correcting twice in a row.
- An `answer`/`small-change` gear ask that Otto is about to answer with an artefact.

One line, in the existing offer grammar (`agents/otto-foreman.md:239-258`):

> *We're going round on this — want me to drop into iterate mode? One robot at a time, no write-ups, nothing
> release-grade until you say ship.*

**And it obeys the offer rules already written at `:249-258` for free** — one line, one offer, offer-then-move-on,
and *"a no is permanent for the session."* No new machinery.

**Out is cheaper than in.** *"ok, ship it," "back to normal," "properly this time"* — any of them, plus the
four automatic exits in §4. Otto says one line when it ends, always, because a mode that ends silently is a
mode the human thinks is still on.

---

## 3. What actually changes — per file, per line, per character

### 3.1 The mode is exactly three dials Otto already has words for

This is the design's whole economy. Flow mode introduces **no new vocabulary**. It is a set of values for
existing dials:

| Dial | Normal | Flow mode | Where the dial already lives |
|---|---|---|---|
| **Rigor** | Otto's judgment | `tier=WORKSHOP`, always | `agents/otto-foreman.md:623-636` |
| **Scale** | up to the whole floor | **one robot per ask**, never a wave of 3 | `agents/otto-foreman.md:602-621` |
| **Artefacts** | per gear | **off** — no spec doc, no `TASKS.md`, no token sheet | the three `gear=answer`/`small-change` bullets the dials release added to Vector, Patchbay and Cathode |
| **Goal-anchor capture** | fires on feature/build | **suppressed** — flow mode is `answer`/`small-change` territory by definition | `agents/otto-foreman.md:647-650` |

**Nothing in the 13 `agents/*.md` files changes.** They already carry the tier vocabulary from the dials
release; flow mode simply means Otto sends `tier=WORKSHOP` every time. **That is the entire reason this design
is affordable** — the receivers were taught last release, and this release only changes what the dispatcher
puts in the dispatch.

### 3.2 The character budget — `agents/otto-foreman.md` only

Measured live:

```
agents/otto-foreman.md   67,256 chars      G9 ceiling 67,500 (scripts/validate.mjs:583)
                                           headroom      244
                                           less floors-gate §7 fix   −23
                                           available                 221
```

**Estimated flow-mode prose: 400–480 chars** — a short subsection under `### Scale`, naming the two doors,
the three floored dials, and the four exits. **It does not fit in 221.**

**What pays for it — a pure deletion, no relocation, no risk.** `agents/otto-foreman.md:207-209`:

> *(Vector's spec set the written copy's date off in `⟨…⟩`; this uses plain `(…)` instead — same visual
> separation, zero rendering risk, and this repo has a standing preference for near-universal glyphs over
> exotic Unicode in anything rendered. **Say so if the other bracket was actually wanted.**)*

**293 characters asking Andrew a question he answered months ago.** It is a note-to-reviewer left in a
production system prompt, billed every turn since. Deleting it is not a trim of live doctrine — it is removing
a resolved TODO.

| | chars | running headroom |
|---|---|---|
| today | — | 244 |
| − floors-gate `:610` fix | +23 | 221 |
| − delete `:207-209` footnote | −293 | **514** |
| − flow mode prose | +480 | **34** |

**That works, but 34 characters of slack is not a margin.** The proper answer, if flow mode is built:

> **Move `agents/otto-foreman.md:194-205` — the `otto-state.md` header-comment template, 1,126 chars — into
> `hooks/otto-state.mjs`, which already writes that file.** It is once-per-project boilerplate billed on every
> turn, and the hook that emits it is the natural home. That recovers **1,126 chars**, taking headroom to
> ~1,160 and buying flow mode ten times over. **Out of scope for this spec; named as the correct next trim.**
> G9 is a ratchet — the ceiling never rises; only the file shrinks.

### 3.3 Where flow mode's *state* lives — and why not in the profile

Session-scoped, in Otto's own context, **written nowhere.**

- **Not `otto-profile.json`** — persistent, and §4 exists to stop persistence.
- **Not a hook or a state file** — a mode that survives a crash is a mode that survives a session, which is
  the failure this design is built against.
- **`.claude/otto-goal.md` is the one legitimate touchpoint, and only negatively**: flow mode suppresses
  goal-anchor capture, so an active anchor and flow mode are mutually exclusive by construction. If an anchor
  is `status: active`, flow mode is not available — you are in a build, and a build is not a flow.

**If flow mode is forgotten because the context compacted, it is off.** That is the correct default and it is
free.

---

## 4. How it ENDS — the part that matters most

**A mode that floors verification and then quietly persists into a release is how untested work ships.** Four
exits, three of them automatic, none of them requiring the human to remember anything.

| # | Exit | Trigger | Behaviour |
|---|---|---|---|
| **E1** | **A ship word** | *ship · merge · deploy · release · push · publish · send · go live* | **Hard exit, immediately, before the act is routed.** Not a suggestion. |
| **E2** | **A gear change** | The ask sorts to `feature` or `build` | Hard exit. Flow mode is `answer`/`small-change` territory by definition; a build gets the goal anchor and the anchor and flow mode are exclusive (§3.3) |
| **E3** | **A floor fires** | The floors gate denies, or a one-way door appears | Hard exit. Flow mode does not survive a floor event — see §5 |
| **E4** | **Session end** | Any new session | Off by construction. Never written down, so never restored |

### 4.1 The exit is not a state flip — it is a handover

**E1 is the load-bearing one, and it must not merely turn a flag off.** Everything built in flow mode is
`WORKSHOP`-verified by construction, which is to say: **not verified for release.** The exit therefore owes
the human a list.

**And the mechanism for that already exists. `skills/release-checklist` is the exit.**

Its trigger, verbatim (`skills/release-checklist/SKILL.md:11-14`): *"You are about to merge to `main`… deploy
to production… release or publish anything the human cannot unsee or undo."* And its `Size` section, added in
the dials release (`:20-24`), already says the words this design needs:

> **This is Tempo, not Rigor — the trigger above is the same at every tier, and "Do not skip this on
> confident changes" stays word-for-word.** A one-way door does not get cheaper because the dispatch said
> `WORKSHOP`.

**So E1 requires zero new mechanism: a ship word exits flow mode and invokes `release-checklist`, which is
tier-blind by its own design.** That is the whole exit.

> **One dependency, flagged.** My dials audit finding #5 found that skill's `description:` was narrowed to
> *"Use before a merge to main, a deploy, a publish, or anything outbound,"* orphaning its own feature-branch
> rung. **Flow mode's exit rides on that skill's trigger being right.** If finding #5 is not fixed, E1 fires
> on a merge to `main` but not on a feature-branch merge — and a feature-branch merge is exactly how flow-mode
> work escapes. **Fix #5 before building flow mode**, or E1 has a hole in it.

### 4.2 What must be re-run before flow-mode work can merge

Named explicitly, because "it was WORKSHOP" is not a status anyone can act on:

1. **Glitchtrap at the tier the change actually deserves** — flow mode ran his `WORKSHOP` row (*"The happy
   path and the one failure mode most likely to bite. Two or three tests, run once"*). A merge needs his `T2`
   row at minimum: *"Boundaries and failure modes across the touched surface. The full suite, once."*
2. **Cipherplate, if anything touched a dependency, auth or payments** — his own bullet already fires *"at any
   tier if the change itself adds, bumps, or reaches one,"* so this is not new; it is a reminder that flow
   mode never suppressed it (§5).
3. **`release-checklist` in full** — per E1.

**Otto states these three at the exit, in one line each, drawn from `.claude/otto-state.md`'s own record of
which robots ran.** Not a new file. Not a new artefact. The state file already knows.

---

## 5. Tempo is untouched — by construction, not by assertion

Otto's `verify=` requires this shown structurally. Here is the structural argument, in three steps.

**Step 1 — flow mode's entire expressible state is a 3-tuple.** From §3.1: `(tier, robots-per-ask,
artefacts-on|off)`. There is no fourth element. Any behaviour flow mode can produce is a function of those
three values and nothing else.

**Step 2 — none of the four floors is a function of any element of that tuple.** Enumerated:

| Floor | Depends on | Reachable from the tuple? |
|---|---|---|
| 1 · never commit to `main`, never a secret in a file | branch name; file content | **No** |
| 2 · security fires on dependencies, auth, payments | whether a dep/auth/payment path was touched | **No** |
| 3 · a real test pass before anything ships | whether a ship act is occurring | **No** |
| 4 · a human yes on every one-way door | reversibility of the act | **No** |

Reversibility, branch names, file paths and dependency manifests are properties of **the work**, not of **the
dial**. The tuple cannot address them. There is therefore **no assignment of flow-mode state that changes a
floor** — not "we chose not to," but "there is no value to choose."

**Step 3 — and the enforcement layer is out of reach entirely.** Once
`docs/spec-floors-gate-22.15.0.md` ships, the floors are enforced by `hooks/otto-floors.mjs`, a **PreToolUse
hook**. Flow mode is prompt state in Otto's context. **A hook does not read Otto's context.** The gate
evaluates `tool_input`, `.git/HEAD`, `permission_mode` and its own ledger — none of which flow mode can write
to. **Flow mode cannot reach the enforcement layer even in principle.** That is the strongest form of this
guarantee and it is why the floors gate should ship first.

**Step 4 — the one place a human would expect a conflict, made explicit.** `agents/*.md`'s `### Tempo`
section (anchor: *"You are not a fast intern"*) and the four-floors paragraph (anchor: *"Four floors never
dial down, at any gear or tier"*) are **not edited by this spec**. Flow mode adds text under `### Scale` in
`agents/otto-foreman.md` only. The two regions do not overlap, and the floors paragraph's own words —
*"at any gear or tier"* — already cover a mode that only sets gear and tier.

> **And the inversion is worth stating out loud, because it is counterintuitive:** flow state is precisely the
> condition in which a human approves a one-way door without reading it. **Flow mode is the mode where the
> human yes matters most, not least.** E3 exists for that reason: a floor event does not pause flow mode, it
> **ends** it.

---

## 6. The failure mode I would bet on

**Flow mode becomes the default, and nobody notices for six weeks.** Andrew turns it on during a Monday
iteration session, it works, it feels good, and the exits — all four of which depend on either a ship word or
a gear change — never fire because the work never quite reaches a ship and never quite becomes a build. Three
weeks in, "iterate mode" is just how the company runs. `WORKSHOP` climbs from 21% of dispatches toward 90%,
which looks like the dials release succeeding and is actually the tier vocabulary collapsing into a single
value that no longer distinguishes anything. Glitchtrap has been writing two tests per change for a month.
Then something ships that was never verified above `WORKSHOP`, the post-mortem says *"but we were in iterate
mode,"* and the honest answer is that nobody chose that — the mode chose it by outlasting the intent behind
it. **The tell is measurable and cheap: `WORKSHOP` share in `otto-ledger.log` crossing ~60% while `T2`/`T3`
collapse together.** The structural guard is §3.3 — flow mode is never written to disk, so it dies at every
session boundary and must be re-asked for — and that guard is the single thing in this design I would refuse
to trade away for convenience, because every request to make flow mode "stickier" is a request for exactly
this failure.

---

## 7. What this spec deliberately does NOT do

| Not doing | Why |
|---|---|
| Change any of the 13 `agents/*.md` | They were taught the tiers last release. Flow mode changes what the dispatcher *sends*, not what receivers *know*. |
| Add a slash command | §2.1. The human must never have to learn the product. |
| Persist anything | §3.3, §6. Persistence is the failure mode. |
| Touch `### Tempo` or the four floors | §5. By construction. |
| Add a hook | Flow mode is judgment, not enforcement. Hooks are for floors. |
| Speed up individual dispatches | §1.5. That is waves' job, and waves is the bigger half. |

---

## 8. Recommendation, and the order

**Do not build flow mode yet.** Three things should land first, and two of them change this design if they go
badly:

1. **Waves.** §1.3 measured 60% of dispatches running alone. That is the bigger half of Andrew's *"hours of
   waiting,"* and it is already written at `agents/otto-foreman.md:112-123`. Ship it; measure it.
2. **The dials release, then the §7.3 re-measurement.** Flow mode floors to `WORKSHOP`. **`WORKSHOP` currently
   costs 138K median tokens — more than `T2`'s 113K.** Until that number comes down, flow mode floors to a
   tier that is not cheap and delivers nothing. **This is the gate: ~20 post-merge `WORKSHOP` dispatches, then
   re-read the ledger.**
3. **Dials audit finding #5** — `release-checklist`'s narrowed `description:`. §4.1: flow mode's exit rides on
   that trigger. Fix it, or E1 has a hole exactly where flow-mode work escapes.

**Then build flow mode, in one pass:** §2's two doors, §3.1's three dials, §4's four exits, ~480 chars in
`agents/otto-foreman.md`, paid for by deleting the 293-char resolved footnote at `:207-209`.

**And fix the ledger.** `duration_ms` is wrong for 12% of rows and those rows carry 87% of the claimed time
(§1.1). Every measurement this release has made — mine included — was made on that field. **It is one guard in
`hooks/otto-trace.mjs:217-253`:** if a computed span exceeds a sanity ceiling, or reaches back before the
subagent was dispatched, write no duration rather than a fabricated one. That file's own header already sets
the standard — *"never log a fabricated 0 standing in for 'unknown'"* — and a 69-hour duration is the same
lie with a bigger number.

> **If I had to name the one change that would have caught this sooner:** a validator on `otto-ledger.log`
> asserting no row's `duration_ms` exceeds the wall-clock distance to the previous row by more than a fixed
> factor. It would have failed on day one, and two specs — mine and the spend report's — would have been
> written on real numbers. **One change, not five.**
