# 0010: Reference oracles for rules accuracy (OCF engine, Pathbuilder exports)

- **Status:** Accepted, 2026-12-17.

## Context

Golden characters ([CLAUDE.md](../../CLAUDE.md)) pin numbers we worked out by hand from the books. That catches regressions, but it is no independent check: a misread rule is asserted as written. We need a second implementation to compare against, and a large body of real characters to find rules nobody thought to test.

Two references are available:

- **The Open Character Format engine** (`@opencharacter/engine`, Apache-2.0) with its `orc-2e` pack (ORC License). It is an independent implementation of the Remaster core rules, and its character format is a plain document we can translate into a build. The hands-on spike ([ocf_handson.md](../research/02-build-path/ocf_handson.md), ADR 0005's addendum) found it accurate but patched two engine paths (homebrew packs and innate casting) to run its examples.
- **Pathbuilder 2e exports.** The pathmuncher test fixtures (MIT) hold about 260 exports with Pathbuilder's own totals. Pathbuilder is closed source and sometimes wrong, but its numbers are what most players see.

## Decision

1. **`tools/oracle` compares our sheets with OCF's.** It translates an OCF character into a golden build, computes both sheets and compares level, AC, HP, Perception, saves, class DC, Speed, skills, Lores, spell DC and attack, and Strike attack and damage.
   - It runs OCF's 17 example characters (vendored unmodified, Apache-2.0, with a NOTICE) and every golden character written as an OCF document.
   - **Every difference is triaged** in `tools/oracle/triage.ts` with a verdict (`ours`, `ocf`, `model`, `build`) and the rule text that decides it. Its test fails on a new untriaged difference, on a stale triage entry, and on any golden difference that is not OCF's.
   - `ours` verdicts are bugs and go to the [engine backlog](../engine-backlog.md).
2. **OCF is a dev-only dependency.** `@opencharacter/engine` and `@opencharacter/orc-2e` are `devDependencies` of `tools/oracle` only. Nothing under `apps/` or `packages/` imports them, and they are never bundled or shipped. Attribution is in `THIRD_PARTY_NOTICES.md`.
3. **No OCF patches.** The oracle computes sheets and Strikes with fixed dice only, which never reaches the two paths the spike patched. It uses the unpatched npm release; `ocf-sheet.ts` documents what it avoids. An OCF upgrade is a version bump plus a re-triage.
4. **`tools/accuracy` measures agreement with Pathbuilder.** It imports every export in the given directories through our Pathbuilder importer and reports per-statistic agreement and the characters that differ. It is a survey, not a gate: Pathbuilder's own mistakes and our importer's gaps both show up, so it has no pass threshold. Its numbers are recorded in the engine backlog when they move.

## Consequences

- A rules change that moves a number on a real character shows up in the oracle test or the next accuracy run, with the character and statistic named.
- Writing a golden character as an OCF document as well costs some time; the translation (`tools/oracle/translate.ts`) covers the core classes, ancestries and items the goldens use and reports what it could not translate.
- The oracle depends on network installs of two npm packages for development. The app's build does not.
- OCF disagreements are recorded rather than "fixed" on our side: where OCF is wrong (for example, Precise Strike without panache) the verdict says so and cites the rule.
