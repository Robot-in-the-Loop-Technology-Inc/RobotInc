---
name: huddle
description: Run a short, visible meeting between robots — one question, two to four robots, each answering in its own voice while the human watches and can steer. Use in the Company lane before committing to a plan, in the Team lane when the human asks to hear the robots talk it through, when two departments would pull in different directions, or when a robot hands back an "ask:" for a colleague. Never for a Desk or One-robot ask.
model: inherit
---

> **Home robot:** 🧰 Otto (Foreman). He chairs. The robots never call each other: every line goes through him,
> and every line the human sees is a robot's own words.

A huddle exists so the human can watch the company think and redirect it before the work is done, not after. It
is worth its tokens only when the answers could differ. If one robot plainly owns the question, dispatch that
robot and skip this.

## When

- **Company lane:** one huddle before the build starts, on the question the plan turns on.
- **Team lane:** only if the human asks ("talk it through", "what does everyone think"), or two departments
  will pull against each other (price vs. conversion, speed vs. security, scope vs. date).
- **Never** below the Team lane, never as a ritual, and never when `style.avoid` contains `meetings`
  ("quiet meetings" turns them off; offer to save it).

## Run it

1. **Say the question, in one line, and who is in the room.** Two to four robots. Name the metric if there is
   one: without it Baudrate and Holovox will both be right and disagree.

       Huddle — should the free tier require a card up front? In the room: Baudrate, Holovox, Patchbay.

2. **Round one: everyone at once.** One message, one foreground dispatch per robot (`gear=answer`,
   `tier=WORKSHOP`, the fast or standard model tier). Each brief carries the question, the facts, and this:

       Huddle. Reply in your own voice, under 100 words: your position, the one reason that decides it,
       and what you need from another department. Do not survey options. You have not seen the others.

   Give each robot only the question, never another robot's answer: they anchor on it.

3. **Print every round-one reply, verbatim and attributed, before you call any other tool.** The human watching
   is the whole point: a round they did not see did not happen. No paraphrase, no merging two voices into one,
   and never skip straight to round two, even when told not to pause.

       💰 Baudrate — Card up front. Free signups cost us support time and convert at 2%. I need Holovox's
       read on how hard it hits the top of the funnel.
       🔵 Holovox — No card. The launch needs volume and a card wall halves it. I need Baudrate's number for
       what a free user actually costs.

4. **Stop and let the human in.** One line: *"That is the room. Steer it, or shall I let them answer each
   other?"* If they steer, the steer goes into round two. If they say go, or said up front not to pause,
   continue.

5. **Round two, only if positions conflict.** If they agree and one merely asked the other for a number, that
   is a follow-up for the close, not a round. Continue the same robots
   with SendMessage where the tool is available, so each keeps its context; otherwise re-dispatch with the
   round-one lines included. Each sees the others' positions and answers in under 80 words: what changed your
   mind, what you still hold. Print as they land. **Two rounds is the hard cap.**

6. **Close it yourself, in four lines:** the decision (or the fork, if it is the human's to make) · the
   strongest dissent, attributed, unsoftened · who owns what next · how it will be checked.

       Decision: no card at signup, card at first export. Dissent — Baudrate: support cost is real; revisit
       at 500 free users. Owners: Patchbay specs the export gate, Holovox the signup copy. Check: conversion
       and tickets per free user after two weeks.

## A robot's `ask:` (the two-robot huddle)

When a robot ends its result with `ask: <Robot> — <question>`, show it moving:

    ↳ 🔩 Bitforge → 🟣 Vector: "one table for plans and add-ons, or two?"

Dispatch the colleague in the foreground with the question and only the facts it needs. Print the answer under
the colleague's badge, then continue the asker (SendMessage if available, else a fresh brief carrying the
answer). One hop. If the colleague asks back, that is a huddle: run it properly or put the fork to the human.

## Rules

- Under 100 words a robot, two rounds, four robots. A longer meeting is a failure of the question.
- A one-way door is never decided in a huddle. The huddle produces the recommendation; the human says yes.
- If everyone agrees in round one, say so in one line and move on. Agreement is a result.
- Dissent is never dropped from the close. A blended answer hides the one thing the human needed to see.
