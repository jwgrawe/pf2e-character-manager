# Engine and content backlog

Known issues in the vendored engine and content, found by the Pioneer hands-on spike ([notes](research/02-build-path/pioneer_handson.md)). Fix these before or during Phase 1.

## Bugs

| # | Issue | Effect | Notes |
|---|---|---|---|
| E1 | ~~Weapon Specialization never applies to Remaster classes~~ **Done** | Damage too low, e.g. Champion 12 +4 instead of +6 | Strikes now carry Foundry's per-weapon domains (`weapon-damage`, `unarmed-damage`, `<slug>-`, `<group>-weapon-group-`, `<base>-base-type-`, melee/ranged and `<attr>-attack`), and a Strike's attack and damage read `item:proficiency:rank`, so Weapon Specialization and Greater Weapon Specialization apply. Greater Weapon Specialization had no rules and now doubles it. |
| E2 | ~~No default fist Strike~~ **Done** | Missing unarmed attack | Every build with a root pick has the fist (brawling group). |
| E3 | ~~Proficiency granted by items or effects is ignored~~ **Done** | HB-3 Mode A ("trained in Deception") | Fixed: `withRanksInPlay` merges ranks from equipped items' and effects' `Proficiency` rules (higher wins, predicates respected) into the sheet and `deriveStatistics`. Follow-up: `available-actions` still reads build-only ranks. |
| E4 | ~~`item:trait:<x>` predicates never fire~~ **Done** | Official entries (e.g. Resolute Mind Wrap) silently did nothing | Strike damage and Strike rule elements read the weapon's options under `item:`. On rolls against a source the importer writes `item:trait:<x>` as `option:<x>`; the packs got the same rewrite surgically (712 rules in 130 files). |
| E5 | ~~Psychic has no class inputs~~ **Done** | Class DC, HP and spellcasting fail | Was the Pathbuilder import leaving the Subconscious Mind open: a class's own choices are now answered from the export's specials. |
| E6 | ~~Cloistered cleric doctrine progression missing~~ **Done** | Spell DC off by up to 6 | Same cause and fix as E5 (the Doctrine choice). A class choice prefers the option from the class's own book, so a druid's Storm Order no longer takes the legacy copy. |
| E7 | ~~Gunslinger firearm proficiency missing~~ **Done** | −3 to hit | A build's `MartialProficiency` (on a feature or feat) never reached weapons; it now does. Regression test checks expert firearms. |

Also fixed while doing these: armour's Speed penalty is applied; noisy armour keeps its check penalty on Stealth when Strength meets it; Fighter Weapon Mastery and Weapon Legend, Skilled Human and the Thief racket have rules; ancestry Lore feats (28 entries, e.g. Elven Lore) train their Lore with level-based increases; 10 heritages that set ancestry Hit Points (Hold-Scarred Orc, Great Kholo...) give them; the Pathbuilder import no longer counts those Hit Points twice; the random generator trains skills before Lores.

### Found by the OCF oracle and the Pathbuilder harness (open)

