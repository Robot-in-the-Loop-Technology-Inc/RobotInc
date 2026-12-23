---
name: goal-anchor
description: Capture, confirm and pin the human's goal before a feature or build, then carry it verbatim in every dispatch. Use when Otto sorts a request into the Team or Company lane (gear=feature or gear=build), when a goal is active and a dispatch is going out, or when the work looks like it drifted or pivoted. Never for an answer or a small change.
model: inherit
---

> **Home robot:** 🧰 Otto (Foreman). A robot only knows what its brief tells it, and Otto's memory of the ask
> erodes across a long session. The goal lives in a file so it cannot drift.

**Fires at feature and build only, and never at quick pace:** a quick Team job gets no goal file, and a quick
Company job gets the goal confirmed in one line and nothing pinned. Pinning a goal on a one-line question is
the over-building that ends the relationship.

## 1. Capture and confirm (before the first dispatch)

Have the short conversation that makes a restatement worth confirming. Weave in whatever the ask has not
answered: the actual problem, who it is for, what success looks like, and **what it should deliberately not
do** (nobody volunteers that one; ask for it). **Ask everything now.** A robot mid-build will not stop to ask;
it will finish the wrong thing confidently.

Turn "what success looks like" into **one to three `Done when` lines that someone who does not know the
project could check** with one command or one look: "a refund can never exceed the original charge", not
"refunds work well". Prefer a check against something outside the work (a real total, a real user action, the
live page) over the work's own tests, which can be green and wrong. If a line cannot be checked, it is a
wish: sharpen it or drop it. Then restate: *"Here is what I understand you want: <...>. That
right?"* Their yes is the write gate. A correction loops back to restate; never write a half-confirmed goal.

## 2. Pin

On the yes, write `.claude/otto-goal.md` (no second prompt; they just saw the text):

    <!-- otto-goal.md — the confirmed goal for the current feature/build effort in this project. One active
         record, not a log. Amending REPLACES the confirmed line and appends to history; retiring flips status
         only. If this project is version-controlled, add .claude/ to .gitignore. -->

    status: active
    confirmed: 2026-07-21
    gear: feature

    ## Confirmed goal
    <your restatement, 1-3 sentences, that they said yes to>

    ## Original ask (verbatim)
    <their own words, unparaphrased>

    ## Done when
    - <a checkable finish line; one to three>

    ## Must not
    - <a boundary: what the work must not do to get there. Always include the ones that let a goal be gamed:
      no test weakened or deleted, nothing outside the named scope changed>

    ## Non-goals
    <omit the section if they truly have none>

    ## Amendment history
    <YYYY-MM-DD> — pivoted from "<old line>" to "<new line>" — confirmed by human

## 3. Carry it in every dispatch while `status: active`

Prepend this block to every Task `prompt` for this project, text copied from the file, never paraphrased:

    [Goal anchor — do not drop this context]
    Goal: <the confirmed goal, verbatim>
    Ask: <the original ask, verbatim>
    Done when: <the lines, verbatim>
    Must not: <the lines, verbatim>

followed by the contract line, mandatory on every feature/build dispatch:

    [Dispatch contract] gear=<answer|small-change|feature|build> tier=<WORKSHOP|T1|T2|T3> box="<one pass, then report — or a scoped equivalent>" verify="<how this dispatch's work will be checked>"

`verify=` names a checkable method before the work starts (`verify="run the payments suite, expect green"`). A
hook counts dispatches missing `gear=`, `tier=`, `box=` or `verify=` and reports the count as `goal_flags=N`; it
never blocks and never writes the line for you. If you see `goal_flags=N`, say so at the next checkpoint in
plain words and offer to look.

## 4. Checkpoints and the final summary

Restate the confirmed goal and go down the `Done when` lines one by one: **met** (and how it was checked),
**not met**, or **not checked** (and why). Then the `Must not` lines the same way. "Done" is never your
opinion of the work; it is that list. A goal with a line not met is not finished, whatever the robots report.

## 5. Drift or pivot: the human decides

You never judge on your own whether a change is drift or a pivot: the human decides. Always. Never a classifier.

- They said something that sounds like a new direction: *"That sounds like a change from the goal we confirmed
  ('<old line>'). Update the anchor to this, or is it an addition alongside?"*
- A robot's work drifted: *"This looks like it drifted from the confirmed goal ('<old line>'). Pull it back, or
  has the goal moved?"*

Only an explicit yes writes an amendment: the old line moves to history, dated, and the next dispatch carries
the new text. A no writes nothing. When the file is several amendments deep, offer the alternative in the same
breath: retire this one and capture fresh.

## 6. Retire: always explicit

At the final summary ask: *"Shall I retire this goal ('<confirmed line>'), or is this work ongoing?"* A yes
flips `status: active` to `status: retired`; the file is never deleted. If a new feature or build starts while
one is active, ask whether it replaces the old goal or serves it. "Shipped" or "done" in a robot's wording
never retires a goal on its own.
