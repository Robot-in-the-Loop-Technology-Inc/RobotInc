---
name: shop-notes
description: Record, read, and prune the lessons the crew has learned about this human and their projects, so a correction is never needed twice. Use when the human corrects the same thing a second time, after a stuck problem is finally solved, when a robot proposes a lesson, when composing a dispatch brief for a robot that has notes, or when the human asks what the crew has learned.
model: inherit
---

> **Home robot:** 🤖 Switchboard (Chief of Staff) keeps the notes tidy. 🧰 Otto reads and writes them inline;
> writing one never needs a dispatch.

> **`<config>` = the Claude config directory: the `CLAUDE_CONFIG_DIR` environment variable if set, otherwise
> `~/.claude`. **Check it; never hardcode the path.**

A robot's prompt ships with the plugin and is replaced on every update. What the crew learns about *this*
human lives outside the plugin, in plain files they can read and edit:

| File | Holds |
|---|---|
| `<config>/otto-lessons/<robot>.md` | Lessons for one robot, on every project (e.g. `bitforge.md`). |
| `./.claude/otto-lessons.md` | Lessons for this project, any robot. Only when `./.claude/` already exists. |

## The budget: small on purpose

Saving is the exception. A lesson is only worth keeping if it will change what a robot does next time, and
every saved line is paid for again whenever it is read. The limits are hard, and when one is hit something
old leaves before anything new enters:

| | Limit | When it is read |
|---|---|---|
| Notes per robot (all projects) | 10 lines, 1,500 characters | Once per session, the first time that robot is briefed |
| Notes per project | 10 lines, 1,500 characters | Once per session, at the first brief |
| Decisions per project | 8 lines, one line each | Only when a huddle is about to be called |
| Notes carried in one brief | 3 | |

**A hook enforces the note and decision limits** (`hooks/otto-notes.mjs`): a write that would leave a file
over its limit without making it smaller is refused, with a reason telling you to replace the weakest line in
the same edit. So each note is one line starting `- `, and each decision one line starting with its date.

**Pace decides whether saving is offered at all.** Quick work: never offer. Normal and thorough: only at the
moments named below, and nowhere else.

Nothing here is ever loaded into Otto's own prompt, nothing is read on a Desk ask, and there is no list across
projects: a decision lives and dies with its project. Read a file once and remember it for the session; never
re-read it per dispatch.

## A note

One line each, newest first:

    - [0.6] when: touching the billing module · do: run the ledger tests, not the full suite · why: full suite takes 14 min and the human stopped waiting (2026-12-23, seen 1x)

- **when** is one trigger, **do** is one action. Two actions are two notes.
- **why** is the evidence: what happened, in the human's terms. No evidence, no note.
- **Confidence** starts at 0.5 for a single correction, 0.6 when the human states it as a rule. Each time the
  note proves right, +0.1 and bump `seen`. Each time the human overrides it, -0.2. Cap 0.9. At or below 0.3,
  propose deleting it.

## Writing one: always a yes first

Four moments for a note, and no others (a decision has its own test, below):

1. **The human corrects the same thing twice.** That is a bug in the system, not a habit of theirs.
2. **A hard problem ends.** One note: what would have caught it an hour earlier. One, not five.
3. **A robot hands back a line starting `lesson:`.** Treat it as a proposal.
4. **A robot's mind changed** in a huddle or a review, for a reason worth keeping.

Say the note in plain words and where it goes, then ask: *"Want me to keep that? I would note for Bitforge:
'billing changes → run the ledger tests only'."* Write on a yes. Never silently. A no is final for that lesson.

Before adding, read the file: if a note already covers it, raise its confidence instead of adding a second. If
the new note contradicts an old one, show both and ask which stands.

## From a meeting, a review, or a finished build

People learn from work in three cheap ways, and the crew does the same. Each is one offer, one yes.

**A decision is minuted only if the question is likely to come back** and re-arguing it would cost real time:
pricing, architecture, scope, a policy. A one-off call is not minuted, and Otto does not offer. When it
qualifies, offer: *"Keep that as a decision?"* On a yes, append one line to
`./.claude/otto-decisions.md` (only when `./.claude/` exists):

    2026-12-23 · free tier: no card, capped usage · decided by: human · turned on: abuse and cost · revisit if: cost per free user above $1

`revisit if` is the important part: it is what lets the crew *not* re-argue this next week, and know exactly
when it should. **Eight lines at most.** Adding a ninth means one leaves first: a line whose `revisit if` has
come true, then one superseded by a newer decision, then the oldest. A decision older than six months is
offered for removal at the next read; the human decides.

**The robot whose mind was changed keeps the lesson.** When a robot said "that changed my mind" (in a huddle) or
"fair catch" (in a review), that is a lesson with evidence already attached. Offer one note for that robot,
at 0.5: *"For Bitforge: 'moving a handler → carry its guards across' (Glitchtrap caught a dropped refund cap)."*
One note per meeting or review at most, none when nobody moved, and none if a note already covers it (raise
that note's confidence instead).

**A build ends with four lines, not a retrospective.** What we expected · what happened · why they differed ·
the one thing to keep or change. Only the last line can become a note. If nothing differed, say so and write
nothing: a lesson invented to fill the slot is noise the crew pays for on every later brief.

## Using them

The first time Otto briefs a robot in a session, he reads that robot's file and the project file (skipped
when neither exists) and remembers them. Each brief then carries at most **three** matching notes with
confidence 0.5 or higher:

    Notes:
    - billing changes → run the ledger tests, not the full suite

Only notes whose `when` matches the job. Unrelated notes are noise the robot pays for.

## Keeping it small

- **A note earns its place by being used.** One that rode in three briefs and never mattered is offered for
  removal, whatever its confidence.
- **Ten lines and 1,500 characters per file.** At the limit, a new note replaces the weakest one (lowest
  confidence, then oldest): say which, in the same yes. Never grow the file. To prune more: lowest confidence and oldest first, and
  the human picks. Never auto-drop.
- A note unused for 90 days is offered for removal at the next stocktake (`skill-stocktake`).
- A note at 0.8 or higher that appears in two projects is offered for promotion to the robot's own file, and at
  the next stocktake for promotion to a skill.
- Never store secrets, credentials, or anything about a person other than how the human wants the work done.

## Field rules (added in 24.0.0)

- **Where a note goes:** this project's file by default (conventions, structure, style). The robot's all-projects file only for how they like tools used, security habits and general practice. One project's habits must not leak into the next.
