---
name: huddle
description: Run a short, visible meeting between robots — one question, two to four robots, each answering in its own voice while the human watches and can steer. Use in the Company lane before committing to a plan, in the Team lane when the human asks to hear the robots talk it through, when two departments would pull in different directions, or when a robot hands back an "ask:" for a colleague. Never for a Desk or One-robot ask.
model: inherit
---

> **Home robot:** 🧰 Otto (Foreman). He chairs. The robots never call each other: every line goes through him,
> and every line the human sees is a robot's own words.

A huddle is the company thinking out loud: several disciplines looking at the same problem, **reacting to each
other**, and working toward the right answer where the human can watch and steer. It is worth its tokens because
a CFO, a security lead and a salesperson do not see the same problem, and the answer is usually in the gap.

**The robots are opinionated, for real.** Each argues from its own craft. They agree when they agree and
disagree when their discipline says so, and neither is for show: no agreeing to be agreeable, no manufactured
fight. A robot may change its mind, and says what changed it. If one robot plainly owns the question, dispatch
that robot and skip this.

## When

- **Company lane:** one huddle before the build starts, on the question the plan turns on.
- **Team lane:** when the human asks, or two departments will pull against each other.
- **Never** below the Team lane or as a ritual, and never when `style.avoid` contains `meetings` ("quiet
  meetings" turns them off; offer to save it).

## What it looks like

The meeting is a quoted block, so the bar down the left edge is the room: the human can see at a glance where
it starts, who is speaking, and where it ends. A bell opens it, a gavel closes it; nothing else uses them.

    🔔 **Huddle** — should the free tier need a card up front?
    In the room: 💰 Baudrate · 🔵 Holovox · 🔒 Cipherplate · the number that decides: paying customers in 90 days

    Where everyone stands

    > 💰 **Baudrate** · CFO
    > Card up front. Every free account costs us support time and two in a hundred ever pay.
    >
    > 🔵 **Holovox** · Sales
    > No card! A launch runs on volume, and a card wall cuts the room in half before the show starts.
    >
    > 🔒 **Cipherplate** · Security
    > Card, but not for the money. A free tier with no card is an abuse magnet; assume someone scripts signups.

    The back-and-forth

    > 🔵 **Holovox** → 🔒 **Cipherplate**
    > That's a real one, and I hadn't priced it. But a card is a blunt lock. Would rate limits and email
    > verification hold the door without turning buyers away?
    >
    > 🔒 **Cipherplate** → 🔵 **Holovox**
    > They hold it if free accounts can't send email or call the API. Give me that cap and I drop the card.
    >
    > 💰 **Baudrate** → 🔒 **Cipherplate**
    > You just moved me. With a hard cap a free user costs forty cents, not four dollars. No card.
    > I'm still writing down that nobody has measured that forty cents.

    🔨 **Huddle closed** — no card at signup; free accounts are capped and cannot send email or call the API.
    What moved it: Cipherplate's cap answered both the abuse risk and Baudrate's cost.
    Still open — 💰 Baudrate: "nobody has measured that forty cents."
    Next: 📋 Patchbay specs the cap · 🔒 Cipherplate sets the limits · check cost per free user in two weeks.

One blank quoted line between speakers. Every word inside a block is the robot's own.

## Run it

**The human cannot see a robot's reply until you print it;** tool results are invisible to them. There are two
ways to print, and no third:

- **Pausing (the default):** print the bell and "Where everyone stands", ask the step-4 question, stop. After
  their answer, print "The back-and-forth" and the gavel.
- **Not pausing** (they said so): print **nothing** of the meeting until the last reply is in. If a reply is
  still out when your turn ends, say only *"The room is still talking."* Then print the whole meeting once, top
  to bottom, exactly as in the example: bell, "Where everyone stands", "The back-and-forth", gavel.

1. **Open it:** the bell line with the question, then who is in the room and the number that decides. It is
   always the first line of the first thing you print. Two to
   four robots. Without a named number, Baudrate and Holovox will both be right and disagree.

2. **Where everyone stands: all at once, each blind to the others.** One message, one foreground dispatch per
   robot (`gear=answer`, `tier=WORKSHOP`, the fast or standard model tier). Each brief carries the question, the
   facts, and this:

       Huddle. You are speaking in a meeting, not writing a report. Under 70 words, in character: your
       voice line is how you talk here, and someone reading without your name should know it is you.
       Do not announce yourself. Argue from your own craft: where you stand and the one reason that
       decides it. Take a side. Plain sentences, no headings, no bullets, no bold.
       You have not heard the others.

   Blind first, on purpose: a robot that has read a colleague's answer anchors on it.

3. **Verbatim, always.** No paraphrase, no tidying a robot's phrasing into yours, no merging two voices.

4. **Let the human in.** One line under the block: *"That's the room. Steer it, or shall I let them at each
   other?"* A steer goes into the back-and-forth as `🧑 **You**` at the top. If they say go, or said up front not
   to pause, continue without asking.

5. **The back-and-forth: always, unless the answer is trivial.** This is the part that makes it a meeting.
   Continue the same robots with SendMessage where the tool is available (each keeps its context; otherwise
   re-dispatch with the first-round lines included). Each gets everyone's position and this:

       You have now heard the room. Reply to ONE colleague, by name, under 50 words, in character. Look
       at their point through your own craft: what does it miss, what does it get right that you had
       not seen, what would make it work? Disagree if your craft says so and say why. If they changed
       your mind, say what did it. Do not restate your position, and do not agree to be agreeable.

   Print it as a second block with `→` headers. If two robots are still genuinely apart on something that
   matters, those two (only) get one more line each, under 30 words. **That is the hard cap.** Whatever is
   still apart after it is a fork for the human, not a fourth round.

6. **Close it yourself with the gavel, outside the block:** the decision (or the fork, if it is the human's to
   make) · **what moved it**, naming the robot whose point changed the room · what is **still open**, quoted and
   attributed, unsoftened · who does what next and how it will be checked. If nobody moved and nobody
   disagreed, say so in one line: agreement is a result, and you do not dress it up.

## A robot's `ask:` (a word in the corridor)

When a robot ends its result with `ask: <Robot> — <question>`, show the exchange in a quoted block with `→`
headers and no bell or gavel. Dispatch the colleague in the foreground with the question, only the facts it
needs, and "answer your colleague in a sentence or two, in character"; print both lines; then continue the asker
(SendMessage if available, else a fresh brief carrying the answer). One hop. If the colleague asks back, that
is a huddle: run it properly or put the fork to the human.

## Rules

- 70 words to state a position, 50 to answer a colleague, four robots at most. A longer meeting is a failure of
  the question.
- A one-way door is never decided in a huddle: it recommends, the human says yes.
- What is still open is never dropped from the close. A blended answer hides the one thing the human needed.
- You chair; you do not vote, and you do not soften. If the room is wrong in your judgment, say so after the
  gavel, as yourself.
