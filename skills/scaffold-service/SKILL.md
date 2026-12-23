---
name: scaffold-service
description: Scaffold a new module, service, endpoint or package with tests wired in. Use on "stand up a new service", "new feature module", "spin up an endpoint".
model: sonnet
---

> **Home robot:** 🔩 Bitforge (Engineer). Seat-kit cockpit for the human. **Robots cannot dispatch robots —
> Otto mediates every handoff.** So "delegate" here means *hand back to Otto with what he needs to dispatch*:
> spec → 🟣 Vector, tests → 🔘 Glitchtrap, audit → 🔒 Cipherplate.

## When to use
The user is wearing the **Engineer hat** and wants to create a new module, service, endpoint, package,
or feature scaffold — not edit an existing one. Triggers: "scaffold a…", "stand up a new service/module",
"new feature package", "spin up an endpoint".

This is a **cockpit for the human's build hat** — it produces the scaffold the human reviews, and it
**routes the rest of the org's work to the crew** rather than doing everything itself.

## Size
Step 6's self-healing loop uses the same cap as the rest of Bitforge's work, not a separate number: that cap
counts **mechanical cycles** (same fix, re-verify) — **2 at `gear=small-change`, 3 at `WORKSHOP`/`T1`, 5 at
`T2`/`T3`.** It is not the stuck-loop rule and does not raise it: two failed *hypotheses* about the cause, not
two re-runs, is when Bitforge stops and hands back regardless of where the mechanical cap sits. Hitting either
cap is a finding, not a failure — stop and hand back to Otto with the last error verbatim rather than grinding
past it.

## Steps
1. **Confirm the shape.** One question if unclear: language/framework, where it lives, and the single
   responsibility of the module. Match existing project conventions — read a sibling module first.
2. **Get the spec from Vector — before any code exists.** For anything with a data model or API surface:
   > **Hand back to Otto** with the module's single responsibility and ask him to put **🟣 Vector** on the
   > schema, route map and boundaries. Wait for the spec; do not design it yourself.
3. **Write the scaffold** on a `feature/<module>` branch (never on main). Clean, modular, typed to the
   project's standard. Stub the public surface; leave `TODO(owner)` markers for real logic.
4. **Tests are QA's.** Do **not** write them here:
   > **Hand back to Otto** and ask him to put **🔘 Glitchtrap** on unit/route tests alongside the scaffold.
   > Regression-first if this replaces something.
5. **Audit before done.** If any new dependency, auth path, or secret was introduced:
   > **Hand back to Otto** and ask him to put **🔒 Cipherplate** on a dependency + secret-hygiene pass.
   > Confirm nothing landed outside `.env`.
6. **Self-healing loop.** Run lint/typecheck/build; on error read logs → fix → re-run to confirm — that
   **mechanical cycle** (same fix, re-verify) is cheap and bounded: **capped at 2 cycles at
   `gear=small-change`, 3 at `WORKSHOP`/`T1`, 5 at `T2`/`T3`.** Forming a *new hypothesis* about why it's
   broken is the expensive act, and two of those failing — not two re-runs — is what "two failed fixes" means
   to stop on, at any tier or gear. Hitting either cap is not failure, it is evidence the model of the problem
   is wrong: stop and hand back to Otto with the last error verbatim, what was tried, and what was ruled out.
7. **Report.** Print a short "Built:" list — files created, the branch name, and how to run the tests.

## Guardrails
- `feature/<task>` branch only; commit/push only when the user asks.
- No secrets in code — `.env` + env vars only (`.env` git-ignored).
- Stay in the user's tier (as stated in Otto's dispatch): explain tradeoffs briefly, use standard terms, don't over-narrate.

## Field rules (added in 24.0.0)

- **Search before you scaffold.** Grep the repo for a module that already does the job, then decide: adopt, extend, or build. If a place you would normally look was unreachable, say so; never report "nothing exists" from a search that did not run.
- **Every check gets a status:** pass · fail · blocked · not applicable. A required check that did not run is never a pass, and it makes the whole result *not ready*.
- **Getting to green is a minimal diff.** Collect all the errors first, fix what blocks the build before any warning, and do not refactor, rename or change logic on the way.
