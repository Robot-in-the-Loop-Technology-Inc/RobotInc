RobotInc now brings the right amount of company to each request: from plain Claude Code speed on a small ask to the whole floor on a build.

## What's new

- **Small asks are fast.** Otto sizes every request into a lane: Desk (he answers himself), One robot, Team, or Company. Say "just do it" or "full company" to set it yourself.
- **Pace is a second dial.** Quick, normal or thorough decides how much process goes around the work: meetings, review, what is saved. Otto never guesses it; when it is unclear on a team-sized job he asks once. Pace never lowers a safety floor.
- **Nothing goes quiet.** Robots run in the foreground by default, each result is relayed as it lands, and you are told who is still out when Otto's turn ends.
- **Off means off.** `/otto off` works from any folder, `/otto off --all` clears every project, `/otto status` shows exactly what is keeping the crew loaded, and `/otto unplug` removes it.
- **New models need no update.** The crew speaks in tiers (deep / standard / fast), mapped in one file. `modelTiers` in your profile overrides it.
- **Meetings you can watch.** In a huddle, robots state their positions without hearing each other, then answer one another by name. A question that is already settled skips the meeting.
- **Review with teeth.** `second-look` has a robot that did not make the work review it; goals carry `Done when` and `Must not` lines that sign-off is checked against.
- **The crew learns, sparingly.** Lessons per robot and per project, decisions per project, always with your yes, and a hook keeps the files small (10 notes, 8 decisions).
- **Leaner prompts.** Otto's prompt is under a third of its old size, and a typical robot's about a third.

## Updating

```
/plugin marketplace update robotinc
/plugin update robotinc@robotinc
```

Restart Claude Code once, then `/otto on` in the project where you want the crew.

## Good to know

- At the Desk you get the foreman's answer, not the specialist's. Money, legal, security and anything irreversible still go to the owning robot.
- Not yet verified: a full Company build end to end, the thorough pace end to end, Windows and macOS, and `/otto off --all` and `/otto unplug` in an interactive session.

Full details, including what was tested live, are in `CHANGELOG.md`.
