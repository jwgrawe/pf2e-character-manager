# Pioneer (DavidDudson/pioneer): should we extract its rules libraries?

**Date:** 2026-12-17.
**Repo state read:** `main` @ `175ac49` (2026-12-16, "refactor(rules): extract rules-core from rules-sdk (#2994)").
**Clones:** `/tmp/hunt/pioneer/repo` (shallow, read-only). I also made a blobless, history-only clone at `/tmp/ro_pioneer/hist` for commit statistics.

**Method: nothing from Pioneer (or any other repo) was installed, built, or run.**
- I ran no npm, bun, node, or test suites.
- I only read files.
- My own analysis scripts are in `/tmp/ro_scripts_pioneer/`: `deps.py`, `backlog.py`, `outrules.py`, `coverage.py`, `gapdetail.py`. They ran with `python3 -I` and read Pioneer's and Foundry's JSON and TS only as data.
- The GitHub API was blocked for this session, so I got CI status from the public GitHub Actions web pages via WebFetch.
- Foundry comparison corpus: `/tmp/data/pf2e/repo`, pf2e **8.7.2** (commit `b81a14a9`). Pioneer pins **pf2e-8.6.0**, so there is a small drift.

---

## TL;DR verdict

**Extract the engine plus the Foundry importer, together with `character/domain`.** This is conditional on our stack being TypeScript (web UI in Tauri or Electron, or Node).
- **Extraction effort:** about 1–2 weeks of agent work to get a standalone MIT TS workspace with green tests. Add about 2–4 weeks of ramp-up before we are productive in about 100k LOC of dense code.
- **Compared with building our own:** the earlier from-scratch estimate (`foundry_engine_sizing.md`) was about 21–28k LOC and 30–45 agent-days, for a shallower engine.
- **If we pick a non-TS stack:** Pioneer becomes **learn-from-only**. The ADRs, the importer's gap backlog and the test fixtures are still very valuable as a specification.
- **Pathbuilder importer:** it comes nearly for free with `character/domain`, but it is low priority for the user.

**Main risks:**
- One maintainer, 10 weeks old, 100% AI-co-authored.
- 0 stars and 0 forks.
- CI on `main` is currently red.
- Very high churn.

So: **fork-and-freeze at a green commit**. Do not plan to track upstream.

---

## 1. Monorepo map, LOC, dependency graph

The workspace uses Nx 24 and Bun 1.4.4.
- **Apps:** `api` (Elysia + Drizzle/Postgres), `web` (Angular 22), `edge`, `storybook`.
- **Libraries:** 53 Nx projects, each tagged `platform:any|web|server`.

**Platform-neutral (`platform:any`) libraries we would take.** LOC counts exclude specs.

| Group | Libs | src LOC | spec files / ~cases |
|---|---|---|---|
| Shared kernel | `shared/kernel` (zod brands, Temporal), `shared/utils`, `shared/bench` | 1.8k | 20 |
| Rules: model | `rules/core` (5.4k), `rules/sdk` (6.4k; content-kind schemas, formula-reference catalogue) | 11.8k | 34 / ~150 |
| Rules: languages | `rules/formula` (1.4k), `rules/predicate` (1.1k; Kleene 3-valued), `rules/dice` (1.9k) | 4.4k | 21 / ~200 |
| Rules: elements | `rules/rule-elements` (6.3k; zod schema per element, content registry, packs) | 6.3k | 57 / ~347 |
| Rules: grants | `rules/grants` (3.5k; GrantItem/ChoiceSet fixpoint resolution, root slots) | 3.5k | 22 / ~169 |
| Rules: engine | `rules/engine` (11.3k; statistics, stacking, breakdowns, strikes, spellcasting, battle forms, IWR, effects) | 11.3k | 74 / ~615 |
| Rules: catalog | `rules/catalog` (3.3k; pack loaders, prerequisite matcher, coverage audits; tests run against real packs) | 3.3k | 76 / ~388 |
| Character domain | `character/domain` (34.3k; document and migrations, build/slots, inventory, runes, companions, crafting, **play state**) | 34.3k | 215 / ~1,639 |
| Character application | `character/application` (8.6k; services over ports, in-memory repos) | 8.6k | 72 |
| Foundry interop | `interop/foundry` (22.3k) and CLI `tools/content-import` (3.4k, Bun APIs) | 25.7k | 109 / ~779 |
| Pathbuilder interop | `interop/pathbuilder` (4.2k) | 4.2k | 15 / ~132 |
| Pioneer file format | `interop/pioneer` (0.8k) | 0.8k | 5 |
| Homebrew | `homebrew/domain` (0.65k), `homebrew/application` (1.6k) | 2.2k | 8 / ~69 |

