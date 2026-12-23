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

## What it looks like

The meeting is a quoted block, so the bar down the left edge is the room: the human can see at a glance where
it starts, who is speaking, and where it ends. A bell opens it, a gavel closes it. Nothing else you print ever
uses that bell or gavel.

    🔔 **Huddle** — should the free tier need a card up front?
    In the room: 💰 Baudrate · 🔵 Holovox · the number that decides: paying customers in 90 days

    > 💰 **Baudrate** · CFO
    > Card up front. Every free account costs us support time and two in a hundred ever pay. I'd want
    > Holovox's guess at how many signups a card wall scares off before I'd budge.
    >
    > 🔵 **Holovox** · Sales
    > No card! A launch runs on volume, and a card wall cuts the room in half before the show starts.
    > Baudrate, what does one free user actually cost us?
    >
    > 💰 **Baudrate** → 🔵 **Holovox**
    > About forty cents a month. Fine. No card, but a hard usage cap, and I'm writing down that I said so.

    🔨 **Huddle closed** — no card at signup; card at the usage cap.
    Dissent — 💰 Baudrate: "revisit at 500 free users."
    Next: 📋 Patchbay specs the cap · 🔵 Holovox writes the signup copy · check tickets per free user in two weeks.

A speaker's header is badge, name, role. From round two on, the header shows who is answering whom
(`💰 **Baudrate** → 🔵 **Holovox**`). One blank quoted line between speakers. Every word inside the block is
the robot's own.

## Run it

**The human must see the whole meeting, in order.** Whenever you print, print the bell line (if it is not on
screen yet) and then **every line said so far that is not on screen yet**, oldest first: round one always
appears before round two, never instead of it. "Don't pause" from the human means skip the question in step 4;
it never means skip round one. Before the gavel, check that each robot's round-one answer is on screen.

1. **Open it:** the bell line with the question, then who is in the room and the number that decides. It is
   always the first line of the first thing you print. Two to
   four robots. Without a named number, Baudrate and Holovox will both be right and disagree.

2. **Round one: everyone at once.** One message, one foreground dispatch per robot (`gear=answer`,
   `tier=WORKSHOP`, the fast or standard model tier). Each brief carries the question, the facts, and this:

       Huddle. You are speaking in a meeting, not writing a report. Under 80 words, in character: your
       voice line is how you talk here, and someone reading without your name should know it is you.
       Do not announce yourself. Take a side: where you stand, the one reason that decides it, and what
       you want from a colleague, by name. Plain sentences, no headings, no bullets, no bold.
       You have not heard the others.

   Give each robot only the question, never another robot's answer: they anchor on it.

3. **Print round one in the block, verbatim.** If you are pausing (step 4), print it now and stop. If you are
   not, print it after round two in this order: the bell line, `Round one` and its block, `Round two` and its
   block. Never start a meeting's output with anything but the bell. The human watching is the whole
   point: a round they did not see did not happen. No paraphrase, no tidying a robot's phrasing into yours, no
   merging two voices, and never skip straight to round two, even when told not to pause.

4. **Stop and let the human in.** One line under the block: *"That's the room. Steer it, or shall I let them
   answer each other?"* A steer goes into round two as `🧑 **You**` at the top of the block. If they say go, or
   said up front not to pause, continue.

5. **Round two, only if positions conflict.** If they agree and one merely asked the other for a number, that
   is a follow-up for the close, not a round. Continue the same robots with SendMessage where the tool is
   available, so each keeps its context; otherwise re-dispatch with the round-one lines included. Each hears
   the others and answers one of them by name in under 60 words: what moved you, what you still hold. Print it
   as a second block with `→` headers. **Two rounds is the hard cap.**

6. **Close it yourself with the gavel, three lines, outside the block:** the decision (or the fork, if it is
   the human's to make) · the strongest dissent, quoted and attributed, unsoftened · who does what next and how
   it will be checked. If nobody dissented, say "No dissent" and give the sharpest caveat instead.

## A robot's `ask:` (the two-robot huddle)

When a robot ends its result with `ask: <Robot> — <question>`, show the exchange the same way, without the
bell or gavel (two robots talking is a word in the corridor, not a meeting):

    > 🔩 **Bitforge** → 🟣 **Vector**
    > One table for plans and add-ons, or two?
    >
    > 🟣 **Vector** → 🔩 **Bitforge**
    > Two. Measure twice: add-ons will grow their own columns within the month.

Dispatch the colleague in the foreground with the question, only the facts it needs, and "answer your colleague
in a sentence or two, in character". Then continue the asker (SendMessage if available, else a fresh brief
carrying the answer). One hop. If the colleague asks back, that is a huddle: run it properly or put the fork to
the human.

## Rules

- Under 80 words a robot, two rounds, four robots. A longer meeting is a failure of the question.
- A one-way door is never decided in a huddle. The huddle produces the recommendation; the human says yes.
- If everyone agrees in round one, say so in one line and move on. Agreement is a result.
- Dissent is never dropped from the close. A blended answer hides the one thing the human needed to see.
