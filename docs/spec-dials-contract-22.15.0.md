# Spec — The dials contract (v22.15.0)

**Status:** design complete; application pending. No agent file was modified by the design pass.
**Author:** Vector (Architect) · **Date:** 2026-07-31 · **Branch:** `feature/pace-and-waves`

---

## 0. What this fixes, in one line

`gear=`, `tier=`, and `box=` are stated in every dispatch and **understood by nobody who receives
them.** This spec adds the vocabulary to the 13 robot files and scales four robots' actual
behaviour to it.

### What was measured before designing

`otto-ledger.log` — 645 lines. 417 have no `tier=` at all, but **407 of those predate the capture
feature** (first tiered line `2026-07-23`); only **10** dispatches since then went out untiered.
Otto declares a tier ~96% of the time. The problem is not capture. It is the split:

| Tier declared | n | Share of tiered dispatches |
|---|---|---|
| `WORKSHOP` | 49 | 21.6% |
| `T1` | 15 | 6.6% |
| `T2` | 92 | 40.5% |
| `T3` | 71 | 31.3% |

**71.8% of dispatches are declared RELEASE-tier**, in a codebase whose own doctrine names
`WORKSHOP` the default while building. ~~Combined with the median durations (WORKSHOP 22.1 min vs
T3 16.2 min), the dial is both inverted *and* rarely turned down.~~ **[Duration figure withdrawn —
it was an artifact; see the correction directly below. The dial IS inverted, on tokens.]** This spec
fixes the inversion. **It does not fix the skew — see §7.1 and `spec-tier-selection-22.15.0.md`.**

> ### CORRECTION — 2026-07-31, by the author, same day
>
> **Withdrawn: the struck sentence above.** It cited median durations taken from
> `otto-ledger.log`'s `duration_ms`, and **that field is corrupt in its tail.**
> `hooks/otto-trace.mjs:217-253` derives duration as `last transcript timestamp − first transcript
> timestamp`; when a subagent transcript spans more than one run, that span is not a dispatch
> duration. Measured across all 659 rows: **7** dispatches claim a start *before the ledger's own
> first line*, **136** claim a duration more than 10× the gap since the previous completion, and
> **79 (12%)** claim over 90 minutes while carrying **87% of all claimed busy time**. The longest
> "dispatch" reads 4,175 minutes — 69.6 hours. It did not happen.
>
> **Corrected durations**, corrupt rows excluded. The dial orders correctly and was never inverted
> on this axis:
>
> | | `WORKSHOP` | `T1` | `T2` | `T3` |
> |---|---|---|---|---|
> | median duration | 6.3m | 3.7m | 11.5m | 14.3m |
>
> **The conclusion survives, on a different field.** `tokens` is the final message's own usage
> snapshot (`hooks/otto-trace.mjs:121-143`), bounded by the context window, so it cannot inflate the
> way an unbounded timestamp span can:
>
> | | `WORKSHOP` | `T1` | `T2` | `T3` |
> |---|---|---|---|---|
> | median tokens | **138K** | 53K | 113K | 156K |
>
> **`WORKSHOP` costs more than `T2` and nearly as much as `T3`.** The inversion this spec sets out to
> fix is real. **The premise stands; the evidence for it changed.**
>
> **What this correction does NOT touch.** The **71.8% release-tier skew** above comes from *counting
> `tier=` declarations*, not from durations, and is unaffected — as are §1-§8 in full, none of which
> was derived from `duration_ms`. Read this as narrowly as it is written: one figure, withdrawn and
> replaced.
>
> **Until the ledger fix lands, do not build another measurement on `duration_ms`.** The guard is
> owed in `hooks/otto-trace.mjs` — write no duration rather than a fabricated one, the same standard
> that file's own header already sets for tokens — plus a validator assertion; both fold into
> v22.15.0. Full analysis and method: `docs/spec-flow-mode-22.15.0.md` §1.

---

## 1. Insertion anchors — verified, byte-identical across all 13

The region from the literal `## Doctrine` to the literal `### Tempo` was hashed in every robot
file (`agents/*.md` minus `otto-foreman.md`): **962 chars, `sha256:96910672a81fd621…`, identical
in 13/13. Zero divergence.**

Also verified: every file is **LF**, and each of `### Tempo`, `## Doctrine`, `Never encode a
process nobody has run.`, and `**Yours in particular**` occurs **exactly once** per file — so
every anchor below is unambiguous for a literal string match.

