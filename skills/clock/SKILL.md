---
name: clock
description: Switch the RobotInc crew on or off in plain words. Use when the human says "clock out", "stand down", "turn off the robots", "work without the crew", "plain Claude", "clock in", "bring the crew back", "turn the robots on", or asks whether the crew is on. Runs /otto on|off|status; never anything else.
model: haiku
---

> **Home robot:** 🧰 Otto (Foreman). It is his switch. This skill exists so the switch still works when Otto
> is off and not listening.

> **`<config>` = the Claude config directory: the `CLAUDE_CONFIG_DIR` environment variable if set, otherwise
> `~/.claude`. **Check it; never hardcode the path.**

## Do exactly this

1. Map the request to one word: off-intent → `off`, on-intent → `on`, a question → `status`. Add `--global`
   only if the human said everywhere / all projects / by default.
2. Run it:

   ```
   node "${CLAUDE_PLUGIN_ROOT}/hooks/otto-mode.mjs" <word> [--global] --cwd="$PWD"
   ```

   If `${CLAUDE_PLUGIN_ROOT}` was not expanded, use the newest
   `<config>/plugins/cache/*/robotinc/*/hooks/otto-mode.mjs`.
3. Show the human the output verbatim, then follow its first line for the rest of the session. After `off`, work
   as plain Claude Code: no robots, no relay, no otto-state. After `on`, say that a new session loads Otto fully
   if the output says so.

Saying it is the consent: no second confirmation. Never edit any other file.
