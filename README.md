# 🤖 RobotInc

### A full company, seated inside the editor you already have.

An architect. An engineer. A QA inspector. A security auditor. A designer. A sales & marketing lead. A
CFO. A product manager. A project manager. A support rep. A researcher. A lawyer. A chief of staff. And
**Otto**, the crimson-red vacuum-tube foreman who routes every task to whichever one owns it.

That's not a metaphor and it isn't one model doing thirteen impressions. It's **fourteen real Claude Code
agent files** — dispatched by Claude Code itself, each one running as itself, its name tinted in its own
colour while it works. You watch the handoffs happen.

You take **one seat** in the company. The robots fill every other chair, and report back.

## Install

```
/plugin marketplace add Robot-in-the-Loop-Technology-Inc/RobotInc
/plugin install robotinc@robotinc
/reload-plugins
```

Then **restart Claude Code once.** `/reload-plugins` is supposed to be enough on its own, but it does not
currently rebuild the command index — so the restart is what actually makes every robot and skill appear. We
would rather tell you that than have you wonder why the crew looks half-installed.

**Then type `/otto on` in the project where you want the crew.** RobotInc does nothing until you do. That is the whole setup.

Prefer the terminal, or bootstrapping headlessly — a dev container, a CI runner, a fleet of machines?
Same install, a different door:

```
claude plugin marketplace add Robot-in-the-Loop-Technology-Inc/RobotInc
claude plugin install robotinc@robotinc --scope user -y
```

`--scope user` installs it for you across every project on this machine (the same as the slash-command path
above); `-y` skips the confirmation prompt for unattended/scripted runs. No true one-liner exists yet —
marketplace-add is still its own step either way.

Once the crew is on, Otto is there when you open Claude Code. He introduces himself, looks at what you have already built —
your own subagents, skills and commands — and seats them under the right departments without touching a
single one of them. Then he gets to know you in a few questions, asked like a person rather than a form. If
you came in with actual work to do, he does the work first and gets to know you alongside it.

After that one switch you never have to run a command, learn a name, or read a manual to get the value. *(`/robotinc:otto` exists
if you want to re-run that deliberately, or re-seat yourself later. It is a shortcut — never the price of
admission.)*

Nothing gets generated. The crew, the 47 skills, and the routing already exist on disk, byte for
byte, the moment you install.

### Staying up to date