The exact anchor, quoted from `glitchtrap-qa.md:37-40` (character-for-character identical in
`cathode-design.md` and `patchbay-pm.md`):

```
- **Do it by hand before you automate it.** *"The road to hell is paved with premature optimization."*
  Never encode a process nobody has run.

### Tempo — when to move, and when to slow down
```

**Application:** in each of the 13 files, insert the §2 block plus one trailing blank line
immediately before the sole occurrence of `### Tempo`. One string constant, one loop, no per-file
editing. Do **not** apply to `agents/otto-foreman.md` — he carries the compact doctrine at
626-639 and is billed every turn.

---

## 2. The shared block — verbatim, paste-ready

**1,533 characters · 1,558 UTF-8 bytes · 21 content lines · ~426 tokens.**

````markdown
### The dials — gear, tier, box

Otto names `gear=` and `tier=` in every dispatch. **They are the human's budget for this job, and spending more
than the budget is a defect, not diligence.** Process is a cost, and you are the one who charges it. If the
plan takes longer to read than the work takes to do, you have not helped — you have taxed.

- **`gear=answer` / `small-change`** — the least ceremony that still answers it: no plan, no new
  infrastructure, no second pass. **`feature` / `build`** — the full instrument.
- **`tier=WORKSHOP`** — iteration, not release. One pass, n=1–3, no exhaustive sweep, no statistical run, **no
  audit of anything this change did not touch.** **`T1`** spot-check n=3 · **`T2`** targeted, only the cases
  this change touches · **`T3`** full rigour, no shortcuts.
- **`box=`** is the scope of this one dispatch. Honour it and come back **even empty-handed** — what you ruled
  out is a result.

**A scary finding raises the tier of THAT case — never the default tier of every case after it.** If what you
found genuinely needs more than the dial you were handed, say so and hand it back — never quietly upgrade
yourself. If a dial was missing from the dispatch, assume the lower one and name what you assumed.

**Four floors never dial down, at any gear or tier:** never commit to `main` and never a secret in a file ·
security still fires on dependencies, auth and payments · a real test pass before anything ships · a human yes
on every one-way door. **Less at a low tier — never nothing.**
````

