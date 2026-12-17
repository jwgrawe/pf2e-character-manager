# 0005: Rules engine foundation

- **Status:** Proposed. Hands-on spikes are running; this record will be updated with the results.

## Context

Three ways to get a rules engine that computes the sheet from content plus the player's choices:

1. **Pioneer** (MIT, github.com/DavidDudson/pioneer)
   - **What it has:**
     - about 100k lines of TypeScript;
     - Foundry-native Rule Element semantics, predicates and formulas;
     - deep spellcasting and session state;
     - a Foundry importer with 62 converted books;
     - a Pathbuilder importer;
     - about 4,500 tests.
   - **Risks:**
     - about 10 weeks old, with one author, AI-written;
     - CI on `main` was red when reviewed;
     - content is imported once and then hand-corrected;
     - there is no homebrew editor.
2. **Open Character Format (OCF)** (Apache-2.0, github.com/pixelqueue/opencharacter)
   - **What it has:**
     - a clean, versioned spec and a TypeScript engine of about 27k lines;
     - a conformance suite and releases on npm;
     - session state and homebrew layering;
     - a hand-check found no numeric errors.
   - **Limits:**
     - covers only the three core books;
     - expansion classes would have to be hand-built.
   - **Also useful** as an independent oracle for differential testing.
3. **From scratch:** our own engine, using Foundry predicates and a modifier model, with about 22 effect kinds. Estimated at 30–45 agent-days before the UI.

## Decision criteria

- Tests pass, either at a findable commit or after trivial fixes.
- Numbers match Pathbuilder exports and Foundry pregenerated characters.
- Expansion-book coverage, and a working re-import from current Foundry releases.
- [Homebrew test cases](../homebrew-test-cases.md) HB-1 to HB-5 can be expressed.
- Can be extracted into a plain TypeScript workspace.
- Performance.

## Leaning

Pioneer as the engine and importer, frozen at a green commit and owned by us from then on, with OCF as a test oracle for core-book characters. To be confirmed by the spikes.