**Totals:**
- Engine slice (shared + rules): about 42k LOC.
- With `character/domain`: about 77k.
- With Foundry interop and the CLI: about 102k.
- With Pathbuilder: about 107k.
- Desk research said "~108k LOC". That matches the whole slice, not the engine alone.
- Desk research said "131 spec files". That is wrong: the engine-relevant libraries alone have about 630 spec/test files and about 4,500 cases.

**Dependency graph.** Found by parsing imports in non-test sources.
- Rules libraries import only `zod` (v4.6), `@pioneer/shared/*`, and each other. `fast-check` and `@faker-js/faker` appear only in testing helpers.
- `interop/foundry` adds `htmlparser2` and `domhandler`.
- `shared/kernel` adds `uuid` and `temporal-polyfill`.
- **No Angular, Elysia, Drizzle, or Postgres imports in any of these.**
- Layer order: `core → sdk → formula/predicate/dice → rule-elements → grants → engine → catalog`. `character/domain` sits on top of all of the rules libraries. `interop/pathbuilder` depends on `character/domain`.

**Bun-only APIs:**
- Only in `rules/catalog/src/rune-fixtures.ts` (test fixture: `Bun.Glob`, `Bun.file`) and in `tools/content-import` (`Bun.Archive`, `Bun.file`, `Bun.write`, `Bun.Glob`).
- Tests use `bun:test` (about 640 files) and `vitest` (about 135 files). The two APIs are near-identical, so swapping needs only an import codemod. Alternatively, we keep Bun as a dev tool; it is MIT.

**Nx is build orchestration only.** The code uses ES2025+ features (`Iterator.prototype.filter`, `Array.fromAsync`), TypeScript 6, and JSON imports. Path aliases `@pioneer/*` are declared in `tsconfig.base.json`. Content is imported via an alias: `@pioneer/content/packs/*` → `content/packs/*`.

**Extraction steps (about 1–2 weeks):**
1. Copy the libraries above, plus `content/packs/core-rules` (hand-authored statistics, proficiency table, and variants; the engine needs these).
2. Copy the `i18n/*.json` message catalogues. The engine emits message descriptors, not text (ADR-0009).
3. Replace Nx with pnpm or Bun workspaces and keep the `@pioneer/*` package names (or rename them).
4. Port the content-import CLI from Bun APIs to Node, or keep it on Bun.
5. Choose a **last-green commit**, because `main` is currently red.
6. Delete about 300 lines of custom oxlint rules, or keep them.

**Bonus:** `character/application` is written against ports (`*Repository`, `*Directory`) and ships in-memory implementations. A local SQLite or file adapter for a desktop app is therefore a clean swap.

The Angular `feature` and `ui` libraries are about 90k LOC and also MIT. They are reusable only if we pick Angular. They call the API over HTTP through `data-access`, so the adapters would need replacing.

## 2. Tests and CI

**Quality.** I read samples from `stacking.property.test.ts`, `modifiers.test.ts`, `translate-proficiencies`, and the catalog tests.
- Tests are good: real PF2e scenarios (an AC stack with conditional shield, frightened, and a suppressed status bonus).
- Property tests use fast-check across about 120 files.
- Catalog tests load the real committed packs (Player Core dragon form, kitsune Change Shape, animist spellcasting, Automatic Bonus Progression).
- The house rule is "small stateful fakes, no mocks", and it is enforced by `audit:specs`.