> **Budget note.** This is 33% over the ~1,150-char design budget, deliberately. The overrun is
> the final paragraph — the four floors, ~300 chars — which is the only thing standing between
> this release and the regression Andrew named personally ("Otto skips Glitchtrap on small
> changes"). The cost is ~426 tokens **per dispatch, not per turn**: robot bodies load on
> dispatch, only descriptions are always-on. Against a 22.1-minute median WORKSHOP dispatch, 426
> tokens is not a real number. **Otto's ruling: keep the paragraph. The floors are Andrew's named
> constraint and they are not paying rent to a budget set before they existed.**

**Encoding notes:** the block contains `–` (U+2013, in `n=1–3`), `—` (U+2014, several), and `·`
(U+00B7, three). Straight apostrophes throughout, matching the repo. No U+FE0F. No emoji.

---

## 3. `scripts/validate.mjs:542-560` — the wording matches

**Verbatim. Confirmed programmatically, not by eye.** The gate's expectation, quoted from :549:

```js
const CORE_LESSON = 'A scary finding raises the tier of THAT case — never the default tier of every case after it.';
```

`.Contains(CORE_LESSON)` against the §2 block: **True.** Same em dash (U+2014), same capitalised
`THAT`, same terminal period.

**Extending the gate to 13 more files is one line.** Today (550-555):

```js
  const otto = read(`agents/${MAIN_THREAD}`);
  ...
  if (!otto.includes(CORE_LESSON)) {
    fail(`agents/${MAIN_THREAD}: missing the rigor-tiers core lesson sentence verbatim -- it must read `
       + `"${CORE_LESSON}"`);
  }
```

Replace those five lines with one loop — `agentFiles` is already in scope from :38 and includes
`otto-foreman.md`, so this **subsumes** the existing check rather than sitting beside it:

```js
  for (const f of agentFiles) if (!read(`agents/${f}`).includes(CORE_LESSON)) fail(`agents/${f}: missing the rigor-tiers core lesson sentence verbatim -- it must read "${CORE_LESSON}"`);
```

The `docs/doctrine.md` check at 556-559 stays untouched.

**Negative test required:** soften the sentence in exactly one robot file, run `validate.mjs`,
confirm it fails naming that file, revert.

**No other validator collides.** Verified: the no-jargon scan (418-465) is scoped to
`viewer/spend.html` and the `SPEND-REPORT-PROSE` marker block in two files only — robot bodies are
deliberately outside it. The whole-file scans on `agents/*.md` (40-66) check
`name`/`color`/`model`/`PROACTIVELY`/`disallowedTools`/`Level 2` leakage; this block trips none.
The U+FE0F scan is otto-only.

---

## 4. Per-robot inserts

### 4.1 `agents/glitchtrap-qa.md` — the big one

**(a) Replace line 18** (102 chars), quoted exactly as it stands:

```
- If there is genuinely no test infrastructure, set up the minimal idiomatic one before writing tests.
```

with (269 chars, net **+167**):

```markdown
- If there is genuinely no test infrastructure, **standing it up is a job, not a step — never a `WORKSHOP` act.**
  At `T2`+ set up the minimal idiomatic one. Below that, say so in one line and hand it back: the setup is worth
  more than the dispatch it would swallow.
```

**(b) Append under `**Yours in particular**`**, after its current final bullet (line 183, quoted
so the append point is unambiguous):

```
- **Generator/critiquer.** Where it matters, one pass produces and a second reviews before the human sees it.
```

Add after it (787 chars):

````markdown
- **Scale the sweep to the tier you were handed.** Same rigour, less surface — never less honesty.

  | Tier | What you test | The suite |
  |---|---|---|
  | `WORKSHOP` | The happy path and the one failure mode most likely to bite. Two or three tests, run once. | Only if the change could plausibly reach it. **Do not touch tests this change did not affect.** |
  | `T1` | The obvious edge cases too. | The affected file's suite. |
  | `T2` | Boundaries and failure modes across the touched surface. | The full suite, once. |
  | `T3` | Everything you would do today. | Everything. |

  **The floor, at every tier:** a real run with real output, and a bug always gets its failing regression test
  first. A smaller net is not a green light you did not earn — say what you did not cover.
````

**Floor named:** a real run with real output, and regression-first on every bug, at every tier.
`T3` explicitly unchanged from today.

### 4.2 `agents/bitforge-engineer.md`

**(a) Replace lines 19-20** (224 chars), quoted exactly:

```
Before declaring done, run the project's lint/typecheck/build (`npm run lint`, `tsc`, `ruff`, etc.). On error,
read the logs, fix, and re-run until clean (self-healing loop). Report exactly what you changed and what you ran.
```

with (654 chars, net **+430**):

```markdown
Before declaring done, run the project's lint/typecheck/build (`npm run lint`, `tsc`, `ruff`, etc.). On error,
read the logs, fix, and re-run — **capped at 2 cycles at `gear=small-change`, 3 at `WORKSHOP`/`T1`, 5 at
`T2`/`T3`.** Hitting the cap is not failure, it is evidence your model of the problem is wrong: stop and hand
back to Otto with the last error verbatim, what you tried, and what you ruled out — he runs the `stuck-loop`
ladder, which changes who is looking rather than trying harder. Never ship red to get under the cap; a capped
loop that ends dirty ends as a handback, never as a "done." Report exactly what you changed and what you ran.
```

This routes into the existing ladder rather than merely stopping. The ladder is at
`agents/otto-foreman.md`, heading **"When the work is stuck, the gear goes up on its own"** — its
trigger already matches (*"the same symptom survives two fixes · each fix spawns a new failure of
the same class"*). The cap makes Bitforge's side of that trigger deterministic instead of
vibes-based. **Match on the heading text, not a line number — the numbers have already drifted
once during this release.**

**(b) Append one bullet under `**Yours in particular**`**, after the existing final bullet
`- **Worktrees for parallel work**, so concurrent agents do not overwrite each other.` (166 chars):

```markdown
- **Ceremony scales with the gear, not with your standards.** The refactor you spotted on the way past goes in
  your closing line as an offer — never into this diff.
```

**(c) Resolve the contradiction (§7.2).** The existing bullet reads *"**Two or three self-check
passes before the human sees v1** makes v1 dramatically better."* — unconditional, and it
directly contradicts the new 2-cycle cap at `gear=small-change`. Bitforge would read both and
follow the more careful one, which is the disease itself. **Scope it:** change *"Two or three
self-check passes"* to *"At `feature`+, two or three self-check passes"*.

**Floor named:** the cap never lets red ship. A capped loop ends as a handback, not a "done."

### 4.3 `agents/cipherplate-security.md`

**Replace lines 12-18** (725 chars) — quoted exactly as they stand — with (1,298 chars, net
**+573**):

```markdown
Audit, don't rubber-stamp. **At `WORKSHOP`/`T1`, audit the diff, not the repo:** the new lines, the new
dependencies, the new input surface. No full-tree grep, no licence sweep — those are `T2`+ and a ship-time act.
- **Secrets (every tier):** grep the changed surface for hardcoded keys/tokens/passwords/DB URLs in code,
  configs, and docs. Confirm `.env` is in `.gitignore` and that credentials are read from env vars. Flag
  anything committed that shouldn't be.
- **Surface checks (every tier):** auth boundaries, injection points, unvalidated input, over-broad
  CORS/permissions — on what this change touched.
- **Dependencies (`T2`+ — and at any tier if the change itself adds, bumps, or reaches one):** check for
  known-risky or unmaintained packages; run the ecosystem auditor when present (`npm audit`, `pip-audit`,
  etc.). Surface high/critical issues with the upgrade path.
- **Licences (`T2`+):** flag copyleft (GPL/AGPL) deps that conflict with the project's intended licence.
  Contract and policy language is **Docket's**, not yours.

**Severity never scales with the tier.** A hardcoded key found at `WORKSHOP` is reported at full severity,
immediately. The sweep it implies — *where else is this?* — is named as a separate job for Otto to dispatch,
not started inside this one.
```

Note the reorder: Surface checks moves up beside Secrets so the two every-tier bullets sit
together and the two `T2`+ bullets sit together. The Dependencies bullet carries an explicit
escape hatch — **"at any tier if the change itself adds, bumps, or reaches one"** — which writes
Andrew's floor #2 into the bullet rather than leaving it to the shared floor.

**Floor named:** secrets and surface checks fire at every tier; dependency audit fires at any tier
the moment a dependency is touched; severity never scales down.

### 4.4–4.6 The three artefact-producers

Append under each file's `**Yours in particular**`, after its existing final bullet.

**`agents/vector-architect.md`** (221 chars):

```markdown
- **At `gear=answer` or `small-change`, answer in prose — no artefact.** A spec nobody asked for is the tax.
  Say the shape in a few sentences, then offer the rest in one line: *"say the word and I'll spec it properly."*
```

**`agents/patchbay-pm.md`** (211 chars):

```markdown
- **At `gear=answer` or `small-change`, answer in prose — no artefact.** No spec document, no `TASKS.md`, no
  story set. A spec nobody asked for is the tax. Offer the full write-up in one line and let them ask.
```

**`agents/cathode-design.md`** (222 chars):

```markdown
- **At `gear=answer` or `small-change`, answer in prose — no artefact.** No token sheet, no design-system pass,
  no three-direction shotgun for a colour change. Name the change, make it, offer the fuller pass in one line.
```

**Floor for all three:** the answer still gets given, and the upgrade is offered in one line —
matching Otto's own rule (*"take the lower one and offer the next in one line"*). Nobody goes
silent.

### 4.7 `agents/gantry-delivery.md` — required de-duplication

Gantry is the only file where the shared block collides with existing text. Lines 108-109 today
(197 chars):

```
**And there is a second gate that is yours in particular: the size of the ask.** Otto states the gear when he
dispatches you. Honour it. **Process is a cost, and you are the robot who charges it.**
```

The shared block now says both of those things, and Gantry's line 116 is quoted in it verbatim.
Leaving Gantry as-is means the same rule stated twice in one file with two phrasings — the exact
drift the `CORE_LESSON` gate exists to prevent.

**Replace lines 108-109 with one line** (75 chars, net **−122** — Gantry is the only file that
gets *shorter*):

```markdown
**And the dials land hardest on you, because the plan *is* your artefact.**
```

Lines 111-116 stay exactly as they are. They become the *elaboration* of the shared block rather
than a competing statement of it.

---

## 5. Budget

| File | Δ chars | Δ tokens (approx, per dispatch) |
|---|---|---|
| Shared block × 13 | +1,533 each | +426 each |
| `glitchtrap-qa.md` | +956 | +266 |
| `bitforge-engineer.md` | +597 | +166 |
| `cipherplate-security.md` | +573 | +159 |
| `vector` / `patchbay` / `cathode` | +221 / +211 / +222 | ~+60 each |
| `gantry-delivery.md` | −122 | −34 |

Worst case is Glitchtrap at **~692 extra tokens per dispatch**. Nothing here is always-on: agent
bodies load only when that robot is dispatched. The always-on ceiling (~2,933 tok) is untouched —
no `description:` frontmatter changes.

---

## 6. What was deliberately NOT dialled down

Named explicitly, because the failure mode of this release is enthusiasm.

| Kept at full strength | Why |
|---|---|
| **Regression-first on bugs** | A bug's failing test is the *cheapest* possible verification. Dialling it down saves nothing and costs the one guarantee Glitchtrap exists for. |
| **Secrets and branch safety** | Andrew's floor #1. Stated in the shared block and again in Cipherplate's own bullet. Two homes on purpose. |
| **Dependency/auth/payment security** | Floor #2. Cipherplate's Dependencies bullet fires *at any tier* if the change touches a dep — stronger than "T2+ only". |
| **`T3` behaviour, anywhere** | Unchanged in every file. `T3` is the tier that earned its cost. |
| **Reporting severity** | Only the *scope of the search* scales. A critical found at `WORKSHOP` is a critical. |
| **The `verify=` field** | Untouched. Doing less is not the same as checking less. |
| **Cathode's shotgun at `feature`+** | Suppressed only at `answer`/`small-change`. Highest-value move, cheap at the right gear. |
| **Bitforge's small step → test → typecheck → commit** | This *is* the low-tier discipline. Capping the retry loop does not cap the discipline. |
| **The escalation path** | Every dial-down comes with "say so and hand it back." Nothing lets a robot decide quietly that something is fine. |

**The reverse-ratchet guard.** `docs/doctrine.md:447-456` post-mortems a dial that went up on one
fright and never came down. This design must not recreate it downward — a dial that goes *down* on
one quiet week and never comes back up is the same bug wearing a different hat. The protection:
**nothing in this spec lets a robot change its own dial in either direction.** The block says
*"say so and hand it back — never quietly upgrade yourself,"* and the symmetric case is covered by
*"assume the lower one and name what you assumed"* — assume, then **name**, so the human sees it
and can veto. **The dial always belongs to the human.** That is the invariant, and it is the only
thing that makes both directions safe.

---

## 7. Open risks, raised by the architect

### 7.1 This release does not fix the thing the ledger actually shows

**71.8% of tiered dispatches are `T2` or `T3`.** Teaching 13 robots what `WORKSHOP` means does
nothing on those, because they never see the word. Otto already carries the rule and is still
choosing high. **v22.15.0 should not be called a success on robot-side changes alone.** Escalated
to Otto and Andrew; owned separately in `docs/spec-tier-selection-22.15.0.md`.

### 7.2 Bitforge's uncapped ceremony charge — resolved in §4.2(c)

*"Two or three self-check passes before the human sees v1"* is unconditional and contradicts the
new cap. Folded into this spec as §4.2(c) on Otto's ruling: a five-word scoping change, fully
reversible, inside the confirmed goal.

### 7.3 The causal claim is not yet verified, and cannot be

WORKSHOP's 22.1-minute median (n=49) is not broken down by robot. It is *consistent with* the
missing-vocabulary theory, but a single long-running robot could account for most of it. **The
honest verification is the ledger itself:** re-read median duration by tier after ~20 post-merge
WORKSHOP dispatches. If WORKSHOP is still slower than T3, the diagnosis was wrong and this spec
bought politeness, not speed. **That check belongs in the release, not after it.**

### 7.4 Accepted, not solved

The words `tier`, `WORKSHOP`, `T1`-`T3` now live in 13 more files, while `viewer/spend.html` and
the `SPEND-REPORT-PROSE` blocks must never contain them. The scan at `validate.mjs:418-465` is
correctly scoped today and these inserts do not trip it. But 13 new sources of that vocabulary
raise the odds of a future copy-paste leaking it onto a rendered surface. **No change recommended
now** — recorded so it is not a surprise later.

---

## 8. Handover checklist

1. 13 × shared block insert before the sole `### Tempo`. **Byte-identical in all 13** — one string
   constant, one loop, no per-file editing.
2. Four per-robot edits (§4.1, §4.2 incl. (c), §4.3; §4.7 is a *replacement* and a net deletion).
3. Three one-bullet appends (§4.4-4.6).
4. One line in `scripts/validate.mjs` (§3), replacing five.
5. Run `validate.mjs` — expect green.
6. **Negative-test the extended gate**: soften the sentence in one robot file, expect a named
   failure, revert.
7. Confirm `git diff --stat` shows exactly 14 files touched (13 agents + `validate.mjs`).
8. Remove the G4 allowlist entry for `bitforge-engineer.md` — §4.2(a) is what it was waiting on.
