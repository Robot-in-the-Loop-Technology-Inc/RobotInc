// The inverted no-name-list detector (docs/spec-payroll-rule-22.14.0.md §8).
//
// Single-sourced here so scripts/validate.mjs (the CI gate) and
// scripts/test-otto-payroll.mjs (N9, tested in BOTH directions) apply the
// IDENTICAL rule and can never drift apart.
//
// UNUSUAL ON PURPOSE. Every other gate in this codebase asserts a list is
// COMPLETE (the ROBOTS-map cross-checks, STOCK_AGENT_IDS). This one asserts a
// list is ABSENT: no hardcoded set/array of built-in agent-type names may live
// in hooks/*.mjs. It is NOT a check against Anthropic's list — there is no
// source of truth to check against, and that absence is the entire point of
// the payroll rule (onPayroll() recognizes the payroll by membership, never
// the harness by an enumerated name list, which is what lets it survive a
// Claude Code upgrade that ships an eighth built-in with zero code changes).
//
// It is a check that no such list was HELPFULLY RE-ADDED. The natural next
// edit, months from now, when a new built-in ships and someone notices the old
// names mentioned nowhere in code, is to add a `BUILTINS` set back "for
// clarity" — with today's names, missing the new one. That edit would pass
// every other test and silently reintroduce the exact rot this build deleted.
// This gate makes that specific, well-intentioned mistake fail CI immediately.
//
// It keys on the VARIABLE NAME a revival always uses, never on Anthropic's
// built-in names — so it names no built-in, and does not itself rot. A list
// re-added under a wholly unrelated identifier is out of scope by construction
// (there is no non-name-based way to tell a built-in list from our own
// STOCK_AGENT_IDS / ROBOTS lists, since the ONLY structural difference is the
// content — the very thing there is no authoritative source for). The gate
// targets the revival that actually happens: a telltale-named const bound to a
// Set or array literal.
export const BUILTIN_LIST_IDENTIFIER =
  /\b(BUILT[_-]?INS?|BUILTIN_(?:TYPES?|AGENTS?|NAMES?)|HARNESS_(?:TOOLS?|AGENTS?|TYPES?))\b\s*=\s*(?:new\s+Set\s*\(|\[)/;

// True iff `source` (a hooks/*.mjs file's text) contains a re-added built-in
// name list. Pure — no I/O.
export function detectBuiltinNameList(source) {
  return BUILTIN_LIST_IDENTIFIER.test(source || '');
}