Short answer: **CI, not CD.** Every release is gated by our own pipeline before it publishes (validated,
version-bumped, or it doesn't ship) — that part is automatic on our side. Getting it onto your machine is
still pull, not push: manual command, or an opt-in auto-update toggle you turn on yourself. Nobody's crew
changes under them without a signal they asked for.

**Your install is pinned.** Claude Code records the version at install time and does not go looking for a new
one — so nothing about your crew changes underneath you. When you want what we shipped since:

```
/plugin marketplace update robotinc     # refresh the catalog
/plugin update robotinc@robotinc        # pull the new version
/reload-plugins                         # then restart Claude Code
```

**This manual path is the one we vouch for.** Auto-update exists — `/plugin` → **Marketplaces** → **robotinc**
→ **Enable auto-update** — and when it works it does exactly what you'd hope. But it is **off by default for
third-party marketplaces like ours**, and there are open Claude Code issues where it refreshes the catalog
without actually reinstalling the plugin, leaving you on the old build while reporting you're current. Turn it
on if you like; **don't rely on it to have delivered a fix you're waiting for.** Run the three lines above and
you know.

*(We'd rather say that than have you think you have a fix you don't. Every version we publish is a real bump —
CI refuses a release whose content changed without one, because Claude Code uses that version string as its
cache key: ship a fix without bumping it and every existing install silently skips the update.)*

Your `~/.claude/otto-profile.json` — seat, tier, verbosity, what the crew learned about you — is **yours**. It
lives outside the plugin and survives every update untouched.

> **Upgrading from `otto@robotinc`?** The plugin was renamed in 16.2.0, and a rename is the one thing
> auto-update cannot carry across. **Refresh the marketplace first** — your cached catalog still lists the
> old name, so installing the new one matches nothing and fails quietly:
>
> ```
> /plugin marketplace update robotinc
> /plugin uninstall otto@robotinc
> /plugin install robotinc@robotinc
> /reload-plugins
> ```

## Uninstall

```
/otto unplug          # preview: every switch and setting RobotInc left behind. Changes nothing.
/otto unplug --yes    # remove them, then prints the uninstall command for each scope it is installed at
```

Then run the command it prints (a plugin cannot uninstall itself), normally:

```
/plugin uninstall robotinc@robotinc     # or: claude plugin uninstall robotinc@robotinc
```

and start a **new** session. `/robotinc:offboard` is the guided version: it also finds the logs and state files,
shows you all of it, and asks before touching anything. Your profile and the crew's shop notes are yours and
are never removed unless you say so. `/plugin disable robotinc@robotinc` pauses without removing anything.

**Already uninstalled and it is still there?** No plugin needed for this:

1. `claude plugin list`. Uninstall removes only the user scope by default; repeat with `--scope project` and
   `--scope local` for any scope still listed, and `claude plugin uninstall otto@robotinc` if the pre-16.2.0
   name appears.
2. Delete any `"agent": "robotinc:otto-foreman"` (or `"otto-foreman"`) line from `~/.claude/settings.json`,
   `.claude/settings.local.json` and `.claude/settings.json`. A leftover line points at an agent that no longer
   exists.
3. Delete `~/.claude/otto-mode` and any `.claude/otto-mode` in your projects. Check nothing sets
   `ROBOTINC_MODE`.
4. Start a new session: a running or resumed one keeps the agent it started with.

> **Do not run `/plugin marketplace remove robotinc`.** It removes every plugin from that marketplace, not
> just this one. `/plugin uninstall` is the one you want.

## Watch it work

Ask for something ordinary and cross-functional — *"add rate limiting to the telemetry endpoint"* — and
the handoffs arrive in your session like this:

```
↳ 🟣 Vector (Architect)  — rate-limit schema + middleware boundary drafted
↳ 🔩 Bitforge (Engineer) — middleware + config on feature/rate-limit
↳ 🔘 Glitchtrap (QA)     — 4 tests added, green
```

Three real subagent calls, each one a colour-tinted name in Claude Code's own UI, each followed by a
one-line result. Nothing narrated, nothing role-played. (That's an illustration of the format, not a
transcript — but the shape is exactly what you get.) Every robot that fires also appends its line to
`.claude/otto-trace.log`, so the trail survives after the conversation scrolls away.

If Otto answers a cross-functional build like that one entirely by himself, that's the bug. If he answers
*"what branch am I on?"* by himself, that's the feature:

## Right-sized

A real company does not call a meeting to change a lightbulb. Otto sizes every request into a lane and tells
you which, so you can overrule him with a word.

| Lane | For | What happens |
|---|---|---|
| **Desk** | A lookup, a quick question, a small reversible edit | Otto does it himself, right now. No handoff. |
| **One robot** | A real piece of specialist work | One dispatch to whoever owns it, one line back. |
| **Team** | A feature | Two to four robots, working at the same time. |
| **Company** | *"Build me X"* | Spec, architecture, build, QA, security, sign-off. |

**Pace is a second dial.** The lane is who works on it; pace is how much process goes around the work.

| Pace | You say | What changes |
|---|---|---|
| **Quick** | "fast", "rough", "just get it working" | No meeting, no review, nothing offered for saving. Robots try it once and hand it back. |
| **Normal** | nothing | A confirmed goal on a feature or build, a review of anything that ships, a meeting only where it earns its time. |
| **Thorough** | "take your time", "do it properly" | A meeting before the plan, review on everything, a pre-mortem, and a four-line look back at the end. |

Otto never guesses the pace. If you have not said, have no saved default, and it is a team-sized job, he asks
once and that answer holds for the whole piece of work. He never asks on a small request.

Pace never lowers a safety floor: money, a deploy or a send is always ask-first, however quick.

*"Just do it"*, *"get the team on it"*, *"full company"* change the lane on the spot. Anything through a one-way
door (money, a deploy, a send) is never handled at the Desk, whatever its size.

**Nothing goes quiet.** Results are reported the moment each robot finishes, not when the slowest one does. If
a robot is still working when Otto's turn ends, you get a one-line notice saying who is out, on what, and for
how long, with a flag on anything that looks stuck.

**You can watch them confer.** On a build, before the plan is fixed, Otto runs a short huddle: the robots involved each say where they stand without hearing the others, then answer one another by name (or, if they all agree, say what could sink it). You can steer, and he closes with the decision, what moved it, and what is still open. No meeting at quick pace, and
none when the question is already settled. *"Quiet meetings"* turns it off.

**It learns you.** Correct the crew twice on the same thing and Otto offers to keep it as a shop note: a plain
line in a file of yours that rides along in future work. Nothing is learned silently, and a plugin update never
erases it. It stays small on purpose: ten notes per robot and per project, eight decisions per project, no list
across projects, and a hook refuses a write that would grow a file past its limit.

## One seat. A whole company fills the rest.

This is the actual promise, not a tagline: whatever seat you *don't* sit in, a robot already owns it,
end to end, and just reports the outcome.

| If you're the… | You hold the pen on | The crew runs autopilot on |
|---|---|---|
| **Engineer** | code & architecture calls | design, QA, security, GTM, pricing, PM |
| **Designer** | the UI/UX calls | architecture, code, tests, security, GTM |
| **Founder / solopreneur** | vision & go/no-go | everything below strategy |
| **Consultant** | the actual client work | the contract review, the invoice terms, the pricing |
| **Marketer** | positioning & copy | the schema, the tests, the security audit |

The robot sitting in your seat becomes a **co-pilot** — it proposes two or three options and waits for
your call. Every seat you *didn't* take runs on **autopilot**: it acts on routine work and only
interrupts you for a genuine fork or risk. A bookkeeper reviewing a contract never meets the architect —
`/otto` retires the departments a given seat doesn't need, and one line brings any of them back. Retiring is
not cosmetic: a `permissions.deny` on an agent **removes it from context entirely**, so a retired department
stops costing you its ~61 tokens on every turn. A bookkeeper never meets the architect, and never pays for
him either. (Verified on a real machine — the agent disappears from Claude Code's roster the moment the deny
lands, and returns when it's removed.)

## Not just for people who write code

RobotInc's core seven — chief of staff, product, project, sales & marketing, finance, support and research —
plus Otto himself run for everyone. A consultant hands a retainer offer to **Docket** and gets back the clauses
that will actually hurt, in plain English. A founder asks **Baudrate** to structure pricing tiers before
touching Stripe. A marketer asks **Holovox** for landing copy pitched at the audience they named. None of
that touches a line of code, because none of it needs to. The engineering department — architect,
engineer, QA, security, design — is there when you need it and gone from your `/otto` roster when you
don't.

## The crew

**Core — runs for everyone**

| Robot | Role | Handles | Tier |
|---|---|---|---|
| 🧰 **Otto** | Foreman / CEO | Routes every task, runs the Reality Check, signs off | *main thread* |
| 🤖 **Switchboard** | Chief of Staff | Inbox, calendar, follow-ups — and your Claude Code setup itself | standard |
| 📋 **Patchbay** | Product | Specs & PRDs, prioritisation, roadmap, user stories — *what* to build and *why* | standard |
| 📦 **Gantry** | Project | Sequencing, dependencies, blockers, branch safety, release gating — *how and when* it lands | fast |
| 🔵 **Holovox** | Sales & Marketing | Landing copy, positioning, launches, SEO | standard |
| 💰 **Baudrate** | CFO | Pricing tiers, unit economics, Stripe structure | standard |
| 📞 **Dialtone** | Support | Triage, replies in your voice, the pattern behind repeat tickets | standard |
| 🔷 **Sonar** | Research | Sourced facts — competitor scans, vendor evaluations, "what's current best practice" | standard |

**Departments — opt in per seat; retire the rest with one line**

| Robot | Role | Handles | Tier |
|---|---|---|---|
| 🟣 **Vector** | Architect | Schemas, API route maps, architecture diagrams — before code exists | deep |
| 🔩 **Bitforge** | Engineer | Clean, modular code and fixes, on isolated feature branches | standard |
| 🔘 **Glitchtrap** | QA | Automated tests, regression-first on bugs | standard |
| 🔒 **Cipherplate** | Security | Dependency/licence audits, secret hygiene, obvious vulnerabilities | standard |
| 🟢 **Cathode** | Design | Responsive, accessible UI — multiple layout options, not one guess | standard |
| 📜 **Docket** | Legal | Contracts, SOWs, NDAs, ToS — the clauses that actually hurt | standard |

Every robot runs on **the tier its work actually demands**: deep for architecture, standard for building and
judgment, fast for bulk and mechanical work. Cheap work runs cheap because that is where cheap wins; judgment
work does not, because a cheap model that needs three retries costs more than one clean pass.

**New models need nothing from you.** The tiers map to model aliases in one file (`config/model-tiers.json`), so
when Anthropic ships a new version behind an alias the crew is already on it. A whole new tier is a one-line
change there, and if you want one before we ship it, add `"modelTiers": { "deep": "<alias>" }` to your profile.
No robot's prompt names a model; CI fails if one does.

You never need to know a robot's name; describe the work and Otto routes it.

## Why here, and not somewhere else

RobotInc doesn't ask you to open a new tab, learn a new app, or hand your files to a hosted service. It
runs *inside* the tool you already write code, review contracts, and draft copy in — reading the files
that are actually on your machine. Install it and you own plain `.md`/`.json` files you can open, read,
and edit yourself: every robot's prompt is right there in plain text, with nothing hidden from you. (Your
conversations still go to Claude, exactly as they already do — RobotInc adds no service of its own, and
sends nothing anywhere.) And there's nothing new to pay for — it runs on the Claude subscription you
already have.

## What this does to your machine (read this)

RobotInc's hooks are small Node scripts in `hooks/`, and none of them sends anything anywhere. With the crew
**off** they do nothing, except tell Otto he is off if his prompt is still loaded (each one checks the switch first). With it on:

| Hook | When | Does |
|---|---|---|
| a bare `echo` + `otto-facts.mjs` | session start | Tells Otto whether he has met you and where your config lives. |
| `otto-trace.mjs`, `otto-state.mjs` | a robot finishes | One line to the trace log, the token ledger, and the recent-work file. |
| `otto-shift.mjs` | Otto's turn ends · a skill runs · a session resumes · you send a message | The "who is still working" notice; logs the skill's name. When the crew is off but Otto is still loaded, it reminds him he is off. |
| `otto-payroll.mjs`, `otto-goal-*.mjs` | a robot is dispatched · a session is compacted (re-states the active goal) | Bookkeeping: an unowned tool is logged, a build dispatch missing its brief is counted. Neither blocks. |
| `otto-notes.mjs` | a file is written or edited | Refuses a write that would grow the crew's notes or decisions files past their limits. Ignores every other file. |
| `otto-floors.mjs` | a robot runs a shell command | Stops a robot (never you) committing to `main`, once, with the reason. |

They are best-effort: without Node on your PATH the logs are not written and the notices do not appear, and
nothing else breaks, because routing lives in Otto's prompt and not in a hook.

Claude Code shows no consent dialog and no sandbox for plugin hooks — true of every plugin you'll ever
install, this one included. The files are dependency-free and commented. Read them before you install.

Installing changes nothing on its own: the crew is off until you run `/otto on` (or `/otto`), which sets
`agent: robotinc:otto-foreman` in that project's `.claude/settings.local.json` (or your global settings with
`--global`) so Claude Code speaks as Otto. `/otto off` removes it and you're back to stock. `/otto` will separately
propose changes to your `~/.claude/settings.json` — compaction threshold, a permissions allowlist,
`permissions.deny` for retired departments — and always shows the diff first. It never connects an email
account or a calendar without you saying so.

