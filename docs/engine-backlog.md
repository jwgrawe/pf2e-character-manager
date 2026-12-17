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

Also fixed while doing these: armour's Speed penalty is applied; noisy armour keeps its check penalty on Stealth when Strength meets it; Fighter Weapon Mastery and Weapon Legend, Skilled Human and the Thief racket have rules; ancestry Lore feats (28 entries, e.g. Elven Lore) train their Lore with level-based increases; 10 heritages that set ancestry Hit Points (Hold-Scarred Orc, Great Kholo...) give them; the Pathbuilder import no longer counts those Hit Points twice; the random generator trains skills before Lores; a skill slot lists the skills before the Lores, so a build that takes the first options no longer trains four Lores first.

### Found by the OCF oracle and the Pathbuilder harness

| # | Issue | Effect | Notes |
|---|---|---|---|
| E8 | ~~Powerful Fist does not raise the fist to d6~~ **Done** | Monk fist damage 1d4 | Item alterations can change a die size (`damage-dice-faces`, `upgrade` 6) on weapons and on granted Strikes; Powerful Fist has the alteration (Player Core 2 and the Core Rulebook). Oracle: orc-ren agrees. |
| E9 | ~~Untrained Improvisation has no rule~~ **Done** | Untrained skills too low from 3rd level | 16 proficiency-typed modifiers, each predicated on `skill:<x>:rank:0`: the level − 2, − 1 from 5th, the level from 7th (Player Core); half the level, the level from 7th (Core Rulebook). Statistics now see rank roll options, untrained skills included. Not covered: an untrained Lore (no selector for a Lore the character lacks). The Pathbuilder harness adds the same bonus to Pathbuilder's side, which its export leaves out. Oracle: orc-corvin agrees. |
| E10 | ~~Ancestral Longevity has no rule~~ **Done** | Its trained skill is missing | A skill choice limited to untrained skills, and a `Proficiency` that trains it. Follow-ups: it is a build pick, not re-chosen at daily preparations; its prerequisite (age) is prose, so the builder lists the feat as unknown and the app, which offers only met feats, can't pick it yet (an import or a golden can). Oracle: orc-fenn agrees. |
| E11 | ~~The Scout background has no terrain Lore choice~~ **Done** | Missing Lore | A choice of ten terrain Lores (Aquatic … Underground) and a `Proficiency` that trains it, in Player Core and the Core Rulebook. Oracle: orc-bramble agrees. |
| E12 | ~~Champion Cause has no `ChoiceSet`, and the deity slot offers no candidates~~ **Done** | Cause and deity can't be picked | Cause offers the seven causes (class features tagged `champion-cause`, not class archetypes) and grants the pick, so Justice brings Retributive Strike. The deity slot opens for a champion as for a cleric. Remaining: the default books (Player Core, Player Core 2, GM Core) hold no deities (the core twenty are filed under Divine Mysteries), so the slot has candidates only with that book on. OCF's custom deities (orc-aldric, orc-oriel) stay build gaps. |
| E13 | ~~Cleric Domain Initiate isn't answered from Pathbuilder's "Domain: X" specials~~ **Done** | Focus points 0 | The import puts the deity in its slot when the character has one, then the specials answer the open choices of class features and feats where one option has their name: "Domain: Sun", "Healing Font", "Holy", "Justice Cause". Each pattern answers only its own choice ("Healing Font" never the Healing domain). Two generated clerics now agree; the two edge clerics name a domain their deity lacks (Death for Sarenrae), which is Pathbuilder's. Answering a witch's hex now gives her focus entry, so focus, slots and DC are compared for 6 more witches; their differences are E22. |
| E14 | ~~Psychic class DC is 1–3 off at higher levels~~ **Triaged: Pathbuilder's** | Class DC | The generated psychics pair an Intelligence key attribute with a Charisma subconscious mind (Emotional Acceptance, Wandering Reverie). The subconscious mind sets the key attribute, and the engine follows it; the difference is the Intelligence modifier less the Charisma one. |
| E15 | ~~Speeds with a base of 0 go negative under armour's Speed penalty~~ **Done** | Negative Speeds shown | A Speed the character lacks stays 0, and a penalty can't take one below 5 feet. |
| E16 | ~~Sneak Attack has no damage dice~~ **Done** | Rogue damage | 1d6 precision against an off-guard target with an agile or finesse weapon (the fist too) or a ranged one, 2d6 at 5th, 3d6 at 11th, 4d6 at 17th; Sneak Attacker gives a non-rogue 1d4, 1d6 from 6th. The dice are conditional, listed with the Strike until the target is off-guard. |
| E17 | ~~Wizard weapon expertise (`wizard-weapon-expertise`) missing~~ **Done** | Attack rank at 11+ | The Core Rulebook wizard is trained in club, crossbow, dagger, heavy crossbow and staff, and expert in them at 11th. Player Core's wizard already had it through the general Weapon Expertise (simple weapons and unarmed). |
| E18 | ~~A build's `ItemAlteration`s don't reach gear~~ **Done** | Feats that alter items do nothing | The build's rules reach equipped weapons and granted Strikes (alterations, damage dice, notes). The gunslinger golden gained Slinger's Precision (1d4 precision on firearms and crossbows), as its text says. Follow-up: a `damage-dice-faces` alteration that names no die size keeps the die without a validation issue. |
| E19 | Class features shared across books live in other packs | Missing features when those packs aren't loaded | Foundry keeps one copy: Weapon Specialization is in Guns & Gears, Perception and Will Expertise in Rage of Elements. A Player Core-only selection loses them; the goldens load both. Fix in the catalog (depend on the hosting pack, or copy the entries). |
| E20 | Unbreakable-er Goblin and the awakened animal's chosen Hit Points | HP | Still in the import backlog (ancestry HP set by a feat or a choice). |
| E21 | Remaining `item:trait` rules outside the rewritten contexts | Predicates that never fire | The rewrite covered Strikes and rolls against a source; other contexts (e.g. a spell's own traits) still need checking. |
| E22 | Witch lessons and Cantrip Expansion have no rules; non-Player Core patrons aren't loaded | Witch focus points 1 instead of 2–3, 5 cantrips instead of 7 | Basic, Greater and Major Lesson carry no lesson choice, so the lesson spells (Blood Ward, Return the Favor) are missing; Cantrip Expansion adds no cantrips. A patron the content lacks (Ripple in the Deep) is reported unmatched, and the import's focus placement picks a loaded patron of the same tradition to hold the hex. |
| E23 | Other classes' dedications give no spell slots | Dedication spells can't be prepared | Done for the Witch Dedication and the witch spellcasting feats (S5); the oracle, psychic, animist, magus and summoner dedications still have none. |

Pathbuilder fixtures also show Pathbuilder's own mistakes (e.g. Stoutheart Centaur at 8 ancestry HP instead of 10); those are not ours.

## Reference checks

See [ADR 0010](decisions/0010-reference-oracles.md).

- **OCF oracle** (`bun test tools/oracle`, report with `bun run --cwd tools/oracle ocf`): 23 characters (OCF's 17 examples and 6 goldens), 723 values, 716 agree (99.0%; 706, 97.6%, before E8–E11). Every difference is triaged in `tools/oracle/triage.ts`: none ours, 4 OCF's (Precise Strike without panache; a skill increase after Skilled Human), 1 rules-reading difference (OCF floors a negative Intelligence's extra skills at 0) and 2 build gaps (custom deities). The goldens agree except where OCF is wrong.
- **Pathbuilder accuracy** (`bun tools/accuracy/pathbuilder-run.ts <pathmuncher>/tests/fixtures/pathbuilder packages/interop/pathbuilder/src/fixtures`): 263 exports.

| Run | Values | Agree | Exact characters | Failed statistics | Strike attack | Strike damage |
|---|---:|---:|---:|---:|---:|---:|
| Before (start of the E1–E7 work) | 14,800 | 85.1% | 10 | 14 | 8/11 | 4/11 |
| After E1–E7 and the oracle fixes | 14,825 | 88.0% | 14 | 0 | 9/12 | 9/12 |
| After E8–E18 | 14,951 | 88.0% | 15 | 0 | 9/12 | 9/12 |

After E8–E18, characters with a wrong total: AC 13, HP 23, Perception 7, Fortitude 18, Reflex 21, Will 22, class DC 31, focus points 28 (Speed 0). Agreement is 88.05% (from 87.96%), over 126 more values: witches whose hex the import now answers have a focus entry and spell slots to compare. Focus mismatches went from 24 to 28: two clerics now agree, six witches are newly compared and differ (E22), and two champions moved from 0 to 1 Focus Point. The class DC count is unchanged; five of the 31 are the psychics of E14. Skill totals differ 850 times (854 before) and skill ranks 488 (490): mostly skill increases Pathbuilder doesn't attribute to a level. Spell slots differ 194 times (192).

Before that (after E1–E7), class DC and focus rose from 26 and 20 because statistics that used to fail now derive. Two HP mismatches are new for the same reason or are Pathbuilder's (a psychic whose Constitution boost placement differs; Stoutheart Centaur).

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
