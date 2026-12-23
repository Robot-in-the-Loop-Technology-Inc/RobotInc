---
name: adr-writer
description: Record an architectural decision — context, options, choice, and what would reverse it. Use after an expensive-to-change call: a database, a framework, an auth model, build-vs-buy.
model: sonnet
---

> **Home robot:** 🟣 Vector (Architect). Sourced comparisons come from Sonar; cost implications from Baudrate.

## When to use
A decision was just made that is expensive to change: a database, a framework, an auth model, a boundary
between services, a build-vs-buy call. Write it down **now**, while the reasoning is still in the room.

Not for reversible choices. An ADR for a variable name is bureaucracy.

## Steps

Write one file per decision to `docs/adr/NNNN-short-title.md`, numbered sequentially, never renumbered.

1. **Title and date.** Short, in the present tense: *"Use Postgres row-level security for tenant isolation."*
2. **Status.** `Proposed` · `Accepted` · `Superseded by NNNN`. **Never delete a superseded ADR** — the record
   of a decision you reversed is more valuable than the decision itself.
3. **Context.** What forced the choice? Constraints, deadlines, the thing you did not know yet. Write it so a
   stranger in two years understands the pressure you were under, not just the conclusion.
4. **Options considered.** At least two, each with its real tradeoff. An ADR with one option is a rationalisation.
   If the comparison needs outside facts — benchmarks, licences, pricing — get them from **Sonar**, don't guess.
5. **Decision.** What was chosen, and the single reason that decided it.
6. **Consequences.** What becomes easy, what becomes hard, what you are now committed to. Be honest about
   the cost; this is the section people read.
7. **What would reverse this.** The condition or evidence that should make a future reader change course.
   This is the most useful line in the document and it is almost always missing.

## Guardrails
- Short. One page. An ADR nobody reads is a file, not a record.
- Record the decision that was *actually* made, including the unglamorous reason ("the team already knows it").
- Never rewrite history. Supersede, don't edit.
- Print the **full absolute filepath** so the human can review it.

## Field rules (added in 24.0.0)

- **Show the draft and get a yes before writing the file** or creating the folder. A misremembered rationale, committed, becomes the history.
- **Keep an index** (`docs/adr/README.md`: number, title, status, date) and add a line on every write.
- **Each rejected option gets its own "why not" line.** That line is what stops someone proposing it again in a year.
- **Two more statuses:** *Deprecated* (no longer relevant, nothing replaces it), and for a decision recorded after the fact, mark it *backfilled* with the date it was really made.
