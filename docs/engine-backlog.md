# Engine and content backlog

Known issues in the vendored engine and content, found by the Pioneer hands-on spike ([notes](research/02-build-path/pioneer_handson.md)). Fix these before or during Phase 1.

## Bugs

| # | Issue | Effect | Notes |
|---|---|---|---|
| E1 | Weapon Specialization never applies to Remaster classes | Damage too low, e.g. Champion 12 +4 instead of +6 | Class features use `weapon-damage`/`unarmed-damage` selectors; the engine expects `strike-damage`. 20 occurrences in the packs. |
| E2 | No default fist Strike | Missing unarmed attack | |
| E3 | ~~Proficiency granted by items or effects is ignored~~ **Done** | HB-3 Mode A ("trained in Deception") | Fixed: `withRanksInPlay` merges ranks from equipped items' and effects' `Proficiency` rules (higher wins, predicates respected) into the sheet and `deriveStatistics`. Follow-up: `available-actions` still reads build-only ranks. |
| E4 | `item:trait:<x>` predicates never fire | 46 official entries (e.g. Resolute Mind Wrap) silently do nothing | Translate to `option:<x>` in the importer, or support it in the engine. |
| E5 | Psychic has no class inputs | Class DC, HP and spellcasting fail | |
| E6 | Cloistered cleric doctrine progression missing | Spell DC off by up to 6 | |
| E7 | Gunslinger firearm proficiency missing | −3 to hit | |

## Features needed for homebrew test cases

All three are done; see [homebrew-format.md](homebrew-format.md) and [ADR 0008](decisions/0008-homebrew-source-format.md).

| # | Feature | For | Status |
|---|---|---|---|
| F1 | A spell-access rule element: a feat or item adds a spell to a caster's list or spellbook | HB-2 | **Done** for the build: `ListSpells` (by entry slug or tradition) on feats, features, ancestries, heritages, backgrounds, classes, archetypes and deities. Follow-up: items and effects cannot add spells, because spellcasting is read from the build only. The compiler reports `ListSpells` on them. Not mapped from Foundry, which has no counterpart. |
| F2 | Pack-declared option namespaces without boilerplate (e.g. `option:<mode>`) | HB-3 | **Done:** while a toggle with suboptions is on, its other suboptions read false, with no declaration needed. `rollOptionIssues` reports suboption typos and known options nothing sets. It is run on the official packs in tests and on homebrew by the compiler. |
| F3 | A friendlier homebrew source format compiled to packs (UUIDs, rich text and predicates generated) | All homebrew | **Done:** `packages/interop/homebrew` (compiler and CLI). Examples are in `content/homebrew-examples/`, and HB-1 to HB-5 are automated tests. |

## Performance

| # | Issue | Target |
|---|---|---|
| P1 | Validated load of all packs: 15 s / 1.1 GB | Build-time bundles plus lazy per-book loading; under 2 s to first sheet |
| P2 | Full sheet pass about 160 ms at level 10 | Fine with memoisation or a worker; optimise later |

## Content gaps against Foundry 8.7.2

- **Remaster:** Feybound (7%), Lost Omens PFS Guide (0%), Lost Omens Legends (0%), Vaultlines (0%), Cheliax (89%).
- **Legacy:** Gods & Magic, World Guide, Firebrands, Highhelm, Kingmaker, and APs #145–199.
- **Pathbuilder importer:** attribute-boost placement, unmapped skill increases, spell gaps. Low priority.
