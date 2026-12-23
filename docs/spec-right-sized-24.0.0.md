# 24.0.0 — Right-sized company

**Status:** built. **Live evidence:** Claude Code 2.1.357, headless (`claude -p`), 2026-12-23.

What changed, why, and what was measured versus only reasoned. The doctrine behind it is in
`docs/doctrine.md` §5; this file is the engineering record.

## 1. The problems, as reported and as found

| Reported by the human | Found in the repo |
|---|---|
| Small changes take a long time | Otto's prompt required a dispatch for everything ("Delegate by default", "A question is work"). Each dispatch loaded a 16–21K-char robot prompt, ~12.8K of it identical boilerplate. |
| Background robots seem to sit idle; never told when they finish | Subagents are background-by-default; the wave rule said "wait for the wave, relay the wave"; no Stop hook existed; pending markers never expired. |
| Should adapt to new models without being told | Aliases in frontmatter (good), but a hard-coded model set in the validator, model names in prose in ~10 files, and four hand-copied tables. |
| Turning it off or unplugging it is inconsistent | See §5. Six separate causes. |
| Would like to watch robots confer | No mechanism; exchanges happened inside Otto's paraphrase. |

Also found: CHANGELOG 22.15.0 described three hook files (`otto-waves.mjs`, `otto-flow.mjs`,
`hooks/otto-audit-ledger.mjs`) that never existed in `hooks/`. Waves and flow mode were prompt text only. The
changelog entry now says so.

## 2. Spikes (all run live, results as observed)

A throwaway plugin with a payload-dumping hook on every event, one fast-tier subagent and one skill.

| Question | Result |
|---|---|
| Is a Stop hook's `{"systemMessage": ...}` shown to the human? | **Yes.** Surfaces as an informational notice: `Stop says: <text>`. |
| Is a SubagentStop hook's `systemMessage` shown? | **No.** Present only in the hook response record; never rendered. So there is no per-robot "finished" notice. |
| Does the Stop payload say what is still running? | **Yes.** `background_tasks: [{id, type: "subagent", status: "running", description, agent_type}]`. `id` equals the `agentId` in the PostToolUse `async_launched` response, so it joins to our pending markers for elapsed time. |
| When a background subagent finishes after the turn ended, is the main agent woken? | **Yes.** A new turn runs with the result; the main agent can relay it. |
| Is `run_in_background: false` honoured on a plugin subagent? | **Yes.** PostToolUse returned `status: "completed"` with the content inline. |
| Do main-session hook payloads identify the main agent? | **Yes**, when one is set (`--agent` / the `agent` setting): `agent_type` is present on SessionStart, UserPromptSubmit, PreToolUse, PostToolUse and Stop. This is what lets a hook detect "crew off, but Otto's prompt is loaded". |
| What does PostToolUse look like for a skill? | `tool_name: "Skill"`, `tool_input: {skill: "<plugin>:<name>"}`. |
| What is `CLAUDE_PROJECT_DIR` in a hook? | The directory Claude Code was launched in, **not** the git root (launched in `proj/sub` with `.git` in `proj`: it was `proj/sub`). It is not set in Bash-tool commands. |

**Not spiked:** SendMessage continuation of a finished robot from Otto's seat. Otto's prompt and the `huddle`
skill say "if you have that tool" and fall back to a fresh dispatch.

## 3. Lanes

`agents/otto-foreman.md` now triages into Desk / One robot / Team / Company (table and rules in the prompt).
Gear, which robots and the ledger already understand, follows the lane: One robot → `answer` or
`small-change`; Team → `feature`; Company → `build`.

Consequences elsewhere:

- `hooks/otto-payroll.mjs` no longer denies an unowned (harness) agent on first sighting; it logs the sighting
  and allows. The deny cost a round trip on exactly the asks the Desk lane exists to speed up, and its own
  second-attempt escape hatch meant it never stopped anything.
- Flow mode was never a hook. It became "sticky iteration" in the first draft of the lane rules, and both are now replaced by pace (§8a).
- The goal anchor and spend footer fire on Team and Company only, as before (they were gear-gated already).

## 4. Completion contract

Prompt: foreground by default; relay each result as it lands; never end a turn with a robot out without
saying so. Mechanism: `hooks/otto-shift.mjs`.

| Event | Crew | Does |
|---|---|---|
| `Stop` | on | Reads `background_tasks`. If any subagent is running, prints one `systemMessage`: who (badge, name, role), on what, minutes out; `may be stuck` at 15 min. Closes out pending markers older than 90 min whose task is no longer listed, as `did not return` (through `otto-state.mjs`, so the state line is written the usual way). |
| `SessionStart` (resume, clear, compact) and `UserPromptSubmit` | **off**, and Otto is the main agent | Prints one line telling Otto he is dormant. Silent in every other case. |
| `PostToolUse` (`Skill`) | on | Appends `<ISO> <skill>` to `<config>/otto-skill-usage.log`. Names only. Halved when it passes 200 KB. |

`viewer/server.mjs`: "Working now" hides markers older than 90 min; trace and ledger are read from both
`<config>` and the `.claude` of the directory the viewer was started in (the hook writes to the latter when
it exists, and the viewer used to read only the former).

**The hook dispatcher in the original plan was not built.** One node process per event instead of two would
have saved roughly 35 ms per dispatch (measured: one hook run ≈ 36 ms), and the validator's per-script wiring
gates would all have had to be rewritten to allow it. Not worth the risk for that return.

## 5. The switch

Causes of "off does not always turn it off", all in 23.0.0:

1. Off is two things: a mode file (hooks obey at once) and an `agent` line in settings (read at session start).
   Mid-session, Otto's prompt stays loaded and obeyed one printed line, which a compaction or resume could lose.
