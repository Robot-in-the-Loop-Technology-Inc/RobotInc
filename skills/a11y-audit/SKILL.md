---
name: a11y-audit
description: Accessibility audit — keyboard traps, focus order, labels, contrast, screen-reader semantics. Use when shipping UI, or asked whether it is accessible.
model: sonnet
---

> **Home robot:** 🟢 Cathode (Design). Fixes that need markup or logic changes go to **Bitforge**; a
> regression guard for a fixed failure goes to **Glitchtrap**.

## When to use
Before shipping any interface, and whenever someone assumes an automated checker's green tick means the
product is usable. It does not — automated tools catch roughly a third of real failures.

## Size
**`WORKSHOP`/`T1`:** the automated pass plus step 1 (keyboard reachability), scoped to the components this
change touched. **`T2`:** the full manual pass, steps 1-6, but still targeted — scoped to the components this
change touched, not the whole surface. **`T3`:** the full manual pass, steps 1-6, unabridged across the whole
surface — that is the pre-ship act, and nothing about it is optional once you are there.

## Steps

1. **Keyboard only. Unplug the mouse.** This finds more real bugs than every other step combined.
   - Can you reach every interactive element with `Tab`? In an order that matches the visual layout?
   - Is the focus ring **visible** on each one? (`outline: none` with no replacement is the single most common
     accessibility bug in modern codebases.)
   - Can you *escape* every modal, menu and dropdown? A keyboard trap is a total lockout, not an inconvenience.

2. **Semantics before ARIA.** A `<button>` is better than a `<div role="button">` with four handlers. Check
   headings descend in order, landmarks exist, lists are lists, and every form control has a real `<label>`.
   **The first rule of ARIA is not to use ARIA** — bad ARIA is worse than none, because it overrides what the
   browser already knew.

3. **Contrast.** Text against its actual background — including over images, in hover states, and on disabled
   controls. WCAG AA: 4.5:1 body, 3:1 large text and UI boundaries. Measure it.

4. **Non-visual meaning.** Is any information carried by colour alone (a red border, a green dot)? Add a shape,
   an icon, or text. Do images have alt text that says what they *mean*, and decorative ones `alt=""`?

5. **Motion, timing, zoom.** Honour `prefers-reduced-motion`. No content that disappears on a timer. Usable
   at 200% zoom and at 320px wide.

6. **Rank by who is locked out.** A keyboard trap blocks people completely; a missing `alt` on a decorative
   icon does not. Report in that order, each with the concrete fix and the file.

## Guardrails
- Automated output is a starting point, never the report. Say which findings were tested by hand.
- **Never claim conformance.** You can say "these failures found and fixed", not "this is WCAG compliant".
  Compliance is a legal claim — that's **Docket's** territory.
- Never remove a focus style to make a design look cleaner. Restyle it instead.
- Hand code fixes to Bitforge; ask Glitchtrap to guard the fixed ones so they cannot silently return.

## Field rules (added in 24.0.0)

- **Focus is managed, not just reachable:** a dialog or menu keeps focus inside while open and returns it to what opened it on close. Flag a positive tab order and anything focusable that is hidden from assistive tech.
- **Targets are big enough:** at least 24 by 24 CSS pixels on the web, 44 by 44 on native.
- **Changes are announced:** status updates and form errors reach a screen reader, each error is tied to its field, and a placeholder is never the only label.
- **For a custom component, write what a screen reader would say** (name, role, value). Bitforge can then check the fix without the tooling.
