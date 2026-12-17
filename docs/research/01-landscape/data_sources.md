# Machine-readable data sources for Pathfinder 2e (Remastered) content

Method note: The Foundry pf2e, Pf2eTools, Pf2ools and Pathmuncher repositories were shallow-cloned into /tmp/data/* on 2026-12-17. No code from them was run. Counts and schema examples below come from reading the JSON files with my own scripts. The Foundry pf2e checkout is commit `b81a14a`, dated 2026-12-16, on default branch `v14-dev`, system version 8.7.2. The Archives of Nethys Elasticsearch endpoint was checked with two small read-only queries. "Local inspection" means I read the files myself; the citation then points to the repo path.

## 1. Foundry VTT pf2e system packs (github.com/foundryvtt/pf2e, `packs/`)

### Takeaway
The Foundry pf2e system is the most complete and most current machine-readable PF2e dataset, and the only large one that encodes mechanics. It has about 16k character-relevant JSON items covering Player Core 1/2, GM Core, Treasure Vault (Remastered), Rage of Elements, War of Immortals, Howl of the Wild, Battlecry!, Impossible Magic, Lost Omens and adventure-path player content. Each item carries a `publication {title, license, remaster}` block and a `rules` array of Rule Elements. The data is updated every 1–3 weeks. Caveats: the content comes in under a Paizo partnership agreement (see the licensing gap below), and only part of the mechanics is encoded.

### Cited Findings
**Repo, layout and cadence**
- The repo now holds two systems: `packs/pf2e/` (100 compendium directories) and `packs/sf2e/` (Starfinder 2e). The `packs/` source is about 403 MB of one-JSON-file-per-document. `system.pf2e.json` declares version 8.7.2, Foundry compatibility minimum/verified 14.371, and 100 packs — [foundryvtt/pf2e repo](https://github.com/foundryvtt/pf2e) (local inspection of `system.pf2e.json`).
- Recent releases are pf2e-8.7.2 (28 Nov), pf2e-8.7.1 (17 Nov), and an sf2e release on 05 Nov. Each pf2e release has 5 assets — [GitHub releases](https://github.com/foundryvtt/pf2e/releases). The HEAD commit is dated 2026-12-16 (local `git log`).
- The CHANGELOG has a "Data Updates" section in every release, e.g. 8.7.2 "Correct automation in Snare Genius (Gremlin) feat" and "Correct Asterid Nymph heritage's light flag" — [CHANGELOG.md](https://github.com/foundryvtt/pf2e/blob/v14-dev/CHANGELOG.md).

**Character-relevant compendiums and entry counts** (`packs/pf2e/<pack>`, excluding `_folders.json`; local inspection):
| Pack | Entries | Notes |
|---|---|---|
| `feats` | 6,486 | subfolders: ancestry 1,671; archetype 2,413; class 2,008; skill 232; general 41; mythic 49; miscellaneous 72 |
| `equipment` | 6,005 | equipment 2,454; consumable 1,753; weapon 1,031; armor 222; ammo 218; treasure 153; shield 126; backpack 46; kit 2 |
| `spells` | 2,036 | spells 1,305; focus 552; rituals 174; impossible-spells 5 |
| `class-features` | 882 | |
| `backgrounds` | 547 | |
| `deities` | 483 | |
| `heritages` | 357 | |
| `actions` | 592 | |
| `familiar-abilities` | 118 | |
| `ancestry-features` | 56 | |
| `ancestries` | 54 | 54 ancestries, including PC1/PC2, Howl of the Wild (e.g. awakened-animal, centaur, minotaur, merfolk), Tian Xia (e.g. kitsune, samsaran, wayang), Impossible Lands (e.g. android, automaton), Battlecry! and Draconic Codex entries |
| `conditions` | 43 | all ORC/Player Core |
| `classes` | 29 | alchemist, animist, barbarian, bard, champion, cleric, commander, druid, exemplar, fighter, guardian, gunslinger, inventor, investigator, kineticist, magus, monk, necromancer, oracle, psychic, ranger, rogue, runesmith, sorcerer, summoner, swashbuckler, thaumaturge, witch, wizard |
| `feat-effects` / `spell-effects` / `equipment-effects` | 878 / 556 / 773 | toggleable effect items |
| `journals` | 7 | includes `archetypes.json` (271 archetype pages), `classes`, `ancestries`, `domains`, and `remaster-changes.json` |
- There are also about 70 bestiary packs (Monster Core 1/2, NPC Core, AP bestiaries, PFS seasons 1–7), plus `vehicles`, `hazards`, `pathfinder-society-boons`, `paizo-pregens` and `iconics` — [packs/pf2e](https://github.com/foundryvtt/pf2e/tree/v14-dev/packs/pf2e) (local listing).
- Archetypes are not standalone items. Each archetype is a journal page (271 pages) plus its feats under `feats/archetype/`. Dedication feats act as the prerequisite hubs; e.g. 28 feats list "Werecreature Dedication" as a prerequisite (local inspection).

**Books and APs included.** Source titles from `system.publication.title` in `feats` alone cover about 100 distinct sources (local inspection). Top feat counts: Player Core 2 (969), Player Core (848), **Impossible Magic** (365), War of Immortals (315), LO Tian Xia Character Guide (295), Howl of the Wild (270), Guns & Gears (252), LO Ancestry Guide (244), Battlecry! (238), Dark Archive (Remastered) (230), Rage of Elements (170). Others include LO Character Guide, LO Hellfire Dispatches, LO Impossible Lands, Feybound, LO Cheliax (Infernal Inheritance), Book of the Dead, LO Divine Mysteries, APG, LO Shining Kingdoms, LO Knights of Lastwall, LO Rival Academies, LO Draconic Codex, LO High Seas, Secrets of Magic, and AP volumes #148–#225 plus AP player's guides. Equipment sources lead with Treasure Vault (Remastered) (1,097), GM Core (757), Impossible Magic (311), Guns & Gears (309) and LO Grand Bazaar (293). Spells lead with Player Core (489), Impossible Magic (331) and Player Core 2 (170).

**Distinguishing remaster vs legacy**
- Every item has `system.publication = { "title": ..., "license": "ORC"|"OGL", "remaster": true|false }`. Across feats, spells, equipment, class-features, heritages, ancestries and backgrounds (16,367 items), the license/remaster split is: ORC+remaster 11,925; OGL+non-remaster 3,944; OGL+remaster 492 (almost all Rage of Elements, plus a few Treasure Vault (Remastered) and Dark Archive (Remastered)); ORC+non-remaster 6 (local inspection).
- Per-pack remaster=true share: feats 4,985/6,486; spells 1,628/2,036; equipment 4,430/6,005; heritages 251/357; backgrounds 269/547; ancestries 38/54; classes 29/29; conditions 43/43; deities 450/483 (local inspection).
- Legacy items that the remaster superseded were **removed or renamed** in the base system, not kept side by side. For example `spells/spells/rank-1/force-barrage.json` exists but there is no magic-missile file (local inspection). The `journals/remaster-changes.json` journal has pages listing removed and renamed items by category (Class Features, Feats, Spells, Equipment, Rules and Languages, Bestiaries). It says: "The largest change to class features are the removal of all legacy witch patron themes and wizard arcane schools. These choices are still available in the PF2e Legacy Data module" — [packs/pf2e/journals/remaster-changes.json](https://github.com/foundryvtt/pf2e/tree/v14-dev/packs/pf2e/journals) (local inspection).
- Legacy material that was never reprinted stays in the base packs with `remaster: false`; e.g. 231 Core Rulebook items and 144 APG items (local inspection).
- Removed pre-remaster content survives in the separate **PF2e Legacy Content** module by dogstarrb. It is a snapshot of feats, spells, classes, class features, deities, backgrounds, ancestries, heritages, pregens and effects from before the remaster, with "automation … the same as it was prior to system version 5.9". The Foundry devs "treat the remaster rules as errata to the old rules" — [Foundry package page](https://foundryvtt.com/packages/pf2e-legacy-content); [foundryvtt-hub](https://www.foundryvtt-hub.com/package/pf2e-legacy-content).

**Per-item JSON schema examples** (local inspection, abridged)
- *Feat with rules* — `feats/general/level-1/toughness.json`:
  ```json
  {"_id":"AmP0qu7c5dlBSath","name":"Toughness","type":"feat",
   "system":{"actionType":{"value":"passive"},"actions":{"value":null},"category":"general",
     "description":{"value":"<p>…Increase your maximum Hit Points by your level. You reduce the DC of recovery checks by 1.</p>"},
     "level":{"value":1},"prerequisites":{"value":[]},
     "publication":{"license":"ORC","remaster":true,"title":"Pathfinder Player Core"},
     "rules":[{"key":"FlatModifier","selector":"hp","value":"@actor.level"},
              {"key":"ActiveEffectLike","mode":"subtract","path":"system.attributes.dying.recoveryDC","value":1}],
     "traits":{"rarity":"common","value":["general"]}}}
  ```
- *Feat with ChoiceSet* — `feats/general/level-1/canny-acumen.json` uses `{"key":"ChoiceSet","flag":"cannyAcumen","choices":[{"label":"PF2E.SavesFortitude","value":"system.saves.fortitude.rank"},…]}` followed by `{"key":"ActiveEffectLike","mode":"upgrade","path":"{item|flags.system.rulesSelections.cannyAcumen}","value":"ternary(gte(@actor.level,17),3,2)"}`. Rules therefore use an expression language (`@actor.level`, `ternary`, `gte`), path templating, and i18n label keys (`PF2E.*`, resolved via `static/lang/en.json`, which is about 572 KB).
- *Prerequisites* are free text: `"prerequisites":{"value":[{"value":"trained in Athletics"}]}`. 4,024 of 6,486 feats have prerequisites, and none are structured predicates (local inspection).
- *Ancestry* — `ancestries/dwarf.json`: `hp:10`, `size:"med"`, `speed:20`, `reach:5`, `hands:2`, `vision:"darkvision"`, `boosts:{"0":{"value":["con"]},"1":{"value":["wis"]},"2":{"value":[all six]}}`, `flaws:{"0":{"value":["cha"]}}`, `languages:{value:["common","dwarven"]}`, `additionalLanguages:{count:0,value:[…]}`, `items:{<id>:{name:"Clan Dagger",level:0,uuid:"Compendium.pf2e.ancestryfeatures.Item.Clan Dagger"}}`, `traits:{rarity, value:["dwarf","humanoid"]}`.
- *Class* — `classes/fighter.json`: `hp:10`, `keyAbility:{value:["dex","str"]}`, `perception:2`, `savingThrows:{fortitude:2,reflex:2,will:1}`, `attacks:{simple:2,martial:2,advanced:1,unarmed:2,other:{name,rank}}`, `defenses:{unarmored:1,light:1,medium:1,heavy:1}`, `trainedSkills:{additional:3,value:[]}`, `ancestryFeatLevels/classFeatLevels/generalFeatLevels/skillFeatLevels/skillIncreaseLevels:{value:[levels]}`, `spellcasting:0`. `items:{<id>:{name,level,uuid:"Compendium.pf2e.classfeatures.Item.<Name>"}}` gives the level-by-level class-feature grants (e.g. Reactive Strike L1, Bravery L3, Fighter Weapon Mastery L5, … Versatile Legend L19). `rules` holds a ChoiceSet for Acrobatics/Athletics plus an ActiveEffectLike that upgrades `system.skills.{choice}.rank`.
- *Spell* — `spells/spells/rank-3/fireball.json`: `level:{value:3}`, `traits:{rarity, traditions:["arcane","primal"], value:["concentrate","fire","manipulate"]}`, `time:{value:"2"}`, `range:{value:"500 feet"}`, `area:{type:"burst",value:20}`, `defense:{save:{statistic:"reflex",basic:true}}`, `damage:{"0":{formula:"6d6",type:"fire",kinds:["damage"]}}`, `heightening:{type:"interval",interval:1,damage:{"0":"2d6"}}`, `duration:{value:"",sustained:false}`, `rules:[]`.
- *Weapon* — `equipment/longsword.json` (type `weapon`): `baseItem:"longsword"`, `category:"martial"`, `group:"sword"`, `damage:{dice:1,die:"d8",damageType:"slashing"}`, `bulk:{value:1}`, `price:{value:{gp:1}}`, `level:{value:0}`, `traits:{value:["versatile-p"]}`, `usage:{value:"held-in-one-hand"}`, `runes:{potency:0,striking:0,property:[]}`, `material:{type,grade}`, `range:null`, `reload:{value:null}`.
- Descriptions are Foundry-flavoured HTML full of enrichers that a non-Foundry app must parse or strip. Across 16,367 character items: `@UUID[…]` appears in 9,838 descriptions, `@Check` in 2,117, `@Damage` in 1,618, `@Template` in 883, inline `[[/r …]]` in 371 and `@Embed` in 82 (local inspection).

**Licensing of the packs**
- README: "All HTML, CSS and Javascript in this project is licensed under the Apache License v2." Also: "Any Pathfinder Second Edition information used with permission granted by the license agreement between Paizo. Inc and Foundry Gaming LLC" and "Game system information and mechanics are licensed under the Open Game License". It continues: "If you would like to undertake a similar project, much of what this system includes is covered under Paizo's Community Use Policy" — [README](https://github.com/foundryvtt/pf2e/blob/v14-dev/README.md) (local inspection).
- Under ORC, Reserved Material is excluded: "Paizo's trademarks and copyrighted non-rules content, like characters, locations, organizations, deities, events, as well as art and maps". Using Lost Omens setting flavour needs an additional license — [Paizo licenses page, via search snippet](https://paizo.com/licenses/). (Direct fetch returned 403, so this comes from the search-result summary.)
- Paizo's Community Use Policy allows free, non-commercial fan projects. The project must be "accessible by everyone for free", with no paywall of any sort. Donations and ads are OK. A required notice says the project "uses trademarks and/or copyrights owned by Paizo Inc., used under Paizo's Community Use Policy" and "is not published, endorsed, or specifically approved by Paizo". Commercial publishers must use the Compatibility License instead — [Paizo CUP](https://static2.paizo.com/communityuse); [CUP FAQ](https://paizo.com/paizo/faq/v5748nruor1fw).

### Inferences
- For a personal or free, non-commercial character builder, ingesting the Foundry packs directly from GitHub (sparse `git clone` of `packs/pf2e`, or the release zip) is the most practical way to seed content. Use `publication.remaster` and `publication.license` as filters (e.g. "remaster-only" mode = `remaster:true`), and use `publication.title` as the source-book filter.
- The Foundry data includes Lost Omens and AP content (deities, setting-specific archetypes, etc.) that falls under Paizo's partnership agreement and the CUP, not ORC. A redistributed or commercial app could not simply bundle all of it. A personal or free CUP-compliant app very likely can, with the CUP notice. Final judgment is the user's; I am not a lawyer.
- The `remaster` flag is not "is this from a remaster book". Rage of Elements (OGL) and some reprints carry `remaster:true`, which appears to mean "compatible with the remaster ruleset / not superseded". Many legacy-only books (e.g. LO Ancestry Guide, Book of the Dead) still carry `remaster:false` even though their non-superseded content is still legal in remaster play.
- Superseded legacy versions are gone from the base packs. A builder that wants legacy options as well must pull the PF2e Legacy Content module (frozen at about system 5.9 schemas) or use AoN's `legacy_id`/`remaster_id` links.

### Gaps
- I did not fetch release asset filenames (GitHub showed only "5 assets"), or exact dates/years for releases older than November.
- I did not verify which specific Paizo products are absent from the packs (e.g. Pathfinder Lore-only books, some PFS scenario boons, very recent AP volumes). The source list is long, but I did not compare it against a full Paizo product catalogue.
- The 271-page archetype journal is HTML. I did not check whether archetype metadata (e.g. dedication level, "additional feats") is structured anywhere outside the HTML.

## 2. How completely mechanics are encoded as Rule Elements

### Takeaway
About 40% of feats carry Rule Elements; passive ancestry feats reach about 71% and heritages about 88%. Spells are almost never automated through `rules` (0.6%). Spells instead store structured fields (damage, heightening, area, save) plus separate "spell-effect" items. Prerequisites are text only. The rules model is powerful (about 40 RE types, predicates, a formula language), but it is tightly coupled to Foundry actor data paths, so a standalone app would need to re-implement a significant subset of the RE engine.

### Cited Findings
- **Feats:** 2,569 of 6,486 (39.6%) have a non-empty `rules` array. Most-used RE keys in feats: ItemAlteration 999, ActiveEffectLike 801, GrantItem 657, FlatModifier 620, RollOption 582, ChoiceSet 304, Note 292, AdjustDegreeOfSuccess 140, DamageDice 137, Resistance 135, BaseSpeed 135, Strike 114, AdjustModifier 94, MartialProficiency 94, CriticalSpecialization 60, DamageAlteration 55, AdjustStrike 52, Sense 41, ActorTraits 41, Aura 25, EphemeralEffect 22, CraftingAbility 19, CreatureSize 14, plus a long tail (Weakness, Immunity, TokenLight, RollTwice, DexterityModifierCap, SubstituteRoll, FastHealing, MultipleAttackPenalty, SpecialResource, SpecialStatistic, TempHP) — local inspection of [packs/pf2e/feats](https://github.com/foundryvtt/pf2e/tree/v14-dev/packs/pf2e/feats).
- **Feats by category and action type** (with rules / total): class passive 1,099/2,503 (44%); class action 292/1,350 (22%); class reaction 56/357 (16%); ancestry passive 903/1,269 (71%); ancestry action 39/269 (14%); skill passive 83/282 (29%); general passive 22/37 (59%). Activated abilities are mostly text plus optional effect items in `feat-effects` — local inspection.
- **Other packs, share of items with rules:** heritages 313/357 (87.7%); class-features 618/882 (70.1%); ancestry-features 35/56 (62.5%); conditions 19/43 (44%); backgrounds 152/547 (27.8%; mainly GrantItem 143 and ChoiceSet 87, i.e. the skill-feat grant and boost choices); classes 7/29; ancestries 13/54; equipment 1,431/6,005 (23.8%; FlatModifier 1,100, RollOption 328, Note 195); actions 76/592 (12.8%); spells 13/2,036 (0.6%); deities 0/483 (deity fields such as favored weapon and domains are structured system data instead) — local inspection.
- The RE Quickstart wiki documents ActiveEffectLike (modes add/subtract/override/upgrade/multiply, with priority and phase), ActorTraits, AdjustDegreeOfSuccess, AdjustModifier, AdjustStrike, Aura, BaseSpeed, BattleForm, ChoiceSet (choices from a manual list, compendium filters, config lists or owned items, stored in `flags.system.rulesSelections`), CraftingAbility, CreatureSize, CriticalSpecialization, DamageAlteration (replacing DamageDice overrides), DamageDice, DexterityModifierCap, EphemeralEffect, FastHealing, FlatModifier, GrantItem, RollOption and more. Predicates are arrays of kebab-case roll options with `or/and/not/nor/nand` and `lt/lte/gt/gte/eq` — [Quickstart guide for rule elements](https://github.com/foundryvtt/pf2e/wiki/Quickstart-guide-for-rule-elements).
- The wiki admits limits: some things "can't be automated" with REs (e.g. flanking adjacency), "there is no master list of actor data paths", and Auras only support the `enter` event — [same wiki page](https://github.com/foundryvtt/pf2e/wiki/Quickstart-guide-for-rule-elements).

### Inferences
- What matters for character-sheet math (HP, proficiencies, skill ranks, speed, senses, resistances, granted items, choice prompts) is reasonably well covered: heritages 88%, class features 70%, and passive ancestry feats 71% have REs. Situational combat modifiers are encoded as predicated FlatModifiers/RollOptions, which a builder can show as conditional notes.
- "No rules" does not always mean "missing automation". Many action and reaction feats need no static stat change. A rough guess (inference) is that most passive feats with sheet-math effects are encoded, while action feats rely on text.
- A standalone app could adopt a simplified internal model (e.g. Wanderer's Guide-style operations, see §5) and write a translator for the common REs (FlatModifier, ActiveEffectLike on rank paths, GrantItem, ChoiceSet, BaseSpeed, Sense, Resistance/Weakness/Immunity, MartialProficiency, Strike). The long tail can be shown as text. Homebrew authors could then write the same RE JSON, which keeps custom content interoperable with Foundry.

### Gaps
- I computed no per-feat "should have rules but doesn't" metric; the "missing automation" fraction is an inference.
- I did not count GrantItem/ChoiceSet chains that point at items in other packs (dependency-graph completeness).

## 3. Pf2eTools (Pf2eToolsOrg/Pf2eTools)

### Takeaway
Pf2eTools is a clean, text-oriented JSON format (5eTools-style) with a JSON-schema-validated homebrew system. However, maintenance has stalled and its remaster coverage is partial: Player Core 2 has only 58 feats, there are no PC2 class files, and there is no Battlecry!, Impossible Magic, or Howl of the Wild/War of Immortals feats. Mechanics are not encoded.

### Cited Findings
- README: only "official" Paizo data goes in the main data; "Anything else should be added to the homebrew repository". It aims to "Prioritise RAW … 1:1 copy". Older versions "which are sufficiently different … can be moved to the homebrew repository" — [Pf2eTools README](https://github.com/Pf2eToolsOrg/Pf2eTools) (local inspection).
- Commit history (local `git log` on branch `dev`): the latest commits are 2026-10-25 ("i apparently had this stuff in my stage"), 2026-06-07, 2026-02-17 (build/typos), 2026-01-01 (typos), and 2025-09-28 (v0.10.1, "Revenge of the Runelords Player's Guide", "PC2 errata"). Activity has dropped to a trickle since September 2025 — [repo](https://github.com/Pf2eToolsOrg/Pf2eTools).
- Data layout: `data/feats/feats-<source>.json`, `data/spells/spells-<source>.json`, `data/class/class-<name>[-pc1].json`, plus `archetypes.json`, `conditions.json`, `traits.json`, `sources.json`, and so on (local inspection).
- Class files: PC1 versions exist (`class-bard-pc1`, `-cleric-pc1`, `-druid-pc1`, `-fighter-pc1`, `-ranger-pc1`, `-rogue-pc1`, `-witch-pc1`, `-wizard-pc1`). There are **no** PC2 remaster class files (alchemist, barbarian, champion, investigator, monk, sorcerer are legacy-only), and no animist, exemplar, commander, guardian, runesmith or necromancer (local inspection).
- Feat counts: `feats-pc1.json` 866, `feats-pc2.json` **58**, `feats-roe.json` 172, `feats-tv.json` 23. There are no feat files for Battlecry!, Howl of the Wild, War of Immortals or Impossible Magic; spells exist for `hotw` and `woi` only. The whole data dir has 247 entries tagged `"source": "PC2"` versus 2,772 tagged PC1 (local inspection).
- Example feat format (`feats-crb.json`): `{"name":"Abundant Step","source":"CRB","page":160,"level":6,"traits":["monk"],"prerequisites":"incredible movement, ki spells","entries":["You can teleport … You gain the {@spell abundant step} ki spell. Increase the number of Focus Points …"]}`. The text uses `{@tag …}` inline markup and carries no mechanical encoding (local inspection).
- Homebrew: `homebrew/index.json` "is designed for use in user-hosted copies of the site"; the production site has the feature disabled unless `IS_DEPLOYED` is edited. The schema lives in `test/schema-template/*.json` (abilities, actions, ancestries, …), compiled by `node/compile-schemas.js` (local inspection). The project is MIT-licensed per [awesome-pf2e](https://github.com/skaldarnar/awesome-pf2e).

### Inferences
- Pf2eTools is useful as a reference for a readable text and markup schema and a homebrew JSON-schema approach. It is not viable as the primary remaster seed.

### Gaps
- I did not inspect the separate Pf2eTools homebrew repository or its content volume.

## 4. Archives of Nethys (2e.aonprd.com) Elasticsearch

### Takeaway
AoN, Paizo's official rules reference site, is backed by a publicly reachable Elasticsearch index at `https://elasticsearch.aonprd.com/aon/_search`. Its documents are the most complete source for text and metadata, including legacy↔remaster cross-links. Mechanics are not encoded beyond some structured stat fields. There is no documented public API or explicit scraping permission; the site operates under Paizo's CUP.

### Cited Findings
- The endpoint is `https://elasticsearch.aonprd.com/` with index `aon`. Community scrapers query `match` on `category` with `size: 10000` — [dev.to write-up (June 2023)](https://dev.to/lukehagar/scraping-archives-of-nethys-for-fun-and-profit-3ll3). A Rust client, `wayfinder-core`, caches AoN Elasticsearch documents in SQLite — [docs.rs](https://docs.rs/wayfinder-core).
- A live check on 2026-12-17 worked: POST `/aon/_search` returned results from concrete index `aon-20261116-195046`, which suggests the index was rebuilt on 2026-11-16. A terms aggregation on `category` gave (partial list): equipment 9,251; feat 9,081; creature 5,087; action 4,311; rules 3,659; spell 2,798; item-bonus 1,390; class-feature 1,366; trait 925; deity 730; background 669; weapon 613; heritage 483; archetype 354; source 343; ritual 238; relic 219; familiar-ability 194; ancestry 102; condition 98; armor 75; class 51; shield 32; plus subclass categories (bloodline 28, patron 27, mystery 22, muse 10, instinct 16, racket 10, ikon 21, implement 20, innovation 7, runesmith-rune 44, warfare-tactic 21, …) — [elasticsearch.aonprd.com](https://elasticsearch.aonprd.com/aon/_search) (live query). These totals include both legacy and remaster versions.
- Feat document fields: `id` ("feat-855"), `name`, `category`, `type`, `level`, `rarity`, `rarity_id`, `trait`/`trait_raw`/`trait_group`/`trait_markdown`, `source`/`source_raw`/`primary_source`/`primary_source_category`, `release_date`, `pfs` ("Standard"), `summary`, `text` (plain text), `markdown` (custom XML-ish markdown with `<title>`, `<traits>`, `<actions>`), `search_markdown`, `url` ("/Feats.aspx?ID=855"), `remaster_id` (e.g. ["feat-5227"]) on legacy docs, and `legacy_id` (e.g. ["feat-855"]) on remaster docs. Empty `resistance`, `weakness`, `speed` and `skill_mod` objects are present — live query.
- Class documents add structured fields: `hp`, `attribute` (["Strength","Dexterity"]), `perception_proficiency`, `fortitude_proficiency`, `reflex_proficiency`, `will_proficiency`, `skill_proficiency` (text list), `attack_proficiency`, `defense_proficiency` (text lists), `sub_document_id`, `navigation` — live query on "Fighter".
- The Licenses page says the site "uses trademarks and/or copyrights owned by Paizo Inc., used under Paizo's Community Use Policy", is "expressly prohibited from charging you", and reproduces OGL 1.0a. It contains no terms about scraping or bulk reuse — [AoN Licenses](https://2e.aonprd.com/Licenses.aspx). `robots.txt` returned a 404 page (live check).
- Community opinion on whether scraping is acceptable is split, with no site policy cited — [dev.to comments](https://dev.to/lukehagar/scraping-archives-of-nethys-for-fun-and-profit-3ll3). A Pathbuilder scroll-pack generator reportedly uses "live remastered data from Archives of Nethys" — [Codeberg project via search snippet](https://codeberg.org/kimmitk/pathbuilder-scrolls-generator) (direct fetch returned 404).

### Inferences
- AoN is best used as a secondary source: reference text, search, legacy↔remaster mapping, and cross-checking Foundry data, ideally via deep links (`url`) rather than bulk mirroring. The endpoint is undocumented and may change without notice; the 2024 dev.to commenter reported backend migrations.
- Because AoN encodes almost no mechanics (prerequisites, grants and modifiers are text), it cannot replace Foundry's Rule Elements for automated calculation.

### Gaps
- I found no official statement from AoN about API use, rate limits or allowed reuse. Rate limits were not tested.

## 5. Wanderer's Guide

### Takeaway
Wanderer's Guide (WG) is a GPL-3.0 open-source builder with a documented public REST API (OpenAPI spec) for reading and writing content and characters. Content lives in a Postgres DB with an "operations" mechanics model. I found no bulk content export, and creating homebrew content sources requires Patreon tier 2+.

### Cited Findings
- The repo (GPL-3.0) has a `frontend` web app, a `supabase` serverless API, Docker/docker-compose setup and a `data` folder. The README links an API reference — [wanderers-guide repo](https://github.com/wanderers-guide/wanderers-guide).
- The docs index lists API endpoints: content find/create for spells, items, ability blocks (feats, actions, class features), ancestries, archetypes, backgrounds, classes, class archetypes, creatures, languages, traits and versatile heritages; content sources; content versions (change tokens); content updates/errata; characters; campaigns; search. Authentication is "API key vs. JWT" and an OpenAPI spec is at `/api-reference/openapi.json`. "Content sources (homebrew requires Patreon tier 2+)" — [docs llms.txt](https://docs.wanderersguide.app/llms.txt).
- "WG content lives in Postgres, with one table per primary content type." Official sources have `user_id` null. "`find-*` endpoints implicitly filter to **official, published** sources unless you pass `content_sources`." Creating a homebrew book needs Patreon tier 2+ — [Content Data guide](https://docs.wanderersguide.app/guides/content-data.md). The guide does not mention a downloadable dump.
- Mechanics model: each row has an `operations` array of `{id, type, data}`. Types: createValue, setValue, adjValue, addBonusToValue, bindValue, give/removeAbilityBlock, give/removeLanguage, give/removeSpell, giveSpellSlot, giveItem, giveTrait, conditional, select (PREDEFINED or FILTERED), injectText, injectSelectOption, sendNotification, defineCastingSource. Variables are UPPER_SNAKE (`SKILL_ATHLETICS`, `SAVE_FORT`, `ATTRIBUTE_STR`, `MAX_HEALTH`, `RESISTANCES`, …), about 166 of them, with types num/str/bool/prof/attr/list-str. "The engine fails silently on unknown names" — [Operations guide](https://docs.wanderersguide.app/guides/operations.md).
- An itch.io user reported that homebrew in WG requires a Patreon subscription (anecdotal) — [itch.io post](https://itch.io/post/6857622); this matches the docs above.

### Inferences
- WG's operations model is a good, simpler design reference for a custom builder's internal mechanics DSL: a variable store plus typed operations plus select/conditional. It is easier for users to author than Foundry REs.
- Getting WG's full official content would mean paginating the API, or self-hosting the GPL stack and seeding its DB. The API needs a key, and I could not confirm terms for bulk pulls.

### Gaps
- I did not read the OpenAPI spec, API rate limits, or whether self-hosted instances ship any seed data.
- WG remaster content completeness was not measured.

## 6. Pathbuilder formats (custom packs and character export)

### Takeaway
The Pathbuilder character export is a simple JSON document fetched from `https://pathbuilder2e.com/json.php?id=<id>`, with names-only references and pre-computed totals. It is easy to import for interoperability. The custom-content pack format (`customPackID`, `listCustom*` arrays) is undocumented publicly; I found only partial evidence of it.

### Cited Findings
- Pathmuncher, the maintained Foundry importer (repo HEAD 2026-12-09), fetches `https://pathbuilder2e.com/json.php?id=${id}` — [MrPrimate/pathmuncher src/app/Pathmuncher.js](https://github.com/MrPrimate/pathmuncher) (local inspection). The old pathbuilder2e-import module "is no longer compatible" — [Foundry package page](https://foundryvtt.com/packages/pathbuilder2e-import).
- Export shape (fixture `tests/fixtures/pathbuilder/422753-fighter5.json`, local inspection): `{"success":true,"build":{ name, class, dualClass, level, xp, ancestry, heritage, background, alignment, gender, age, deity, size, sizeName, keyability, languages[], rituals[], resistances[], inventorMods[], abilities:{str,dex,con,int,wis,cha, breakdown:{ancestryFree[],ancestryBoosts[],ancestryFlaws[],backgroundBoosts[],classBoosts[],mapLevelledBoosts:{"1":[…],"5":[…]}}}, attributes:{ancestryhp,classhp,bonushp,bonushpPerLevel,speed,speedBonus}, proficiencies:{classDC,perception,fortitude,reflex,will,heavy,medium,light,unarmored,advanced,martial,simple,unarmed,castingArcane…,acrobatics…thievery, piloting, computers} (values 0/2/4/6/8), mods:{}, feats:[[name, choice|null, slotType e.g. "Awarded Feat"/"Heritage", level, …]], specials:[names], lores:[[name,rank]], equipmentContainers, equipment[], specificProficiencies:{trained,expert,master,legendary}, weapons:[{name,qty,prof,die,pot,str,mat,display,runes,damageType,attack,damageBonus,extraDamage,increasedDice,isInventor,grade}], money:{cp,sp,gp,pp}, armor:[{name,qty,prof,pot,res,mat,display,worn,runes,grade}], spellCasters[], focusPoints, focus{}, formula[], acTotal:{acProfBonus,acAbilityBonus,acItemBonus,acTotal,shieldBonus}, pets[], familiars[] }}`.
- The export does not include notes, height or weight — [Fantasy Grounds forum](https://www.fantasygrounds.com/forums/archive/index.php/t-77652.html).
- Custom packs: a generator's README says scrolls and wands go in separate packs under top-level keys `listCustomScrolls` and `listCustomEquipment` — [Codeberg pathbuilder-scrolls-generator, via search snippet](https://codeberg.org/kimmitk/pathbuilder-scrolls-generator) (direct fetch 404). Third-party publishers such as Roll For Combat ship `.json` packs for Pathbuilder import — [Demiplane forum](https://forums.demiplane.com/t/pathbuilder-json-import-for-3rd-party-conetent/3293).

### Inferences
- Importing Pathbuilder exports by name-matching against the Foundry dataset is feasible; Pathmuncher does exactly this. Its source and test fixtures (about 20+ real exports in `tests/fixtures/pathbuilder/`) are a ready-made reference and test corpus.
- Pathbuilder's custom-pack format should not drive the homebrew design: it is undocumented, and Pathbuilder is closed-source.

### Gaps
- I could not confirm the full custom-pack field schema, or whether Pathbuilder custom content is free or paid.

## 7. Other community datasets (2025–2026)

### Takeaway
No other dataset comes close to Foundry pf2e for remaster coverage combined with mechanics. Pf2ools is a well-structured schema project whose content stops at pre-remaster or early-remaster books. The npm `pf2e-database` package is stale (2023).

### Cited Findings
- **Pf2ools data** describes itself as "A project in the Pf2ools ecosystem to represent all Pathfinder 2nd Edition game content in JSON format". Files are `{type, name|title, data, tags?}`; Paizo content is in `data/core/`, homebrew in `data/homebrew/`, with `bundles/` and `indexes/` built at releases. Scripts are MIT and Paizo content is under the CUP. There is a separate Zod/JSON-Schema repo — [Pf2ools/pf2ools-data](https://github.com/Pf2ools/pf2ools-data); [Pf2ools org](https://github.com/Pf2ools).
- Pf2ools `data/core/` source directories (local inspection) cover CRB, APG, Bestiaries 1–3, GMG, Secrets of Magic, Guns & Gears, Dark Archive, Book of the Dead, Rage of Elements, Treasure Vault, many Lost Omens books and AP player's guides. There is **no Player Core / Player Core 2 / GM Core / Howl of the Wild / War of Immortals / Battlecry!**. The latest commits are only dependabot bumps (2025-11-02, 2025-10-04).
- **npm `pf2e-database`**: "Database module for Pathfinder 2", latest 1.0.7, ISC, created 2022-07-16 and last modified 2023-11-12 — [npm registry](https://registry.npmjs.org/pf2e-database).
- **awesome-pf2e** lists AoN, Pf2eTools (MIT), Pathbuilder 2e (not open source), Wanderer's Guide and Foundry pf2e (Apache-2.0) — [skaldarnar/awesome-pf2e](https://github.com/skaldarnar/awesome-pf2e).
- **Pathmuncher** (Foundry module) maps Pathbuilder names to Foundry compendium items — [foundryvtt.com/packages/pathmuncher](https://foundryvtt.com/packages/pathmuncher).

### Inferences
- Recommended seeding strategy:
  1. Primary: the Foundry pf2e `packs/pf2e` JSON, pinned to a release tag, synced with `git sparse-checkout` and transformed into the app's own normalized schema. Keep raw `rules` for interoperability, and keep the `publication` block for remaster/legacy/source filtering.
  2. Optional legacy: the PF2e Legacy Content module.
  3. Secondary text and links: AoN `url`, `legacy_id` and `remaster_id`.
  4. Interop: Pathbuilder JSON import (Pathmuncher as reference), and possibly Foundry actor JSON export, which uses the same item schema.
  5. Design references for homebrew: WG operations and Pf2eTools/Pf2ools JSON schemas.
- Sync approach (inference): `git clone --depth 1 --filter=blob:none --sparse https://github.com/foundryvtt/pf2e && git sparse-checkout set packs/pf2e static/lang` takes about 403 MB for packs. Diff by `_id` between tags, and use the CHANGELOG "Data Updates" section for human-readable change notes.

### Gaps
- I did not search Kaggle or Hugging Face specifically. Broad searches surfaced no notable PF2e remaster datasets beyond those above, so treat this as "none found", not as "none exist".
- Demiplane (Pathfinder Nexus) was not researched as a data source. The only finding is a forum note that Demiplane cannot import third-party Pathbuilder JSON ([Demiplane forum](https://forums.demiplane.com/t/pathbuilder-json-import-for-3rd-party-conetent/3293)).