2. `/otto off` cleared only this project's `settings.local.json`. An `agent` line set by `on --global`, or
   sitting in team-shared `settings.json`, still loaded Otto every session.
3. `/otto off --global` left any project with its own `on` file fully on.
4. The switch read and wrote `<cwd>/.claude/otto-mode` literally. From a subfolder, or after a `cd`, the file
   written and the file the hooks read were different files. Worktrees never saw their repo's setting.
5. The `otto_mode` fact was injected on `startup` only, never on resume, clear or compact.
6. Unplugging was a printed checklist that could not run after uninstall.

Fixes, all in `hooks/otto-mode.mjs` unless noted:

- `projectRoot()`: the nearest valid `.claude/otto-mode` walking up from cwd, then from `CLAUDE_PROJECT_DIR`,
  then the main checkout of a git worktree. A new switch is written at the git root (else cwd). The directory
  whose `.claude` *is* the config dir is never treated as a project.
- `on` writes the `agent` line where Claude Code will read it (the launch directory). `off` removes it from every
  directory between cwd / launch dir and the project root.
- `off --all`: global off, this project off, and every project in the registry (`<config>/otto-projects.json`,
  appended whenever `on` runs for a project) has its switch file and agent line removed. Projects switched on
  before 24.0.0 are not in the registry; `/otto off` inside them still works.
- Team-shared `.claude/settings.json` is reported with the exact line to delete and never edited.
- `status` is a doctor: env var (process and settings `env` blocks), both switch files, agent lines in all
  settings files, installed copies and scopes (from `plugins/installed_plugins.json`, read defensively), other
  projects still on. `NOT FULLY OFF` when hooks are silent but Otto would still load.
- `unplug`: a preview by default, `--yes` to act. Removes switch files, the registry and Otto's agent lines;
  `--deny-rules` also removes retired-department deny rules; never touches the profile or shop notes. Prints one
  uninstall command per installed scope.
- Dormant Otto: an off-switch block at the top of his prompt, plus the reminder line from `otto-shift.mjs` (§4).

## 6. Model tiers

`config/model-tiers.json` → `scripts/sync-models.mjs` → `model:` frontmatter. The validator reads the tier file
instead of a fixed set, fails on drift, and fails on a model name in agent, skill or command prose.
`hooks/otto-facts.mjs` appends `model_tiers=deep:<alias>,standard:<alias>,fast:<alias>` to the facts block,
merged with `modelTiers` from the profile if present. Skills that run inside their caller are `inherit`.

## 7. Prompt sizes

| File | Before | After |
|---|---|---|
| `agents/otto-foreman.md` (loaded every session) | 68,223 | ~19,500 |
| A typical robot (loaded per dispatch) | ~16,000 | ~5,300 |
| Largest robots (Switchboard, Baudrate) | ~21,400 | ~10,900 |

Ratchets in `scripts/validate.mjs`: Otto ≤ 20,000; any robot ≤ 11,000; any skill ≤ 8,000, except `roll-call`
(21,000) and `hiring-round` (18,500), which were tuned by live measurement and were not split in this release.

Moved out of Otto, loaded only when they fire: `session-open`, `goal-anchor`, `spend-footer`. Removed from Otto:
the hand-written state-file upsert (it measured 0/15; `hooks/otto-state.mjs` is now the sole writer). Moved out
of every robot: the long shared rules, now the `crew-handbook` skill, loaded at `gear=feature|build`.

## 8. New skills

`huddle`, `shop-notes`, `skill-stocktake`, `second-look`, `crew-handbook`, `session-open`, `goal-anchor`,
`spend-footer`. 39 → 47.

`second-look` is the crew's first review skill: findings must be pointed at, have a named failure, and be
checked against what already handles them; a blocker needs proof. Its double-check (two reviewers who cannot
see each other, both must pass, two fix rounds at most) is reserved for `T3` and one-way doors. The goal file
gained `Done when` and `Must not` sections, carried in every brief and walked line by line at sign-off.

## 8a. Pace, and the memory limits

**Pace** is a second dial beside the lane: quick, normal, thorough. The lane decides who works; pace decides how
much process goes around the work (goal file, huddle, `second-look`, what is offered for saving). The matrix is
in Otto's prompt. It replaces the old "sticky iteration" rule (three rounds on the same files now simply means
quick). Robots are not told the pace: it reaches them as the rigor tier they already understand (`WORKSHOP` at
quick). Floors are outside it: a one-way door, security on dependencies, auth and payments, and the `T3`
double-check apply at any pace.

**Memory limits are enforced, not requested.** `hooks/otto-notes.mjs` is a PreToolUse hook on `Write|Edit`. For
the three memory files only (`<config>/otto-lessons/*.md`, `./.claude/otto-lessons.md`,
`./.claude/otto-decisions.md`) it computes the file as it would be after the call and denies the call if that
is over the limit (10 notes and 1,500 characters; 8 decisions) and not smaller than before. A shrinking write
is always allowed, so an over-limit file can be pruned a line at a time. It never edits a file itself. It does
not see shell appends or hand edits; the next Write or Edit to that file is held to the limit. For every other
file it exits at once.

## 9. What is verified and what is not

Verified by test (`scripts/test-*.mjs`): the switch in every scope combination, subfolder, worktree, registry,
unplug; the Stop notice, marker close-out, dormant line, usage log; payroll log-only; the tier line.

Verified live: the spikes in §2, and the checks recorded in `CHANGELOG.md` for 24.0.0.

Not verified: SendMessage continuation; behaviour on Windows and macOS (this was built and run on Linux);
whether the smaller prompts change answer quality on real work. The token medians in `TASKS.md` are the measure
for that last one and need real sessions.