| # | Issue | Effect | Notes |
|---|---|---|---|
| E8 | Powerful Fist does not raise the fist to d6 | Monk fist damage 1d4 | Foundry uses an `ItemAlteration` on `damage-dice-faces`; our item alterations can't change die size. Oracle: orc-ren. |
| E9 | Untrained Improvisation has no rule | Untrained skills too low from 3rd level | Foundry's proficiency-typed modifier with a clamp formula is in the import backlog. Oracle: orc-corvin (7 skills). |
| E10 | Ancestral Longevity has no rule | Its daily trained skill is missing | Foundry's `RollOption` suboptions plus `ActiveEffectLike`. Oracle: orc-fenn. |
| E11 | The Scout background has no terrain Lore choice | Missing Lore | Foundry carries none either. Oracle: orc-bramble. |
| E12 | Champion Cause has no `ChoiceSet`, and the deity slot offers no candidates | Cause and deity can't be picked | Seen building the L10 champion golden and translating OCF champions. OCF's custom deities (orc-aldric, orc-oriel) are build-side differences. |
| E13 | Cleric Domain Initiate isn't answered from Pathbuilder's "Domain: X" specials | Focus points 0 (most of the 24 focus mismatches) | Pathbuilder import. |
| E14 | Psychic class DC is 1–3 off at higher levels | Class DC | Pathbuilder harness; not yet triaged. |
| E15 | Speeds with a base of 0 (fly, swim, climb, burrow) go negative under armour's Speed penalty | Negative Speeds shown | Clamp at 0, or only penalise speeds the character has. |
| E16 | Sneak Attack has no damage dice | Rogue damage | Pathbuilder harness. |
| E17 | Wizard weapon expertise (`wizard-weapon-expertise`) missing | Attack rank at 11+ | Pathbuilder harness. |
| E18 | A build's `ItemAlteration`s don't reach gear | Feats that alter items do nothing | |
| E19 | Class features shared across books live in other packs | Missing features when those packs aren't loaded | Foundry keeps one copy: Weapon Specialization is in Guns & Gears, Perception and Will Expertise in Rage of Elements. A Player Core-only selection loses them; the goldens load both. Fix in the catalog (depend on the hosting pack, or copy the entries). |
| E20 | Unbreakable-er Goblin and the awakened animal's chosen Hit Points | HP | Still in the import backlog (ancestry HP set by a feat or a choice). |
| E21 | Remaining `item:trait` rules outside the rewritten contexts | Predicates that never fire | The rewrite covered Strikes and rolls against a source; other contexts (e.g. a spell's own traits) still need checking. |

Pathbuilder fixtures also show Pathbuilder's own mistakes (e.g. Stoutheart Centaur at 8 ancestry HP instead of 10); those are not ours.

## Reference checks

See [ADR 0010](decisions/0010-reference-oracles.md).

- **OCF oracle** (`bun test tools/oracle`, report with `bun run --cwd tools/oracle ocf`): 23 characters (OCF's 17 examples and 6 goldens), 723 values, 706 agree (97.6%). Every difference is triaged in `tools/oracle/triage.ts`: 10 ours (E8–E11 above), 4 OCF's (Precise Strike without panache; a skill increase after Skilled Human), 1 rules-reading difference (OCF floors a negative Intelligence's extra skills at 0) and 2 build gaps (custom deities). The goldens agree except where OCF is wrong.
- **Pathbuilder accuracy** (`bun tools/accuracy/pathbuilder-run.ts <pathmuncher>/tests/fixtures/pathbuilder packages/interop/pathbuilder/src/fixtures`): 263 exports.

| Run | Values | Agree | Exact characters | Failed statistics | Strike attack | Strike damage |
|---|---:|---:|---:|---:|---:|---:|
| Before (start of the E1–E7 work) | 14,800 | 85.1% | 10 | 14 | 8/11 | 4/11 |
| After E1–E7 and the oracle fixes | 14,825 | 88.0% | 14 | 0 | 9/12 | 9/12 |

After the fixes, characters with a wrong total: AC 13, HP 23, Perception 7, Fortitude 18, Reflex 21, Will 22, class DC 31, focus points 24 (Speed 0). Class DC and focus rose from 26 and 20 because statistics that used to fail now derive (E5, E13, E14). Two HP mismatches are new for the same reason or are Pathbuilder's (a psychic whose Constitution boost placement differs; Stoutheart Centaur). The largest families are skill totals and ranks (854 and 490), mostly skill increases Pathbuilder doesn't attribute to a level, and spell slots (192).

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
| P3 | A campaign profile's impact check works out every character in full under the proposed profile: about 150 ms per character in the browser worker (8 characters 1.2–1.3 s, 20 characters 2.8–3.3 s; ADR 0012) | Fine for an occasional, confirmed action. If profiles grow large: show progress per character, skip characters a change can't affect, or reuse the cached derivation for the "before" side |

## Spellcasting, abilities and companions (ADR 0013)

| # | Issue | Notes |
|---|---|---|
| S1 | Companions, familiars and eidolons have no computed stat block in the desktop app | Pioneer has companions in a repository of their own, not in the character document; the app keeps them as named custom entries with notes. A linked mini-sheet needs companions in the document (or a companion file beside the character) and a derive pass for them. |
| S2 | No content flag says which prepared casters keep a spellbook | The app offers a spellbook for arcane prepared entries (or one already kept); a `Spellbook` flag on `SpellcastingEntry` would make it content driven. |
| S3 | The action list's frequencies are read in the app from entry data | `abilityActions` in `available-actions.ts` is not exported; export it, or put the frequency on `AvailableAction`. |
| S4 | A spontaneous caster's staff cast (1 charge and a slot) has no UI | `castStaff` with `slot` is in the engine; the staff block's Cast spends charges only. |
| S5 | Witch familiar spells and a Witch Dedication's cantrips | A level-5 Wizard with Witch Dedication shows the witch entry with no spells and no open slots; check how the dedication's cantrips reach the familiar's repository (`familiar-spells.ts`). |

## Optional rules (ADR 0012)

All six GM Core optional rules (Free Archetype, ABP, PWoL, Gradual Ability Boosts, Dual Class, Ancestry Paragon) work through Pioneer's variant rules, and `apps/desktop/src/engine/optional-rules.test.ts` asserts each one's numbers or slots on its own. None is disabled in the app. Still untested:

- Dual Class with two spellcasting classes (two spellcasting entries, two key attributes).
- Rules in combination, in particular ABP with PWoL, and Free Archetype with Dual Class.

## Content gaps against Foundry 8.7.2

- **Remaster:** Feybound (7%), Lost Omens PFS Guide (0%), Lost Omens Legends (0%), Vaultlines (0%), Cheliax (89%).
- **Legacy:** Gods & Magic, World Guide, Firebrands, Highhelm, Kingmaker, and APs #145–199.
- **Pathbuilder importer:** attribute-boost placement, unmapped skill increases, spell gaps. Low priority.
