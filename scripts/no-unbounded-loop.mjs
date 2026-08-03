// G4 — no unbounded-iteration language in a shipped prompt
// (docs/spec-dials-contract-22.15.0.md §8 names this gate). Its one known hit
// (skills/scaffold-service/SKILL.md:33) was tier-scaled and removed in
// v22.15.0 — scripts/validate.mjs's G4_ALLOWLIST is EMPTY as a result, and
// this detector is what keeps it that way.
//
// Single-sourced here so scripts/validate.mjs (the CI gate) and
// scripts/test-no-unbounded-loop.mjs (the negative test) apply the IDENTICAL
// rule and can never drift apart — same shape as no-builtin-list.mjs.
//
// WHAT IT CATCHES: prose that tells a robot to keep iterating without ever
// saying how much is enough — "re-run until clean", "loop it until green",
// "run it in a loop", or a bare `\d{2,3}[x×]` count sitting on its own. The
// rigor tiers (WORKSHOP/T1/T2/T3, docs/doctrine.md) exist precisely to answer
// "how much is enough"; a raw loop instead of a tier-scaled one either grinds
// forever at every gear or silently runs T3 rigor when Otto dispatched
// WORKSHOP. An explicit numeric cap ("capped at 3 cycles") is the other
// legitimate way to bound iteration and passes too — not every bounded loop
// needs to be tier-scaled (the dispatch-cycle cap in this very release is a
// hard ceiling at every tier, not a dial).
//
// WHAT IT DOES NOT DO: judge whether the cap is the RIGHT number, or whether
// a tier word nearby is load-bearing prose rather than a stray mention. It is
// a presence check, same footing as the CHEAPEST/NEGATED doctrine-tripwire
// gate in validate.mjs — cheap, direct, tied to one fact.
//
// WINDOW: "nearby" is the hit's line plus enough neighbouring lines to cover
// ~200 normalised (whitespace-collapsed) characters on each side, not an
// exact character offset into the raw file. Approximate on purpose — every
// phrase this gate looks for lives inside a numbered step or a bullet, and in
// this codebase's prose style a tier word or cap belonging to that step is
// always within a line or two of it.
//
// FALSE-POSITIVE GUARDS on the bare-count pattern specifically: `\d{2,3}[x×]`
// alone also matches a decimal ratio ("1.25×", a type-scale multiplier) and a
// Unicode hex-range notation ("U+255x"), neither of which is loop language —
// excluded by lookbehind. It additionally must share its line with a
// repetition verb (loop/run/retry/repeat/iterat-) so a growth multiplier
// ("becomes 10×") does not trip it: that is scale language, not iteration
// language, and flagging it would be exactly the noise dep-audit's own
// guardrail warns against ("a wall of noise trains the user to stop
// reading").

const PHRASE_PATTERNS = [
  { re: /\buntil clean\b/i, label: 'until clean' },
  { re: /\buntil green\b/i, label: 'until green' },
  { re: /\buntil it passes\b/i, label: 'until it passes' },
  { re: /\bin a loop\b/i, label: 'in a loop' },
];

// 2-3 bare digits immediately followed by x/×. Excludes a decimal ("1.25×")
// and a Unicode hex range ("U+255x") via lookbehind; the repetition-verb
// co-occurrence check happens at the call site (needs the whole line).
const BARE_COUNT = /(?<![\d.])(?<!U\+)\d{2,3}\s*[x×](?!\w)/i;
const REPETITION_VERB = /\b(loop|run|runs|running|retry|retries|repeat|repeats|repeating|iterat)/i;

const TIER_WORD = /\b(WORKSHOP|T1|T2|T3)\b/;
const NUMERIC_CAP = /\b(?:at most|no more than|up to|capped?(?: at| of)?|max(?:imum)?(?: of)?)\s+\d+\b/i;

const CONTEXT_LINES_CHARS = 200;

// True iff a tier word or an explicit numeric cap sits within ~200
// normalised characters of the hit line (see file header for why this is a
// line-windowed approximation rather than an exact char offset).
function hasNearbyContext(lines, hitLine) {
  let before = '';
  for (let j = hitLine; j >= 0 && before.length < CONTEXT_LINES_CHARS; j--) before = lines[j] + ' ' + before;
  let after = '';
  for (let j = hitLine; j < lines.length && after.length < CONTEXT_LINES_CHARS; j++) after = after + ' ' + lines[j];
  const window = (before + ' ' + after).replace(/\s+/g, ' ');
  return TIER_WORD.test(window) || NUMERIC_CAP.test(window);
}

// Scans `source` for unbounded-iteration language with no tier word or
// explicit numeric cap nearby. Returns `[{ line, phrase }]` (1-indexed line
// numbers). Pure — no I/O.
export function findUnboundedLoops(source) {
  const lines = (source || '').split(/\r?\n/);
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const { re, label } of PHRASE_PATTERNS) {
      if (re.test(line) && !hasNearbyContext(lines, i)) hits.push({ line: i + 1, phrase: label });
    }
    if (BARE_COUNT.test(line) && REPETITION_VERB.test(line) && !hasNearbyContext(lines, i)) {
      hits.push({ line: i + 1, phrase: line.match(BARE_COUNT)[0].trim() });
    }
  }
  return hits;
}
