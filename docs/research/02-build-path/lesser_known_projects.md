# Lesser-known PF2e/SF2e projects: what can be reused

Researched 2026-12-17. Goal: find open-source pieces for a permissively licensed (MIT preferred), desktop-first
PF2e Remaster character builder/manager with homebrew support and its own rules engine.

## Method

- GitHub repo search through the API: about 60 queries (builder/character/sheet/calculator/engine/rules/remaster/
  pathbuilder/foundry packs/rule elements/schema/parser/api/AoN/pfsrd2/SF2e, `topic:` searches, and per-language
  searches for Rust/TS/Python/Go/Kotlin/C#/Dart/Java). GitHub code search was not available because the gh token was
  invalid, but repo search worked.
- Also searched: npm (very productive), crates.io, GitLab (mostly translations), SourceHut (nothing relevant) and
  web/Reddit.
- Not searched:
  - Codeberg blocked this IP (HTTP 429).
  - PyPI search needs JavaScript.
- License checks: each LICENSE file was fetched from raw.githubusercontent. The GitHub API reports
  "NOASSERTION"/null wrongly for several repos (Runehall, Pioneer and Character Forge are actually MIT/MIT/Apache-2.0).
- Shallow-cloned (code read, never run) into `/tmp/hunt/`: opencharacter, pioneer, runehall, nexus, and Pf2eTools
  (history only).

## The landscape

There are hundreds of PF2e repos. More than 90% are Foundry modules, translations, macros, encounter tools, AI/MCP
rules bots, or abandoned single-author sheets with no license. However, **two serious, permissively licensed,
Remaster-first rules engines appeared in Oct 2026**. Neither is in the "already known" list, and both change the
build calculus:

1. **Open Character Format (OCF)**: Apache-2.0 engine, plus a fully modelled ORC pack for Player Core 1/2 and GM Core.
2. **Pioneer**: MIT. A TypeScript port of Foundry-style typed rule elements with a Foundry importer, a Pathbuilder
   importer and a homebrew domain.

Both are about 2 months old, single-maintainer and heavily AI-assisted (AGENTS.md/CLAUDE.md). Expect churn. That
said, they are well engineered (ADRs, specs, hundreds of tests).

---

## Ranked top finds

### 1. Open Character Format — pixelqueue/opencharacter ⭐ most important find

- **Links:** https://github.com/pixelqueue/opencharacter · https://opencharacterformat.org · npm `@opencharacter/engine`,
  `@opencharacter/spec`, `@opencharacter/orc-2e`, `@opencharacter/orc-sf-2e`.
- **License:**
  - Code and spec: **Apache-2.0**. The root LICENSE was verified; `packages/spec` is Apache.
  - `packs/` folder: CC0 by default.
  - The `orc-2e` and `orc-sf-2e` packs: **ORC License**, with full notices in the pack LICENSE. Rules text is
    paraphrased and setting/Reserved Material is stripped out.
- **Stack:** TypeScript, pnpm monorepo. The engine has no Node dependency (runs in browser, Tauri or Electron) and its
  only dependency is `semver`.
- **Activity:** 5★, 1 fork. Created 2026-10-09, last push 2026-12-09, spec v0.4.1, 139 commits (102 by one author,
  Mitchel Pigsley).
- **Remaster:** yes, Remaster only. Pre-Remaster (OGL) content is deliberately excluded.
- **What it is:** a game-agnostic character format.
  - Packs hold a game's rules as YAML data: fields with formulas, effects with stacking policies, choices, grants,
    prerequisites and actions.
  - A reference engine (about 27k lines of TS in `packages/engine/src`) exposes `loadRuleset`, `computeSheet` (every
    value with a breakdown), `listOptions`, `applyChanges`, `startAction` (guided creation, level-up, Strike, cast,
    skill actions, afflictions, buy/sell/invest), `withHomebrew` (a character's own homebrew layered on), `upgrade`
    (move a character to new pack versions) and `createExport`.
  - Character files store **only player choices**; every number is derived.
  - There is a JSON-Schema spec plus a language-neutral conformance suite (`packages/spec/tests/cases`: sheets,
    options, changes, actions, formulas, loads, upgrades), so an engine port to Rust or another language is possible.
- **orc-2e pack coverage** (per its README; spot-checked):
  - All 16 ancestries with heritages and ancestry feats, 64 backgrounds, all 16 classes from level 1 to 20 with
    every class feat, 51 archetypes, every general and skill feat, 55 skill actions.
  - Spellcasting of every kind with every spell from the three books; full equipment, runes and alchemical items;
    afflictions, conditions and Bulk.
  - Variant rules: Free Archetype, Automatic Bonus Progression (ABP) and Proficiency without Level.
  - About 4,800 files.
- **Sample data:**
  - `feats/general/toughness.yaml` is `effects: [{target: hp.max, op: add, value: level}, …]`.
  - Stacking is declared per bonus type (circumstance/status/item = highestOnly, etc.).
  - Prerequisites are formulas (`when: attributes.cha.mod >= 3`).
  - 19 worked example characters are in `examples/characters/orc-*.yaml`, with expected values in comments (for
    example AC 20). These are useful as fixtures.
- **Homebrew tooling:** `apps/web-editor` (Apache-2.0, local only) is a pack editor.
  - Forms are generated from the JSON Schemas, with live formula checking, a translation table and a preview that
    computes an example character.
  - It saves comment-preserving YAML and uses git as the database.
  - It is essentially a ready-made homebrew editor design.
- **Gaps and caveats:**
  - Content covers **only Player Core, Player Core 2 and GM Core**. There is no Howl of the Wild, Rage of Elements,
    War of Immortals, Treasure Vault, Battlecry!, Lost Omens or Adventure Path material.
  - No setting deities (you define your own deity), no animal companions/familiars/eidolons as creatures, and some
    feats are "text only".
  - The spec is 0.x and could change.
  - Single maintainer.
  - Missing books would have to be authored as packs, for example by writing a Foundry→OCF converter.
- **Verdict: REUSE CODE + DATA, and seriously consider adopting it as the rules engine and character format.**
  - It is the closest existing thing to "own rules engine, data-driven, homebrew-layerable, permissive".
  - The ORC pack is the legally cleanest Remaster dataset found anywhere.

### 2. Pioneer — DavidDudson/pioneer

- **Link:** https://github.com/DavidDudson/pioneer
- **License:** **MIT** code (LICENSE verified; the API says NOASSERTION because NOTICE.md exists). Content is used
  under the Paizo Community Use Policy / ORC; see NOTICE.md.
- **Stack:** TypeScript Nx monorepo, Bun + Elysia + Drizzle/Postgres API, Angular web app.
- **Activity:** 0★. Created 2026-10-07, last push 2026-12-15, very active.
- **Remaster:** yes, Remaster-first.
- **Reusable pieces:**
  - `libs/rules` (about 108k LOC, 131 spec files) is a **pure TS engine** with no I/O, shared by browser and server
    (ADR-0001):
    - zod-typed **Foundry-aligned rule elements** (FlatModifier, GrantItem, ChoiceSet, RollOption, AdjustModifier,
      DamageDice…). Path-based Foundry elements are replaced by typed ones (ADR-0008).
    - Three-valued predicates (ADR-0002).
    - A formula language (`@level`, `@attr.dex`…).
    - A statistic engine with PF2e stacking and breakdowns.
    - Grant resolution with cycle detection.
    - A Proficiency-without-Level variant handled as a pack.
  - `libs/interop/foundry`: Foundry rule elements ↔ Pioneer translators.
  - `libs/interop/pathbuilder` (6.5k LOC, with tests and fixtures `briar-rose.json` and `mordred.json`): Pathbuilder
    import with a discrepancy report.
  - `libs/homebrew`: domain and infrastructure for homebrew packs. The authoring UI (milestone M7) has not started.
  - `content/packs`: **62 book packs** converted from Foundry into Pioneer's typed JSON (105 MB), including Player
    Core, Player Core 2, GM Core, Howl of the Wild, Rage of Elements, War of Immortals, Treasure Vault, Battlecry!,
    Lost Omens…
  - About 50 ADRs. These are excellent design reading for exactly our problem.
- **Caveats:**
  - Heavy server-centric stack; we'd extract `libs/rules/*` and `libs/interop/*`, not fork the app.
  - The builder is about 70% done (M3) and the sheet about 40% (M4).
  - Single dev.
  - The content packs are derived from Foundry data, so they carry mixed OGL/ORC licensing plus Community Use terms.
    That data is not MIT.
- **Verdict: REUSE CODE.** The rules engine libs and the Pathbuilder/Foundry interop are MIT and directly match a
  "Foundry rule-element semantics, our own engine" plan. Also the best design reference.

### 3. Runehall — jaymoh2010-max/runehall

- **Link:** https://github.com/jaymoh2010-max/runehall
- **License:** **MIT** code (LICENSE verified). LICENSES.md maps the data provenance: Foundry data (mixed OGL/ORC) plus
  AoN-derived traits, afflictions and runes.
- **Stack:** TypeScript, React + Fastify + `node:sqlite`, local-first.
- **Activity:** 0★. Created 2026-11-13, last push 2026-12-17.
- **Remaster:** yes. Core sources by default, with an "expanded sources" toggle.
- **Reusable pieces:**
  - **Foundry pack → compendium ingest scripts** (pinned to a Foundry commit; sparse-clone recipe in `docs/DATA.md`).
  - AoN ingest for traits, afflictions and runes.
  - `src/server/pathbuilder.ts`: an 830-line Pathbuilder JSON importer.
  - About 32k LOC of hand-coded shared rules (`rules.ts` alone is 7k LOC): spellcasting, class grants, afflictions,
    persistent damage, turn automation.
  - A Pathbuilder-style 3-column sheet UI and compendium audits.
- **Caveats:** rules are hand-coded with a "curated always-on effects" approach. The compendium is prose, not
  structured rule elements. It also bundles a VTT and multi-user server.
- **Verdict:** REUSE pieces (ingest scripts, Pathbuilder importer) and LEARN from the sheet UX. Do not adopt as engine.

### 4. Telescope + sf2e-schema + sf2e-data — goodmustache (Starfinder 2e)

- **Links:** https://github.com/goodmustache/telescope · /sf2e-schema · /sf2e-data
- **License:** Apache-2.0 code and schema. The data is ORC, with its tools Apache-2.0.
- **Stack:** Bun, SvelteKit static single-page app; pure TS engines in `packages/ruleset`, `character` and `builder`;
  Protobuf → JSON Schema + TypeScript.
- **Activity:** 0★. Telescope was created 2024-10, the schema and data 2026-11; all pushed 2026-12-16.
- **Remaster:** SF2e uses the same core engine as PF2e Remaster.
- **Reusable pieces:**
  - A **versioned content model**: sources → dated releases → entities plus **overrides/errata**. Consumers pin
    releases, and the later release wins.
  - Characters are human-readable YAML files on disk.
  - A per-check bonus breakdown in play mode.
  - A "spec:check" rule that every requirement has a test.
- **Verdict:** LEARN FROM (errata and versioning design, file-based characters). The SF2e data matters only if
  SF2e support is wanted.

### 5. Nexus Character Sheet — nexus-ttrpg/character-sheet

- **Link:** https://github.com/nexus-ttrpg/character-sheet
- **License:** **dual MIT / Apache-2.0** (LICENSE-MIT and LICENSE-APACHE).
- **Stack:** Rust core with TS adapters; zod and TS types generated from `canonical.schema.json`.
- **Activity:** 0★. Created 2026-10-28, last push 2026-11-09. 432 tests.
- **Remaster:** PF2e and SF2e.
- **Reusable pieces:**
  - **`canonical.schema.json`** (30 KB): a canonical PF2e/SF2e character model that cleanly splits `build`
    (choices) from `session` (HP, conditions, slot usage, temporary modifiers). Types include AbilityBoostSource,
    FeatEntry, SpellcastingEntry, CompanionEntry and others.
  - `packages/foundry-mapping`: an 852-line mapping between Foundry Actor and the canonical model.
  - A diff/merge engine.
  - The Pathbuilder adapter is self-declared "not verified against a real export".
- **Verdict:** REUSE the schema ideas and the Foundry actor mapping. LEARN from the build/session split.

### 6. Pathmuncher — MrPrimate/pathmuncher (already known; new facts)

- MIT. 37★. Last push 2026-12-09, still active.
- Still the most battle-tested Pathbuilder-JSON → Foundry name/ID mapping.
- Together with Pioneer's `interop/pathbuilder` (MIT, with fixtures) and Runehall's `pathbuilder.ts` (MIT), there are
  now **three MIT Pathbuilder importers** to borrow from.
- **Verdict:** REUSE the mapping tables.

### 7. wayfinder — jhheider/wayfinder (Rust crates `wayfinder-core`, `-cli`, `-mcp`)

- MIT. 2★. Last push 2026-12-15.
- An Archives of Nethys Elasticsearch client with caching and rendering, for PF2e and SF2e, with a remastered/legacy
  toggle.
- **Verdict:** REUSE if we want in-app "look it up on AoN" or a reference panel. This is reference lookup, not a
  structured rules dataset.
- **Related:**
  - LukasParke/archives-of-nethys-scraper: MIT, TS, 28★, pushed 2026-06. Dumps AoN datasets.
  - galdiuz/nethys-search: MIT, Elm, 16★. AoN's own search frontend; documents the public Elasticsearch API.

### 8. pf2e-character-audit — takaqiao/pf2e-character-audit

- MIT (LICENSE verified). JavaScript Foundry module. 1★. Last push 2026-10-09.
- 60+ **build-legality checks**: feat prerequisites, boost counts, feat slots, skill-rank minimum levels, investiture
  cap of 10, rune legality, ABP conflicts, class proficiency tables for 26 classes, Free Archetype/dual-class, wealth
  by level.
- **Verdict:** LEARN FROM. Use it as a validation spec and test oracle for our own "issues" panel. The code is tied to
  Foundry.

### 9. pf2e-leveler — roileaf/pf2e-leveler

- MIT. 14★. Last push 2026-12-17.
- A Foundry module providing a creation wizard, a level-up planner and a "GM content guidance" system (allow-lists of
  sources and options). Supports SF2e and Anachronism.
- **Verdict:** LEARN FROM (wizard and planner UX, source allow-listing). It depends on Foundry's engine.

### 10. pf2e-atlas — e-kosten/pf2e-atlas

- Apache-2.0. Rust desktop app (macOS/Windows installers plus a CLI web mode).
- On first run it downloads the Foundry pf2e data and indexes it locally for search.
- **Verdict:** LEARN FROM, for desktop data-download/version-pinning and offline search, if we pick a Rust or Tauri
  stack.

### Honourable mentions (smaller pieces)

| Project | License | What | Verdict |
|---|---|---|---|
| Pf2ools/pf2ools-schema / pf2ools-data (known) | MIT | zod and JSON schemas. Schema pushed 2026-06, data 2026-02; still pre-Remaster | learn from |
| Pf2eToolsOrg/Pf2eTools (known) | MIT | Trickle maintenance (last commit 2026-10-25, by Spappz); still pre-Remaster | not useful for Remaster |
| 7H3LaughingMan/pf2e-types (npm `@7h3laughingman/pf2e-types`) | MIT | TS types for the Foundry pf2e data model, v8.0.2 (2026-04) | reuse when parsing Foundry packs |
| monax3/pf2e-types | Apache-2.0 | Older typings of the same | learn from |
| rjenks/pf2e-feat-tree | Apache-2.0 | Python; parses feat prerequisites into graphs | learn from |
| crusaderky/pathfinder2e_stats | Apache-2.0 | Python/xarray damage and check statistics (also on conda-forge) | not needed |
| doctor-duus/textbuilder2e | MIT | Python; Pathbuilder JSON → text (documents the format) | learn from |
| plasticmacaroni/pathbuilder-viewer | Apache-2.0 | JS Pathbuilder JSON viewer | learn from |
| trolleycrash/munchpather | MIT | Foundry JSON → Pathbuilder `.pbex` backups | learn from (export) |
| johncarney/pathbuilder-packager | MPL-2.0 | Pathbuilder custom-pack format tools | learn from |
| MikaelaIrish/foundry-pf2e-parser | Apache-2.0 | Kotlin; immature | not useful |
| starbornone/pf2e-point-buy-calc | none | Nice Remaster boost "ledger" UX | learn from UX only |
| pytrik/pf2e-sheet | MIT | Svelte single-file printable sheet; no rules | not useful |
| camiu01/PolySheet | MIT | Generic local-first system-agnostic sheet PWA | not useful |
| RakuJa/BYBE | MIT | Rust GM tools core (creatures, encounters) | not useful for PCs |
| m4bwav/tablewright, Kaylebor/pf2e-codex, Viroide/pf2e-mcp, fbonds/oracle-of-nethys … | various | AI/MCP rules lookups | not useful |
| `@lippelt/srd-pathfinder-2e` (npm) | MIT | Trivial dice, conditions and degrees of success | not useful |

### Checked and rejected

| Project | License | Notes |
|---|---|---|
| bukiro/PECS | **no LICENSE file** | Pre-Remaster (OGL); Angular. Had JSON custom content |
| guybirinbom-hub/Heroes-Heaven | no license | — |
| Hrovatic/Hearthbook | no license | — |
| JadeUNID/geode-2e | no license | Final Fantasy 2e first; PF2e planned |
| n1xx1/pathfinder-character-builder | no license | — |
| jwmccowan/trailsearcher | no license | — |
| cassiemeharry/pf2e-csheet | no license | Rust, 2020 |
| devonjones/PFSRD2-Data and -Parser | no license | AoN-scraped JSON, 1.4 GB |
| Forseti-Life/dungeoncrawler-content | GPL-2.0 | — |
| Dwank-P/pf2e-planner | none | Scaffold only |
| joshuaflinn/hireling | MIT | Rust; scaffold, but has a license-gated Foundry pack importer worth a glance |
| BenjaminGrandstaff/infernal-pf2e-* | MIT | Microservice experiment, no real rules |
| ASchaeffer15/pathfinder_character_creator ("Character Forge") | Apache-2.0 (verified) | AI-centric; README placeholders |
| dylbrown/pf2gen | LGPL-2.1 | Java, pre-Remaster |
| mirkoRainer/RulesLawyer | GPL-3 | — |

### Unverified items from the brief, now resolved

- **"Waymark" (Muircat/waymark):** a web search describes it as a level-1-only browser builder, but the repo now
  returns **404** (deleted or private). Not usable.
- **"KalMegati" CLI builder:** exists as KalMegati/pathfinder-2e-builder. MIT, Ruby CLI, last push 2023-04,
  pre-Remaster, 1★. Not useful.
- **a-hodges/wanderers-guide-remaster:** exists. It is a GPL-3 fork of WG (last push 2026-10-28), so nothing changes
  license-wise. There are about 30 other WG forks, all GPL-3.

## Implications for the build-path decision

1. **The "own rules engine" path now has two permissive head starts.** Rather than porting Foundry's rule-element
   engine ourselves:
   - **Option A: adopt OCF.** Apache engine, spec and format; ORC Remaster core pack; homebrew layering and editor.
     We would write a **Foundry→OCF pack converter** for the non-core books, plus our own UI.
   - **Option B: extract Pioneer's `libs/rules` + `libs/interop`.** MIT, with Foundry rule-element semantics, so a
     near 1:1 import of Foundry packs including the expansion books. It is less portable (Nx/Angular coupling has to
     be peeled off).
   - **A/B hybrid:** OCF as the character file and engine model, with Pioneer's Foundry importer and its ADRs as the
     reference for converting expansion books.
2. **Pathbuilder import is effectively solved.** There are three MIT importers (Pathmuncher, Pioneer, Runehall), and
   Pioneer's comes with fixtures.
3. **Legal-cleanest data is OCF's paraphrased ORC pack.** Everything derived from Foundry is mixed OGL/ORC plus
   Community Use. That is fine for personal use, but requires notices and must stay free if published.
4. **Before committing, someone should actually run** OCF's engine on its `orc-*` example characters and Pioneer's
   test suite. Neither was executed here (untrusted-code rule). Also watch both repos for maintenance; each is about
   two months old with one maintainer.