**CI** (`.github/workflows/ci.yml`, plus bench, content-coverage, generation-sweep, deploy and backup workflows) uses an affected-only Nx plan. Status seen on GitHub's public Actions pages on 2026-12-17:
- `main` CI: the last 25 runs were **0 success, 3 failure, 22 cancelled**. The head commit (#3523) **failed**. A recent PR is titled "fix(ci): repair the red checks on main".
- All CI runs (PRs included): 1 success, 15 failures, 9 cancelled in the latest 25.
- The latest Dependabot run failed.
- The README has no badges, and there are no releases.
- Commits are squash-merged by the user. **I could not verify that any recent `main` commit is green.** We would need to bisect for a green state, or fix the tests ourselves after extraction.

## 3. Rule-element coverage

**Vocabulary** (`libs/rules/core/src/rule-key.ts`): 59 keys.
- They follow Foundry's names and semantics: GrantItem, ChoiceSet, RollOption, ItemAlteration, FlatModifier, AdjustModifier, Strike, AdjustStrike, DamageDice, DamageAlteration, Note, Resistance, Weakness, Immunity, TempHP, FastHealing, AdjustDegreeOfSuccess, RollTwice, SubstituteRoll, BattleForm, CreatureSize, Sense, MartialProficiency, CriticalSpecialization, Aura, MultipleAttackPenalty, DexterityCap, LoseHitPoints, SpecialStatistic, and others.
- **Pioneer adds typed elements in place of Foundry's path-based ones:**
  - `Change` (selector + mode) and `Proficiency` replace `ActiveEffectLike` and `BaseSpeed`.
  - `SpellcastingEntry`, `SpellSlots`, `FocusSpells`, `FocusPool`, `InnateSpells`, `RepertoireSpells`, `RepertoireCount`, `SignatureSpells`, `PoolSpells`, `DeitySpells` and `Language` replace Foundry's code paths and journal tables.
- Every key except `Aura` (schema only) has consumers in engine, grants, or `character/domain` code.

**Measured translation rate.** I joined Pioneer's 27,393 output entries to Foundry documents by `_id` and subtracted the importer's committed per-rule backlog. **In Foundry Remaster character packs** (14,784 docs, 12,700 rule instances), **73% translated and 27% left in the backlog.**

| Foundry key (task weight) | Remaster instances | % translated |
|---|---|---|
| FlatModifier (16%) | 2,491 | **84%** |
| ItemAlteration (14%) | 1,419 | **51%** (gaps: `description` 267, `other-tags` 209, `traits` 162, damage-dice-faces, potency/striking runes, area-size) |
| ActiveEffectLike (13%) | 1,237 | **38%** (only skill/proficiency raises, reach and dying-max; gaps are mostly class-specific `flags.system.*`, familiar abilities, bulk addends, flankable, ancestryhp) |
| GrantItem (12%) | 1,197 | **90%** |
| RollOption (11%) | 1,114 | **85%** |
| ChoiceSet (6%) | 1,017 | **70%** |
| Note (5%) | 503 | **77%** |
| Resistance (3%) | 556 | **73%** |
| DamageDice (2.5%) | 402 | **58%** |
| AdjustDegreeOfSuccess (2%) | 253 | **97%** |
| AdjustModifier (2%) | 375 | **82%** |
| Strike (2%) | 239 | **86%** |
| BaseSpeed (1.6%) | 239 | **97%** |

- **Weighted by the task's frequency weights, about 71%.**
- "Translated" here means "not in the backlog". About 1.3% of that is TokenLight/TokenMark, which Pioneer drops on purpose.
- An untranslated rule does not drop its entry. The entry is imported with the rules that did translate, and the gap is logged in `content/import/<pack>.json`.
- About 340 Remaster character-pack documents are not in Pioneer's output at all, mostly because they are newer than 8.6.0.
- **Caveat:** "translated" does not prove the engine evaluates the rule correctly. The tests suggest it does, but I did not run them.

**Spellcasting: yes, deep.**
- Entries, slots (ADR-0041), prepared spells as choice slots (ADR-0044), repertoire, signature, focus pool and focus spells, innate, divine font and school curriculum pools.
- Spell attack and DC are derived per entry (ADR-0030); spell damage reads its entry (ADR-0051).
- Staves and wands are supported.

**Session state: yes.** `character/domain/play-state.ts` is the "one place every play edit and every part of play state is gathered".
- HP is stored as damage + temp, so max-HP changes carry through.
- Dying, wounded and doomed are on a death track.
- Conditions with values, active effects with endings, resources spent, spell slots and active spells.
- Rests, turn start and end with triggers, shield damage, consumables, toggles, exploration activity, environments, companions.
- Each edit is a command.

**`subfeatures.proficiencies`: handled.** `interop/foundry/src/translate-proficiencies.ts` turns it into `Proficiency` elements per statistic (saves, perception, weapon/armor categories, spellcasting, class DC). Unmapped keys and class-DC attribute overrides are reported. Class `trainedSkills` and skill raises have their own translators.

**Designs that fit the user's "technically changeable" request well:**
- **Statistics are content.** AC, saves, skills, HP, speeds, Strikes and spell DCs are defined by formulas in the hand-authored `core-rules` pack.
- **The proficiency bonus table is content** (ADR-0026).
- **Variant rules are packs:** Proficiency Without Level, ABP and others.

## 4. Foundry interop

**Input:** the pf2e **source tree** (`packs/pf2e/**/*.json`, `system.pf2e.json`, `static/lang/*.json`, and the CONFIG modules). The importer downloads the GitHub tag tarball and pins its SHA-256 (ADR-0031). It handles pre-6.0 layouts (ADR-0077). It is pinned at 8.6.0; current Foundry is 8.7.2, which has the same layout. I did not test 8.7.2.

**It covers:**
- **Localization:** `PF2E.*` keys are resolved from `en.json` (merged as the manifest lists them), and `@Localize` is expanded. Unresolved keys are reported.
- **Inline tags:** `@UUID`, `@Check`, `@Damage`, `@Template`, `@Embed`, `[[/r]]`, `[[/act]]`. Descriptions become a structured rich-text AST with check, damage, template, link and duration nodes, plus per-degree outcomes (ADR-0019).
  - Remaining enricher gaps: 1,833 in total. The largest groups are `@UUID[journals]` (358), `[[/act]]` (298), `@Check[options]` (164) and `@Damage[options]` (142).
- **Formulas:** `@actor.*` paths are rewritten to Pioneer's closed reference catalogue (`@level`, `@attr.dex`, `@prof.<sel>`; ADR-0016). Paths with no rewrite are reported. Results round down (ADR-0014).
- **Predicates** keep Foundry's syntax but are stored as flattened node tables (ADR-0094).

**Workflow caveat.** The import is a **one-off bootstrap per pack**: the committed JSON then becomes the source of truth and is hand-corrected (ADR-0031).
- `--apply-rules`, `--apply-enrichers` and similar commands patch only the backlog.
- **Errata does not arrive by re-import.** Re-running from a newer Foundry pin is possible, but it would overwrite Pioneer's hand fixes.

**Committed data:** 62 packs (42 ORC, 18 OGL, plus homebrew "evergreen" and core-rules).
- 27,393 entries in 105 MB of JSON, in Pioneer's own schema, not Foundry's.
- Every entry keeps `externalIds.foundry`.
- Also included: AoN page and URL enrichment, prerequisite predicates, and `supersedes` links from legacy to remaster entries.

## 5. Pathbuilder importer and homebrew

**Pathbuilder** (`interop/pathbuilder`, 4.2k src + 2.3k spec):
- Reads the export JSON (zod-validated) and maps names to content, including legacy-name tables.
- Places boosts, feats, skills, spells (caster pairing), focus, innate and languages into the build's slots.
- Produces an import report (unmatched items) and a **discrepancy report** that compares Pathbuilder's totals and ranks with the engine's.
- Fixtures: 2 real exports (`mordred.json`, `briar-rose.json`).
- Solid, but depends on `character/domain`. Roadmap snapshot: M8 at 2 of 8 Pathbuilder stories.

**Homebrew:**
- Homebrew packs use **the same `ContentEntry` schema and rule elements as official packs**, so homebrew mechanics feed the engine exactly like official ones. That meets our requirement at the data level.
- Pack dependencies and load order (ADR-0057), supersede/fork, and character files that embed the homebrew they use (ADR-0059).
- `homebrew/domain` and `homebrew/application` are mostly multi-user server concerns (visibility, access policy, campaign enablement) and of little use to a personal desktop app.
- **There is no entry editor or rule-element editor yet** (M7 at 0 of 5). Authoring today means hand-written JSON against the zod schemas.
- **ActiveEffectLike-style "set any path" is deliberately absent.** Homebrew must use the typed vocabulary.

## 6. ADRs worth adopting

There are 97 ADR files (numbered 0001–0094; numbers 0062 and 0090 are used twice), not "~50". The most useful:
- **0001:** one pure, synchronous engine (no I/O, clock or randomness) that returns breakdowns. Target under 10 ms for a level-20 character.
- **0002:** Kleene 3-valued predicates. Namespaces are "known" or "situational", so situational modifiers appear on the sheet as *conditional lines* and become toggles when rolling. **This is the best idea in the repo for a session-time sheet.**
- **0004:** store inputs only. Manual overrides are effects with an origin and appear in breakdowns.
- **0008 / 0016:** keep Foundry's names and semantics, but replace path-based elements (ActiveEffectLike) with typed ones (`Change`, `Proficiency`), with formula paths in a closed catalogue. This gives validation, explainability and clean homebrew, at the cost of per-path translators.
- **0014:** formulas keep fractions and round down once at the end.
- **0026 / 0030 + rules-engine.md:** statistics and proficiency tables as content; per-weapon and per-entry statistic families.
- **0031:** import once, then own the JSON, with a committed backlog of untranslated items. **This needs reconsidering for us**, because we want re-import on Foundry updates.
- **0032 / 0039:** a grants fixpoint with root slots; derived conditions (encumbered) as grant roots, never stored.
- **0040–0050 / 0062–0063 / 0067:** every piece of spellcasting is a rule element. This replaces Foundry's code and journal tables, and is exactly the gap our sizing note flagged.
- **0056 / 0059:** a character file of inputs only, with `{pack, slug}` references and embedded homebrew.
- **0064:** rule limits (invested items, hands, rune slots) as table data that a variant can change.
- **0018:** "Foundry is the live play surface". This is the opposite of our needs, although their play state was built anyway.

## 7. Licensing, maintenance, bus factor

**Licensing:**
- `LICENSE`: **MIT** (2026, David Dudson), with a footnote that it covers code only.
- `NOTICE.md`: Paizo Community Use Policy (no charging and no sign-up gates for Paizo content); ORC for Remaster rules text; OGL 1.0a for the 18 legacy books, with Section 15 notices required on a Legal page.
- Foundry pf2e code is Apache-2.0. Foundry's own Paizo partnership does not extend to Pioneer, and Pioneer takes only ORC/OGL content and relies on CUP for the rest.
- Pack manifests declare `ORC`, `OGL` or `homebrew`.
- The licence of the hand-authored `core-rules` pack data is not stated separately; MIT presumably applies. **This is ambiguous.**
- Some packs include Lost Omens and Adventure Path material, which is CUP-reliant (setting names).
- **Effect on us:** reusing the code under MIT is clean. Reusing the packs means inheriting their ORC/OGL/CUP obligations, which suit a free, personal app.

**Maintenance and bus factor:**
- **1 author.** 1,411 commits from 2026-10-07 to 2026-12-16 (about 10 weeks). Every commit carries a Claude Sonnet or Opus co-author trailer.
- 0 stars, 0 forks, 174 open issues, no releases.
- Heavy churn: libraries were restructured in the last week (rules-core extracted Dec 15; rule-elements moved Dec 12).
- `main` CI is red.
- The roadmap snapshot (Oct 13) is stale. Roughly: builder in progress, sheet about 40%, solo play just started, homebrew authoring not started.
- **Bus-factor risk is high, but MIT plus a freeze mitigates it.** We would own the fork.
- **Comprehension risk is also real:** the code style is very dense (branded zod types everywhere, many small translators) and nobody but its AI-assisted author has reviewed it.

## 8. Brief comparison with Open Character Format (OCF)

|  | Pioneer | OCF (`pixelqueue/opencharacter`) |
|---|---|---|
| Licence | MIT | Apache-2.0 (also permissive; needs NOTICE and attribution) |
| Scope | PF2e only, deep: 62 books, companions, battle forms, crafting, play state | Multi-system engine (5e, ORC 2e, Draw Steel, *WN…); its PF2e-like "orc" pack covers the core three books |
| Content semantics | **Foundry-native** rule-element names, predicates and selectors, translated to typed equivalents; a converter tracks gaps against Foundry | Its own YAML pack format and spec (v0.4.1); content is hand-authored for that format |
| Path to more content | Foundry importer (about 73% of rules translate today; the rest is logged) | Hand-author or write a converter to OCF YAML |
| Size and maturity | about 100k LOC engine-side; 1 dev; red CI | Engine about 28k LOC; 139 commits; CI badge and npm packages |

- **Pioneer's advantage:** Foundry-native semantics. Homebrew written in Foundry's vocabulary works, and about 27k entries already exist.
- **OCF's advantage:** a cleaner, smaller, published, versioned spec. But PF2e Remaster breadth would have to be built.

---

## Bottom line for the build-path decision

**If we pick a TS stack (web UI in Tauri or Electron):**
1. Fork Pioneer at a green commit.
2. Extract `shared/*`, `rules/*`, `character/domain` (+ `character/application` ports), `interop/foundry`, `tools/content-import`, `interop/pathbuilder`, `content/packs/core-rules` and the i18n catalogues into an MIT workspace without Nx. About **1–2 weeks** to green.
3. Either reuse Pioneer's 62 committed packs as our content, or re-run the importer against a newer Foundry pin. We would need to decide between "own the JSON" (their ADR-0031) and "re-import with overlays".
4. Build the desktop UI and local persistence ourselves. Pioneer's Angular UI is reusable only if we choose Angular.
5. Gap work after that: ItemAlteration, ActiveEffectLike flags (class-specific), DamageDice/DamageAlteration, enrichers, and a homebrew editor UI.

**If we pick a non-TS stack:** learn from it only.
- The ADRs (especially 0002, 0004, 0008, 0016, 0030, 0040–0050) serve as our design spec.
- `content/import/*.json` backlogs serve as a test list.
- The two Pathbuilder fixtures and the catalog scenario tests serve as golden cases.