We say this plainly because we'd rather you trust the parts that are real than take our word for the
parts that aren't. Anywhere this plugin can only *encourage* good behaviour — manual compaction timing,
cost estimates, brevity — we say that too, instead of dressing a habit up as a system.

## Runtime dependencies

Nothing to install. The crew is markdown and JSON, copied to disk exactly as authored. The hooks and the
`/otto` switch use Node, which Claude Code users almost always have; without it the crew still routes and
reports, and you lose the logs, the notices and the one-command switch. Mac, Linux or Windows.

## Extending RobotInc

This repo is the source of truth — `agents/`, `skills/`, `commands/`, `hooks/` are exactly what installs,
byte for byte. `node scripts/validate.mjs` runs the same gates CI does: every robot needs the literal
phrase `use PROACTIVELY` in its description (that string drives auto-delegation) and at least one skill (a
department with no tools is a costume); every skill names the robot that owns it. See `CHANGELOG.md` for
what shipped and why.

## Reading the design

`RobotInc.md` is the **specification** — what RobotInc is, why it works the way it does, and the reasoning
behind the decisions, including the ones we got wrong and reversed. `docs/doctrine.md` is what the crew
believes and where it learned it, with every conflict between sources named rather than blended.

Neither is installable, and `RobotInc.md` is **not** a `CLAUDE.md` fallback. It used to be. A hand-maintained
parallel copy of a living product drifts — and it did, falling two versions behind and describing a crew that
no longer existed. Keeping it would have meant shipping two products under one name, which is the exact
failure the plugin exists to prevent. The plugin is the product; there is no second path.

---

*By [Robot in the Loop Technology Inc](https://robotintheloop.io).*
