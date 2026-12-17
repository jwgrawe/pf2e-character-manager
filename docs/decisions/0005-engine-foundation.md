# 0005: Rules engine foundation

- **Status:** Accepted, 2026-12-17. Pioneer is the foundation, and OCF is a development-time test oracle.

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

## Decision

Adopt **Pioneer's rules, character, interop and content libraries**, vendored at commit `175ac491` and maintained as our own fork. We do not track upstream; useful upstream fixes may be cherry-picked when their licence still allows it.

## Evidence

The hands-on spike is in [pioneer_handson.md](../research/02-build-path/pioneer_handson.md).

- **Tests:** about 7,500 tests, with only one stale assertion failing. After extraction into this repository: 7,422 pass, 0 fail, and `tsc` is clean.
- **Content breadth:** 96% of Foundry 8.7.2's Remaster character documents. The re-import against 8.7.2 works.
- **Homebrew:** HB-1, HB-3, HB-4 and HB-5 are expressible today, with HB-3's Deception training needing a workaround. HB-2 needs a spell-access rule element.
- **Accuracy:** checked against 262 Pathbuilder exports. Attack bonuses match exactly whenever the import is right. Most mismatches come from the Pathbuilder importer, not the engine. The real engine and content bugs found are listed in [engine-backlog.md](../engine-backlog.md).
- **Performance:** loading all packs is slow (15 s, 1.1 GB); core books only take 3.2 s. A full level-10 sheet takes about 160 ms, and an edit about 8 ms. Bundling packs at build time and loading them lazily is required.

## Consequences

- We own about 100k lines of AI-written code. We rely on its test suite and add golden characters and the homebrew test cases.
- **Content updates:** diff each new Foundry release against the committed packs and merge. Do not regenerate, because the committed packs contain hand fixes.
- **OCF** is not used as the engine. It is used as an independent oracle in tests for core-book characters; see the addendum below.

## Addendum: OCF hands-on result (2026-12-17)

The OCF spike ([ocf_handson.md](../research/02-build-path/ocf_handson.md)) found OCF to be the more polished engine:

- 49k unit tests and 3,514 conformance cases pass.
- Hand-checks of Foundry iconics Merisiel and Valeros (level 5) match on every value.
- Faster: a sheet in about 20–40 ms, and rules load in under 1 s.
- All five homebrew test cases are expressible after a 12-line engine fix.

It still covers only Player Core 1/2 and GM Core. Its Foundry converter prototype automatically converts about 40–50% of a new book, and new classes must be written by hand. The owner's campaign uses books beyond the core three, and "as much content as reasonably possible" is a requirement, so **content breadth decides**: Pioneer stays the engine (96% of Foundry's Remaster content, Foundry-native meanings).

**What we take from OCF:**
- It is a **test oracle**. Core-book characters are computed by both engines and every value is compared. OCF is Apache-2.0 and its `orc-2e` data is ORC, used as development-only test fixtures.
- **App requirements it surfaced:**
  - prompt for item modes during daily preparations;
  - track once-per-day innate spells;
  - set current HP on creation;
  - show roll-time bonuses, weaknesses and resistances.
- **Editor design:** its schema-generated forms are a reference for the "advanced" panel of our homebrew editor.

Upstream bugs found in OCF (patches in the spike notes) may be reported upstream.
