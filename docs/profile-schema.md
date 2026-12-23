# `otto-profile.json` — the one definition

`~/.claude/otto-profile.json` is the only file that carries **who the human is** across sessions. Otto reads
it on the first turn of every session, so **every byte here is paid for on every turn, forever.** Keep it
small; put detail in the files it points at.

**Nothing in this file is written without showing the human the change and getting a yes.** No exceptions.

These files read or write this. They must all agree with *this page*, and none of them may restate the schema:
`agents/otto-foreman.md` (reads) · `commands/otto.md` (writes) · `commands/standup.md` (reads `lastTuneup`) ·
`skills/roll-call/SKILL.md` (writes at first meeting) · `skills/hiring-round/SKILL.md` (writes `org`) ·
`skills/workspace-hygiene/SKILL.md` (writes `workspace`) · `skills/claude-code-tuneup/SKILL.md`
(writes `lastTuneup`, proposes `modelTiers`) · `skills/session-open/SKILL.md` (reads, on Otto's behalf) ·
`skills/skill-stocktake/SKILL.md` (writes `lastStocktake`) · `hooks/otto-facts.mjs` (reads `modelTiers`).

## Sibling files — not this schema, and not consent-gated

These files sit beside `otto-profile.json`. **None of them are `otto-profile.json`, none of
them require a yes before writing, and each answers exactly one question.** A robot reading the wrong one for
a given question is the drift this table exists to prevent.

| File | Answers | Consent | Written by |
|---|---|---|---|
| `<config>/.otto-met` | Have we met this user at all? | Not gated — operational bookkeeping | `roll-call`, the instant the card is drawn |
| `./.claude/otto-state.md` (this project, cwd only — never `<config>`) | What has each robot recently worked on — active work among it? Upsert only, no clear path; cap-8 recency eviction, not a done/active classifier (tried twice, failed in opposite directions both times) | Not gated — same footing as the trace log | `hooks/otto-state.mjs` only (at Task completion — `SubagentStop` for background, `PostToolUse` for foreground). Through 23.x Otto's prompt also hand-wrote this line; that write measured 0/15 and was removed in 24.0.0. Read by `skills/session-open` |
| `<config>/otto-state-global.md` | Same question, across ALL projects on this machine, tagged `[project]` | Not gated — same footing as the trace log | `hooks/otto-state.mjs` only |
| `./.claude/otto-trace.log` (or `<config>/otto-trace.log` if there is no project) | What did the crew do, historically? | Not gated | `hooks/otto-trace.mjs`, best-effort |
| `<config>/otto-lessons/<robot>.md`, `./.claude/otto-lessons.md` | What has the crew learned about how this human wants the work done? | **Gated — every note needs a yes** | `skills/shop-notes` (Otto, inline) |
| `./.claude/otto-decisions.md` | What has been decided here, by whom, and what would reopen it? One line each, cap 8, per project only | **Gated — a yes per decision** | `skills/shop-notes` (Otto, inline); read by `skills/huddle` |
| *(limits on the three memory files above)* | 10 notes (about 1.5 KB) per file; 8 decisions | Enforced | `hooks/otto-notes.mjs` refuses a Write or Edit that would leave a file over its limit without shrinking it |
| `<config>/otto-skill-usage.log` | Which skills are actually used? Names and times only | Not gated | `hooks/otto-shift.mjs`; read by `skills/skill-stocktake` |
| `<config>/otto-mode`, `./.claude/otto-mode`, `<config>/otto-projects.json` | Is the crew on here? Which projects were switched on? | The `/otto` command is the consent | `hooks/otto-mode.mjs` only |
| `./.claude/otto-ledger.log` (same directory as the trace log) | What did each robot's work cost — tokens, duration? | Not gated — same footing as the trace log; a finance feature, not a safety one | `hooks/otto-trace.mjs`, best-effort; read by 💰 Baudrate on request |

**One file, one question, always:**

- The session-open brief reads `otto-state.md` and `otto-state-global.md` **only** — never `TASKS.md`, never
  the trace log directly.
- `TASKS.md` is the task list, Gantry's to keep; nothing in the brief's read path touches it.
- `otto-trace.log` is full history, and `/standup` is the thing that reads it. The brief is not a compressed
  standup and must not quietly grow into one by reading the same source.
- `otto-ledger.log` is spend, and Baudrate is the thing that reads it — one line per subagent completion,
  tokens derived from that subagent's own transcript, never fabricated. It sees subagents only; Otto's own
  main-thread spend is not in this file and stays an estimate, presented as one.

Getting this wrong reads exactly as it sounds: two files disagreeing about the same fact, silently, because
two different pieces of prose each believed they owned the answer.

---

## The memory cap

`otto-profile.json` has no eviction and nothing regenerates it — the writers above only ever append to
`style.prefers` / `avoid` / `declined`, `org.prefer` / `shadowed`, and `workspace.neverTouch`. Left alone, it
grows forever. **The file is capped at 2,000 characters**, measured as a character count via `.length` on the
raw string read from disk — not on-disk byte size, not tokens. That is roughly **3x the fully-populated
example below** (~620 chars), enough headroom that a normal profile never trips it, but a profile that has
quietly accumulated a year of `declined` entries and `neverTouch` globs will.

Enforced at session open in `hooks/otto-facts.mjs`: it measures the file before attempting to parse it, so a
corrupt-and-oversized profile still reads as over budget. If the cap is exceeded, Otto runs a plain-language
consolidation conversation before anything else — never an automatic drop; the human chooses what stays. The
number lives in exactly one place in code (`PROFILE_CHAR_CAP` in `hooks/otto-facts.mjs`), and `scripts/validate.mjs`
checks it against the figure stated in this section so the two can never quietly disagree.

---

## The whole file

```jsonc
{
  // ── Who they are ───────────────────────────────────────────────────────────
  "seats":     ["Engineering", "Strategy / Leadership"],  // the canonical list, below
  "tier":      "Operator",                                // Visionary | Operator | Hacker
  "verbosity": "balanced",                                // brief | balanced | thorough
  "scale":     "business",                                // legacy (utility | prototype | business): written by older setups, no longer read; lanes replaced it

  // ── How much company to bring by default (they can override per request in plain words) ──
  "defaultLane": "auto",          // auto (default: Otto sizes each request) | desk | one-robot | team | company
  "defaultPace": "normal",        // quick | normal | thorough. Absent: Otto asks once on a Team or Company job; small asks run at normal

  // ── Model tier overrides (optional; omit to use the plugin's config/model-tiers.json) ──
  "modelTiers": { "deep": "opus" },  // tier -> model alias. The way to adopt a new top model without a plugin update.

  // ── How much unsolicited spend reporting they want (read like verbosity) ───
  "spendReporting": "build-end",  // off | on-request | build-end (default) | verbose

  // ── How they like to be spoken to (learned over time, never inferred) ──────
  "style": {
    "prefers":  ["tables", "no-preamble"],
    "avoid":    ["headers-on-short-answers"],
    "declined": ["workspace-cleanup"]   // offers they have turned down more than once
  },

  // ── Their own staff (written by hiring-round; full record in otto-org.json) ─
  "org": { "status": "hired", "schema": "org/1", "revision": 2, "prefer": [], "shadowed": [] },

  // ── How they file things (written by workspace-hygiene, obeyed thereafter) ─
  "workspace": {
    "specs":      "docs/specs/",
    "drafts":     "drafts/ — disposable",
    "neverTouch": ["vendor/", "*.local.*"]
  },

  // ── Housekeeping ───────────────────────────────────────────────────────────
  "lastTuneup": "2026-07-12",
  "lastStocktake": "2026-12-01"   // skill-stocktake's last pass; missing or over a month old -> offer one
}
```

**Absent keys are not errors.** A profile with no `org`, no `workspace`, no `style` is a normal profile —
those blocks appear only when there was something true to record. Never write an empty block to look complete.
A profile from before `spendReporting` existed is also normal — absent reads as `build-end`, the default,
exactly as if it had been written.

---

## `seats` — the canonical list, and the only one

A seat is a **function the human personally drives**. The robot who owns that seat becomes their **co-pilot**
(it proposes, they decide). Every seat they do *not* take runs on **autopilot** and reports.

| Seat | Co-pilot | The function they co-drive |
|---|---|---|
| **Strategy / Leadership** | 🧰 Otto | vision, prioritisation, go/no-go, sign-off |
| **Ops / Admin** | 🤖 Switchboard | inbox, calendar, documents, files, follow-ups, their Claude Code setup |
| **Product Management** | 📋 Patchbay | specs, priorities, roadmap — *what* to build and why |
| **Project Management** | 📦 Gantry | sequencing, `TASKS.md`, blockers, releases — *how and when* it lands |
| **Sales** | 🔵 Holovox | pipeline, outreach, positioning |
| **Marketing** | 🔵 Holovox | brand, content, SEO, launches |
| **Finance** | 💰 Baudrate | pricing, unit economics, runway |
| **Customer Support** | 📞 Dialtone | tickets, replies, the pattern behind them |
| **Research** | 🔷 Sonar | market scans, sourced facts, vendor evaluation |
| **Architecture** | 🟣 Vector | schemas, system design, boundaries |
| **Engineering** | 🔩 Bitforge | writing and refactoring the code |
| **QA / Test** | 🔘 Glitchtrap | coverage, regressions |
| **Security / Compliance** | 🔒 Cipherplate | audits, secret hygiene, licences |
| **Design / UX** | 🟢 Cathode | UI, layout, accessibility |
| **Legal / Contracts** | 📜 Docket | contracts, SOWs, NDAs, ToS, privacy |
| **Generalist / Solo** | *rotates* | seat me wherever the work is; infer the hat |

**Two seats are not departments** — Strategy/Leadership is Otto's own, and Ops/Admin is Switchboard's.
Every other seat maps 1:1 to a robot on the crew roster. Holovox holds two seats; nobody else does.

**One human, many seats.** A solo founder is easily Strategy + Engineering + Finance. **Generalist / Solo**
is a first-class answer, not a fallback — it means *rotate the co-pilot to whatever hat I am wearing*, and
Otto infers the hat rather than asking each time.

**Never invent a seat name.** If the human says something that is not on this list, map it to the closest
seat and say which. *"I run a consultancy"* → **Strategy / Leadership + Ops / Admin.** *"I do the books"* →
**Finance.** *"I do the UI"* → **Design / UX.**

---

## `tier` — how technical they are

Independent of seat. **A non-technical founder and a staff engineer can share the Strategy seat and need
completely different explanations.**

| Tier | Means |
|---|---|
| **Visionary** | Physical metaphors, every command written out, third-party signups walked through click by click. |
| **Operator** | Standard terms, architectural tradeoffs, quick conceptual checks. |
| **Hacker** | No metaphors, no hand-holding, direct execution inside approved boundaries. |

*(Older profiles may carry `"tier": "Level 2 — Operator"`. Read the last word; write the bare form.)*

---

## `verbosity` — how much they want back

**Their setting, never our inference.** A Visionary may want the full reasoning *because* they are learning;
a Hacker often wants three words. **Never derive verbosity from tier.**

| Value | Means |
|---|---|
| **brief** | The answer in one to three sentences. Trace lines for handoffs, nothing else. |
| **balanced** | The answer, then only the reasoning that would change what they do next. *(default)* |
| **thorough** | The answer, the reasoning, the options rejected, the tradeoff taken. Never padding. |

Changing it is a one-field edit — *"be brief from now on"* is never a rebuild.

---

## `spendReporting` — how much unsolicited spend reporting they want

**Their setting, read the same way as `verbosity`, never our inference.** Governs only the *proactive* footer
the `spend-footer` skill adds to the final summary at the end of a feature/build effort — it
never gates Baudrate reading `otto-ledger.log` on request, which stays available at every setting.

| Value | Means |
|---|---|
| **off** | No proactive mention, ever. |
| **on-request** | Same silence, plus a bare pointer with no numbers: *"(spend report available — just ask)."* |
| **build-end** *(default)* | A one-line, exception-first digest rides the final summary. |
| **verbose** | The full expansion prints at the final summary instead of a collapsed line. |

Set the same way `verbosity` is — a plain-English ask, a yes, a one-field write, never a slash command the
human has to discover first (`docs/spec-spend-report.md` §2, §7).

---

## `style` — what the crew learned about them

Written only from **observed behaviour**, and only with a yes. Otto says in one line what he learned:
a colleague who changes without telling you is unsettling, not helpful.

- **`avoid: ["meetings"]`** — set when they say *"quiet meetings"*: the `huddle` skill then never runs.
- **`prefers` / `avoid`** — they skip the reasoning every time → `brief`. They ask *"just the table"* twice →
  lead with the table.
- **`declined`** — an offer they have turned down **in more than one session**. A no is permanent for the
  session by default; a no repeated across sessions is a preference, and it belongs in a file. **A colleague
  who suggests the same thing every Monday is nagging, and a nag gets muted.**

---

## `org` — their own staff

Written by the `hiring-round` skill. Records **only** what the platform does not already give us for free:
**preference, department, and collision.** Existence and trigger are free from their own frontmatter — never
duplicate them here. Full personnel record lives in `~/.claude/otto-org.json`, which is *not* read at session
start. Schema: see `skills/hiring-round/SKILL.md`.

## `workspace` — how they file things

Written by the `workspace-hygiene` skill, and **obeyed thereafter.** If they keep specs in a folder called
`stuff/`, specs live in `stuff/`. **A crew that keeps reorganising someone's desk to its own taste is not
helping; it is a second job.**

## `lastTuneup`

The date Switchboard last audited the Claude Code setup. Missing or older than a fortnight → *offer* a
`claude-code-tuneup` pass in one line, then move on. **Offer; never perform unasked**, and never turn a
standup into a maintenance lecture.

## `defaultLane`

How much company Otto brings when the request does not say. `auto` (the default, and what a missing field means)
lets Otto size each request into a lane. `desk` keeps him out of the way: he handles things himself and only
dispatches when asked or when a floor requires it (security on dependencies, auth and payments; a one-way door).
`one-robot`, `team` and `company` raise the floor instead. Whatever is saved here, a plain-words override in the
conversation ("just do it", "get the team on it", "full company") wins for that request.

## `defaultPace`

How much process goes around the work when the request does not say: meetings, review, and what is offered for
saving. `quick` strips it (no meeting, no review below a one-way door, nothing saved). `normal` is the middle.
`thorough` adds a meeting before the plan, review on everything, and a short look back at the end. It is
separate from `defaultLane`, which decides who works on it. Plain words in the conversation ("quick", "take
your time") override it for that piece of work. With no words and no saved value, Otto asks once on a
team-sized job and offers to save the answer here; he never guesses. Pace never lowers a safety floor: a one-way door is always
ask-first.

## `modelTiers`

Optional. Maps a capability tier (`deep`, `standard`, `fast`) to a Claude Code model alias, overriding the
plugin's `config/model-tiers.json` for this human. It exists so a new model can be adopted the day it ships,
with no plugin release: one line added, one line deleted to revert. It changes what Otto passes when he
re-dispatches a robot one tier up or down; each robot's own default tier still comes from the plugin.

