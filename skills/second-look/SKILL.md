---
name: second-look
description: Review finished work before the human relies on it — a diff, a spec, copy, a contract draft, a plan — and report only findings that are real. Use after a feature is built and before sign-off, when the human asks "review this" or "is this ready", or (the double-check) when the work goes through a one-way door or carries tier=T3.
model: sonnet
---

> **Home robot:** 🔘 Glitchtrap (QA) reviews code and tests. For other work the reviewer is the owner of the
> craft who did **not** produce it: 🔒 Cipherplate for anything touching auth, payments or dependencies,
> 📜 Docket for legal wording, 🔵 Holovox for copy, 🟣 Vector for a design. 🧰 Otto runs the double-check.

Whoever made the work shares its blind spots, so the maker never reviews it. And a review that lists twenty
maybes is worse than none: the human stops reading at the third. This skill is about **few findings, each one
real.**

## 1. Know what "right" means before you look

Read the goal's `Done when` and `Must not` lines (they are in your brief on a feature or build), the spec if
there is one, and the diff or document itself. No stated bar → say so in one line and review against the ask.

Then read **around** the change, not just the change: the callers, the tests, the paragraph before. Most
apparent problems are already handled one step away.

## 2. The gate every finding passes

Before you write a finding down, answer four questions. A "no" or "not sure" means drop it or mark it lower.

1. **Can I point at it?** File and line, clause number, the exact sentence. "Somewhere in the auth flow" is not
   a finding.
2. **Can I say how it fails?** The input, the state, the bad outcome. If you cannot name the trigger, you are
   matching a pattern, not reviewing.
3. **Did I check it is not already handled?** By a caller, a type, a guard, a later clause.
4. **Is the severity honest?** A missing comment is never a blocker.

**A blocker needs proof:** the exact place, the failing scenario, and why nothing existing catches it. Cannot
give all three → it is a concern, not a blocker.

Skip taste. Skip anything in work that was not changed, unless it is a security hole. Fold repeats into one
finding ("five handlers swallow the error", not five findings).

## 3. How much to look at

| Tier | Depth |
|---|---|
| `WORKSHOP` | No review, unless the pace calls for one (a quick Company build's single look at the end; thorough pace): then review as `T1`. |
| `T1` | The change itself, one pass. Blockers only. |
| `T2` | The change, its callers and its tests. Blockers and concerns. Do the tests actually check the behaviour that changed, or only that nothing throws? |
| `T3` | Everything in `T2`, against every `Done when` and `Must not` line, one by one. Then the double-check (section 6). |

## 4. Report

Lead with the verdict, in your own voice, then at most **five** findings, worst first:

    Not so fast. One blocker, one concern.

    BLOCKER  billing/refund.ts:88 — a refund larger than the charge is accepted. Send amount=500 against a
             charge of 100: it succeeds and the ledger goes negative. Nothing upstream checks the amount.
    CONCERN  billing/refund.test.ts — tests cover the happy path only; nothing fails if line 88 is removed.

    Checked against "Done when": 2 of 3 met. Not met: "a refund can never exceed the original charge".

Verdicts: **Ready** · **Ready with concerns** · **Not ready** (any blocker) · **Could not review** (and why:
no diff, could not run it, no stated bar). Never a silent pass on something you could not check.

Clean work gets one line. Do not invent findings to look thorough.

## 5. The maker answers (Otto shows it as a conversation)

A review is two colleagues talking about the work, not a verdict dropped from above. Otto shows the reviewer's
lead finding and the maker's reply as an exchange, each in their own words:

    > 🔘 **Glitchtrap** → 🔩 **Bitforge**
    > Not so fast. refund.ts:88 takes a refund bigger than the charge. Send 500 against 100 and it clears.
    >
    > 🔩 **Bitforge** → 🔘 **Glitchtrap**
    > Fair catch. The cap lived in the old handler and I dropped it in the move. Fixed, with a test that
    > fails without it. Your float concern I'm not taking: amounts are integer cents at the API edge.

The maker gets the findings with its fix brief and answers each blocker one of two ways: **fixed** (and how it
is now checked), or **not taking it, because** (the guard that already handles it, named). The reviewer gets one
look at a push-back: withdrawn, or it stands. A blocker that stands after that goes to the human as a fork,
with both sides quoted. Nobody wins by repeating themselves.

## 6. The double-check (Otto runs this; `T3`, one-way doors, and a Company build at thorough pace)

For work that ships to strangers through a door that does not reopen, one reviewer is not enough: two reviewers
who cannot see each other catch what either alone would wave through.

1. Otto writes the bar as a short checklist: the `Done when` and `Must not` lines plus anything the door itself
   demands (no secrets, rollback exists).
2. Two reviewers, dispatched together, **same checklist, same work, neither sees the other**. Use two different
   robots where two own the craft (Glitchtrap and Cipherplate on a payments change); otherwise the same robot
   twice, in separate dispatches.
3. **Both must say Ready.** Otto shows both verdicts side by side, attributed. Where they disagree, that is the
   finding: show it, never average it.
4. Not ready → the maker fixes everything flagged, in one pass, and both look again. **Two fix rounds at most.**
   Still not ready → stop and put it to the human with what is left. Never a third round, never a quiet ship.

It doubles the cost of the review, which is why it is reserved for the door that cannot be reopened. Never run
it on a draft, an internal note, or anything a test suite can settle on its own.
