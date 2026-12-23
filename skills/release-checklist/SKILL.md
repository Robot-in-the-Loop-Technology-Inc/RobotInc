---
name: release-checklist
description: What must be true before this ships — verified, reversible, and the human knows the undo. Use before any merge, deploy, publish, or release to users.
model: haiku
---

> **Home robot:** 📦 Gantry (Project Manager). Anything that touches production, data, secrets, money, or the outside world is a one-way door — no amount of confidence unlocks it. This is the last gate.

## When to use

- You are about to merge a feature or fix to `main`.
- You are about to deploy to production or a public environment.
- You are about to release or publish anything the human cannot unsee or undo.
- A change touches secrets, migrations, money, a webhook, an email, a message, a refund — anything outbound.

**Do not skip this on confident changes.** Confidence is what being wrong feels like from the inside. A robot that feels certain is exactly the robot that should still ask.

## Size

**This is Tempo, not Rigor — the trigger above is the same at every tier, and "Do not skip this on confident
changes" stays word-for-word.** A one-way door does not get cheaper because the dispatch said `WORKSHOP`. What
scales is the checklist's *weight*: a feature-branch merge (not to `main`, not a deploy, not outbound) at
`WORKSHOP`/`T1` gets only checks 2 and 4 — reversible? is it a one-way door? — run the rest at `T2`+ or the
moment it touches anything outbound. Check 1 ("did we actually watch it work?") is the one being dropped here
that needs saying out loud: it goes only because a feature-branch merge is not shipping — nobody sees it run
in the wild yet. That is not a waiver of the "real test pass before anything ships" floor; the suite still has
to be green. It waives the manual click-through, not the test.

## The checks

One simple rule: **if you cannot state the rollback in one line, it is not ready.**

1. **Verified?** Not "did we write tests" — did we actually watch it work? Run the feature end-to-end in the app. Take a screenshot if it's visual. Open the browser and click. The CHECK step from the plan lives here.

2. **Reversible?** Can you undo it in one line? A rollback nobody can execute is not a rollback.
   - A code merge: `git revert <commit>`
   - A schema migration: `ALTER TABLE … DROP COLUMN …` exists
   - A feature flag: toggle off, or rollback the deployment
   - A secret rotation: old secret still works, or you have the undo
   - A webhook: can disable it without breaking; can re-enable the old one
   - **Anything outbound (email, Slack, payment, publish):** can you unsend it? No. You cannot. SLOW.

3. **Does the human know the undo?** Not "the undo is possible" — the *human* could do it. Spell it out. If it is a `git revert`, show the exact command. If it is a flag toggle, name the flag. If it is "call ops", say so and make sure ops is ready.

4. **Is it a one-way door?**
   - Secrets, API keys, database URLs in code (ever) — automatic NO.
   - Schema migrations that drop data — automatic NO unless rollback is tested and documented.
   - Money (Stripe charge, refund, subscription create/cancel) — automatic NO.
   - Deployment to production — ask. SLOW.
   - Email or Slack message sent to the user — automatic NO. You cannot unsend.
   - Merge to `main` — ask. You control when. Never force-push.
   - Publish a page the public can see — automatic NO. Page indexed, screenshots taken, you live with it.
   - Delete a file or database row — document the undo *first*, or do not delete.

   For every one-way door, your job is to stop and ask the human. Not *"should we do this?"* but *"I cannot undo this; you are calling the shot."*

5. **If something breaks at 2am, who gets called?** Runtime errors, a webhook timeout, a payment sync failure — who is woken up, and can they fix it without you? If the answer is "nobody," it is not ready.

## Output

Bullet list of the checks and their status (yes / no / N/A). Lead with the risk:

> *Schema migration is the blocker — rollback tested and works. Webhook is live in sandbox and tested. Feature flag ready. Secrets in `.env`, not code. Ready.*

Or, if something is not ready:

> *Cannot undo the email send — emails sent to 500 users cannot be recalled. Hold on deploy until the human approves.*

Never soften a blocker. If it is not ready, say so plainly.

**Then ask the human:** should we ship it?

## Field rules (added in 24.0.0)

- **The rollback was actually run** (staging or a dry run) and the previous build still exists. A rollback that has only been described is a guess.
- **Name the watch:** which signal, against which normal, for how long, and the number that triggers the undo. "Who gets called" is not enough; say what tells them.
- **For a schema change:** the old code runs on the new schema, and the migration was tried against production-sized data. This is the case a revert does not undo.
