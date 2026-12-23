---
name: test-plan
description: Decide what to test and why — happy path, boundaries, failure modes, and what deliberately goes untested. Use before writing tests, or on "is this tested enough".
model: sonnet
---

> **Home robot:** 🔘 Glitchtrap (QA). Fixes go to Bitforge; a design flaw exposed by the plan goes to Vector.

## When to use
Before writing tests, or when someone asks whether coverage is "enough". Coverage percentage is not an answer
to that question and you should say so.

## Size
**At `WORKSHOP`, skip the written plan — but not the thinking.** A document for two or three tests is the
"plan takes longer to read than the work takes to do" failure this doctrine warns against, so there is no
step 1-5 write-up and no separate artifact. Instead, before writing a single test, Glitchtrap names three
things in a few lines, out loud, owned here — not handed to Otto: **the happy path** (the one thing this is
for), **the one boundary that actually matters** (not every boundary — the one most likely to break), and
**what is deliberately not being tested** (step 4's out-of-scope habit, kept even when the plan around it is
gone). Then write the tests. This is less than full step 1-5, never nothing — the floor holds. **`T1`+:** run
the full skill, including step 4's explicit not-testing list as its own section. Nothing below is optional
once you are past `WORKSHOP`.

## Steps

1. **Find the contract.** What is this code *promising*? Read the spec, the types, the caller. You cannot test
   behaviour nobody has stated; if the contract is ambiguous, that ambiguity is the first bug.

2. **Enumerate, in this order** — most teams stop after the first:
   - **Happy path** — the thing it is for. One test.
   - **Boundaries** — empty, one, many, maximum, off-by-one, zero, negative, the day the clock changes.
   - **Failure modes** — the dependency is down, the input is malformed, the user is unauthorised, the write
     half-succeeds.
   - **Concurrency and ordering**, if two things can happen at once. Most production bugs live here.
   - **Regression** — every bug ever fixed in this code, still guarded.

3. **Rank by cost of being wrong**, not by ease of writing. A test for a payment path outranks twenty tests
   for a formatter.

4. **Say what you are NOT testing, and why.** A test plan without an explicit *out of scope* section is a
   promise you cannot keep. Third-party libraries, generated code, and the framework are usually out.

5. **Match the project's existing runner and conventions.** Detect them; never introduce a second framework.

6. **Then write the tests** — happy path first so it can fail for the right reason, then the edges.

## Judging tests that already exist

Asked whether the tests are "enough", answer from behaviour, not from a percentage:

1. **What changed, and is each changed behaviour tested?** Map the changed functions to their tests. New code
   paths with no test are the list.
2. **Would the test fail if the code were wrong?** Delete the line in your head. A test that only checks nothing
   throws, or asserts on a mock it set up itself, guards nothing.
3. **Rate each gap by what it costs when it bites:** *critical* (money, data, access) · *important* · *nice to
   have*. Report the critical ones; mention the count of the rest.

## Running checks, and saying what happened

- **Order:** build, then types, then lint, then tests. Stop at the first red: later results on a broken build
  are noise.
- **The exit code is the verdict.** Read it; never summarise a run from how its output looks.
- **Three verdicts, not two:** *pass* · *fail* · **inconclusive** (could not run it, no baseline to compare
  against, the environment was missing). Inconclusive is never reported as a pass.
- **Never run a suite against shared or production data.** If the test config points at one, stop and say so.
- **Browser checks are read-only by default.** A journey that pays, deletes or sends runs only against a
  staging address, with test credentials, after a yes.

## Guardrails
- **Never weaken or delete a test to make a suite pass.** If a test was wrong, fix the test as its own change
  and say so out loud.
- Report real command output. Never claim a suite is green without running it.
- A test that cannot fail is worse than no test — it is a lie with a checkmark.
- If the plan reveals the design is untestable, that is a **Vector** problem, not a QA problem. Say so.

## Field rules (added in 24.0.0)

- **Add "the other paths" to the enumeration:** the sandbox or mock branch versus the real one, the error path, and whether state is cleaned up after a failure. Assert on the actual response, not only its type.
- **At `T1` and above, report a guarantee table:** what is guaranteed · the test or command · the result · how to re-run it. A non-engineer can read it, and an unrun test has nowhere to hide.
- **Local green is not "works there".** Report the target environment separately: verified, failed, or not performed.
