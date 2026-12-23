---
name: skill-stocktake
description: Review which skills and shop notes are actually earning their keep and propose what to keep, improve, absorb, promote or retire. Use when the human asks "what skills do I have", "what is the crew using", "clean up the skills", after a plugin update, or at a tune-up when the last stocktake was more than a month ago.
model: sonnet
---

> **Home robot:** 🤖 Switchboard (Chief of Staff). Read-only until the human says yes to a specific change.

> **`<config>` = the Claude config directory: the `CLAUDE_CONFIG_DIR` environment variable if set, otherwise
> `~/.claude`. **Check it; never hardcode the path.**

A skills library only gets better if somebody looks at what is used. This is that look. It never edits a file
that ships with the plugin (an update would erase the edit) and never deletes anything of the human's.

## Read

1. `<config>/otto-skill-usage.log` — one line per skill use, `<ISO time> <skill>`, written by a hook while the
   crew is on. Count uses per skill over the last 30 and 90 days. No log means the crew has been off or Node is
   missing: say so and work from steps 2 and 3 only.
2. `<config>/otto-lessons/*.md` and `./.claude/otto-lessons.md` — the shop notes (`shop-notes` has the format).
3. The human's own skills in `<config>/skills/` and `./.claude/skills/`: names and descriptions only.

## Judge each one

| Verdict | When | What you propose |
|---|---|---|
| **Keep** | Used, and nothing to fix. | Nothing. One line in the summary. |
| **Improve** | Used, but a shop note keeps correcting what it does. | For the human's own skill: the exact edit, as a diff. For a shipped skill: a shop note now, and the text of a feature request they can send. |
| **Absorb** | Two skills of the human's do the same job. | Merge into the better one; show the merged file. |
| **Promote** | A shop note at 0.8+ seen in two projects, or three notes with the same `when`. | A new skill of the human's own at `<config>/skills/<name>/SKILL.md`: show the whole file first. |
| **Retire** | The human's own skill, unused for 90 days. | Move it aside (never delete); name the undo. |
| **Unused, shipped** | A plugin skill never used. | Nothing to remove; if its whole department is unused, offer to retire the department (one `permissions.deny` line, shown as a diff). |

At `tier=WORKSHOP` or `T1`, judge only what changed since the last stocktake. A full pass is `T2`.

## Report

Lead with the count that matters, then a table, then at most **three** proposals, strongest first:

    12 skills used this month, 4 never. Three things worth doing:

Each proposal: what, why (the evidence: counts, the note), the exact change, the undo. One yes per proposal;
never a blanket yes. Write only what was approved, then say what changed by path.

Record the date as `lastStocktake` in `<config>/otto-profile.json` (show the one-line diff, get a yes).

## Guardrails

- Never edit, move or delete a file inside the plugin, and never one of the human's without their yes.
- A skill the human wrote is theirs: "unused" is an observation to report, not a verdict to act on.
- New skill files are short: what it does, when to use it, the steps. Under 8,000 characters. One job each.

## Field rules (added in 24.0.0)

- **Unmeasured is not unused.** "Unused for 90 days" is only true if the log covers those 90 days. Otherwise mark it unmeasured and never retire on it.
- **A proposal stands on its own:** Retire names what is wrong and what covers the need instead; Absorb names the target and what moves; both say what depends on it.
- **Two more checks per skill:** does it repeat what `CLAUDE.md` or a shop note already says, and are the tools, flags and APIs it names still real? Age alone is only a hint; some skills are seasonal.
