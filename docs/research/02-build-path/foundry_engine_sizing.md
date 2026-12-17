# Sizing a NEW standalone engine + converter built on Foundry pf2e pack data

**Corpus.** Foundry `foundryvtt/pf2e`, commit `b81a14a9` (2026-12-16).
- Packs: `/tmp/data/pf2e/repo/packs/pf2e`.
- Source: the partial clone `/tmp/engine/pf2e/src`, plus single files fetched read-only from raw.githubusercontent at the same commit.

**Method.** I wrote my own Python analysis scripts and ran them with `python3 -I` from `/tmp/fe_scripts/`. No repo code was run. Scripts:
- `load.py`, `counts.py`, `keys.py`, `fields.py`, `ae_family.py`, `aepaths.py`, `misc.py`, `preds.py`
- `classify.py`, `curve.py`, `mvp.py`, `exprs.py`, `tags.py`, `profprog*.py`, `subf.py`, `spellrefs.py`, `unencoded.py`, `prereq.py`

**Scope ("character-relevant").**
- Packs: ancestries, heritages, backgrounds, classes, class-features, feats, equipment, spells, ancestry-features.
- Filter: `system.publication.remaster == true`.
- Effect packs (feat-, spell-, equipment-effects) are reported separately where relevant.

**Labels.** Measured facts are plain. Judgement calls are marked **[Inference]**.

---

## 0. Corpus size

| pack | all | remaster | with ≥1 rule | rule instances |
|---|---|---|---|---|
| ancestries | 54 | 38 | 9 (24%) | 22 |
| heritages | 357 | 251 | 222 (88%) | 431 |
| backgrounds | 547 | 269 | 70 (26%) | 127 |
| classes | 29 | 29 | 7 (24%) | 14 |
| class-features | 882 | 816 | 589 (72%) | 2,153 |
| feats | 6,486 | 4,985 | 1,934 (39%) | 4,167 |
| equipment | 6,005 | 4,430 | 1,035 (23%) | 1,837 |
| spells | 2,036 | 1,628 | 11 (1%) | 22 |
| ancestry-features | 56 | 31 | 19 (61%) | 41 |
| **total** | | **12,477** | **3,896 (31%)** | **8,814** |

Supporting packs (remaster count):
- feat-effects 673, spell-effects 433, equipment-effects 578. Together these hold 4,169 rule instances.
- actions 509 (the target of 333 GrantItems).
- conditions 43.

**Licenses.**
- Remaster items are tagged `ORC`, except a few hundred `OGL` items with `remaster:true`.
- Most remaster volume comes from:
  - Player Core: 1,829
  - Player Core 2: 1,703
  - Treasure Vault (Remastered): 1,118
  - Impossible Magic: 1,089
  - GM Core: 758
  - Guns & Gears: 671
  - Battlecry!: 567
  - then many Lost Omens and Adventure Path books.

**Supporting non-pack data a converter also needs:**
- `static/lang/en.json`, `re-en.json`, `action-en.json`. Rules contain 4,207 `PF2E.*` i18n keys; with all three files merged, all but 16 resolve.
- `CONFIG.PF2E` dictionaries (code): weapon groups, base weapons, skills, traits.
- Property-rune effects in `src/module/item/physical/runes.ts` (code, 2,511 lines, ~181 rune slugs, Apache-2.0). Rune *items* in the equipment pack carry `rules: []`.
- The journals pack:
  - `Classes`: spell-slot tables, as HTML.
  - `Archetypes`: 271 pages, including "Additional Feats" lists, as prose/HTML.
- Distribution: Foundry GitHub releases ship a prebuilt `json-assets.zip`, which pf2e-mcp uses. Source-repo packs reference items by **name** (`Compendium.pf2e.feats-srd.Item.Toughness`): 19,003 name-form vs 366 ID-form refs. The converter needs name→id resolution and a pack-alias map (`feats-srd`→`feats`), which `system.pf2e.json` provides.

---

## 1. Rule Element frequency, field distributions, coverage curve

### 1a. Key frequency (character packs, remaster, 8,814 instances)

| # | key | inst | % | cum % | items | % predicated |
|---|---|---|---|---|---|---|
| 1 | FlatModifier | 1,423 | 16.1 | 16.1 | 1,246 | 79% |
| 2 | ItemAlteration | 1,262 | 14.3 | 30.5 | 738 | 88% |
| 3 | ActiveEffectLike | 1,153 | 13.1 | 43.5 | 687 | 21% |
| 4 | GrantItem | 1,040 | 11.8 | 55.3 | 843 | 22% |
| 5 | RollOption | 943 | 10.7 | 66.0 | 839 | 17% |
| 6 | ChoiceSet | 527 | 6.0 | 72.0 | 417 | 21% |
| 7 | Note | 420 | 4.8 | 76.8 | 314 | 73% |
| 8 | Resistance | 250 | 2.8 | 79.6 | 184 | 56% |
| 9 | DamageDice | 223 | 2.5 | 82.2 | 189 | 77% |
| 10 | AdjustDegreeOfSuccess | 192 | 2.2 | 84.3 | 172 | 68% |
| 11 | AdjustModifier | 190 | 2.2 | 86.5 | 139 | 82% |
| 12 | Strike | 168 | 1.9 | 88.4 | 79 | 65% |
| 13 | BaseSpeed | 143 | 1.6 | 90.0 | 107 | 56% |
| 14 | Aura | 120 | 1.4 | 91.4 | 80 | |
| 15 | MartialProficiency | 101 | 1.1 | 92.5 | 62 | |
| 16 | DamageAlteration | 95 | 1.1 | 93.6 | | |
| 17 | CriticalSpecialization | 92 | 1.0 | 94.6 | | |
| 18 | AdjustStrike | 81 | 0.9 | 95.6 | | |
| 19 | TokenLight | 75 | 0.9 | 96.4 | | |
| 20 | Sense | 72 | 0.8 | 97.2 | | |
| 21–35 | ActorTraits 53, TokenEffectIcon 31, EphemeralEffect 28, CreatureSize 23, CraftingAbility 21, Weakness 18, Immunity 16, DexterityModifierCap 11, MultipleAttackPenalty 9, SpecialStatistic 9, SubstituteRoll 7, SpecialResource 6, RollTwice 6, FastHealing 4, TempHP 2 | | | → 100 | | |

**Effect packs** (4,169 instances) have a different mix:
- FlatModifier 28%, ChoiceSet 12%, Resistance 7.5%, GrantItem 4.8%, AdjustModifier 4.6%, ItemAlteration 4.5%, DamageDice 4.4%, TempHP 3.6%, RollOption 3.5%, AE-like 2.8%, BaseSpeed, Weakness, Note, AdjustStrike, Strike, **BattleForm 76**, …

### 1b. Important field distributions

**ActiveEffectLike (1,153)**
- Mode: upgrade 45%, add 31%, override 22%, downgrade/subtract/multiply ~1%.
- Phase: `applyAEs` 97%, beforeDerived 2%, afterDerived 0.5%.
- Path families:
  - `flags.system.*` scratch variables: **48%**. These are dedication counters, kineticist gates, deviant abilities, automaton, thaumaturge, exemplar and similar; other rules read them back via `{actor|flags…}` or as ChoiceSet sources.
  - Skill rank: 28% (`system.skills.X.rank`), plus `{item|…}` choice-driven 5.5%.
  - Lore skill definitions (`system.skills.<x>-lore`): 3.6%.
  - Attack/defense proficiency ranks: 2.3% / 2.2%.
  - Familiar abilities: 2.2%. Languages: 1.9%. Ancestry HP: 1.6%. Bulk addends: 1.4%. Proficiency aliases: 1.4%. Dying/recovery: 1.3%. Focus/resource max: 1.1%. Crafting entries: 0.9%. Class DC, attribute mod (apex), spellcasting rank: <1% each.
- Only **47 distinct non-flag path patterns** exist after normalising skill/save/category names (`aepaths.py`). The top 10 families cover 92.9%. **[Inference]** A path adapter that maps these ~47 Foundry paths onto the new engine's stat model, plus a generic key/value flag store, covers about 99% of AE-likes.

**FlatModifier (1,423)**
- Type: item 44%, circumstance 35%, untyped 11%, status 9%, ability/proficiency <1%.
- Value: integer 89.5%; string formula 10%.
- Predicated: 79%.
- Selectors: **112 distinct**. ~98% are standard statistic domains:
  - saving-throw 8.8%, perception 6%, athletics 4.9%, performance 4.4%, skill-check 4.1%, diplomacy 3.6%, intimidation 3.4%, stealth 2.9%, deception 2.3%, land-speed 2.2%, crafting 2.2%, ac 2.2%, …
  - strike-damage, `{item|id}-damage`, hp, initiative and others.
- The engine needs Foundry's selector→domain hierarchy, e.g. athletics → `athletics, str-based, skill-check, check, all`.

**ItemAlteration (1,262)** (58% from feats, 32% from class-features)
- Spell `other-tags` 29%, spell description 15%, action description 8%, feat description 5%. This is display/categorisation of *other* items.
- Traits (any) 8.7%; weapon traits 6.3%; weapon other-tags 3.2%.
- Small numeric remainder: damage-dice-faces, bulk, ac-bonus, hardness, runes-potency/striking (~60).
- About 80% is display-only for a builder.

**GrantItem (1,040)**

| Target | Share |
|---|---|
| actions (e.g. Rage, Cast a Spell) | 32% |
| feats | 30% |
| choice-dependent `{item\|flags.system.rulesSelections.X}` | 20% |
| class-features | 9.6% |
| conditions | 3.8% |
| equipment | 3.2% |
| spells (only 2 instances) | ~0% |

`preselectChoices` 2.7%, `inMemoryOnly` 3.8%, `alterations` 2.4%.

**RollOption (943)**
- Toggleable 85%. 32% of all RollOptions are toggles with suboptions (stance/form/element pickers).
- Non-toggle 11%.
- Domain-scoped ~15%.

**ChoiceSet (527)** — `choices` forms:

| Form | Share |
|---|---|
| inline `{label, value}` list | 44% |
| compendium query `{filter, itemType?}` | 34% (180 queries; 109 contain injections) |
| string path to a flag-stored list (e.g. `flags.system.exemplar.ikons`) | ~9% |
| `CONFIG` dictionary name (`weaponGroups`, `skills`) or `{config, predicate}` | ~5% |
| inline UUID list | 3.6% |
| `ownedItems` | 3.4% |

- Filter atoms: `item:trait` 204, `item:tag` 137, `item:level` 75 (with `lte`), `item:slug` 62, `item:category` 53.
- 25% set a `rollOption`.

**Other keys**
- **Note** selectors: strike-damage/attack, skill-check, saving-throw, specific skills.
- **Resistance**: 64% formula values; 56% predicated.
- **DamageDice** selectors: strike-damage 26%, `{item|id}-damage` 28%, spell-damage 8%.
- **AdjustModifier**: mostly `upgrade` on strike-damage/ac/saves (e.g. weapon specialization 2→3→4).
- **Strike**: 168 instances. 49% feats, 21% class features, 11% ancestry features (claws, jaws), 10% equipment, 9% heritages.
- **BaseSpeed**: swim 31%, fly 31%, land 16%, climb 13%, burrow 4%.
- **Sense**: darkvision 36%, scent 22%, low-light 22%, tremorsense 6%.
- **AdjustStrike**: materials 44%, traits 21%, property-runes 16%.

**Predicates** (4,618 predicated instances)
- Operators: `or` 983, `not` 432, `and` 312, `gte` 235, `lte` 58, `nor` 29, `gt` 18, `lt` 12, `nand` 2.
- Top atom prefixes: `item:slug` 722, `item:trait` 401, `spellcasting` 373, `feat:` 256, `self:effect` 239, `item:tag` 201, `self:level` 112, `target:trait` 103, `spellshape` 103, `target:condition` 84, then many bare toggle options (`kinetic-gate:*`, `commanders-banner`, `change-shape:*`, `playing`, `werecreature:*`, `divine-spark`, …).
- Predicate kind per instance:

| Kind | Instances |
|---|---|
| none | 4,196 |
| context/roll-time (`target:`, `action:`, `item:slug/tag/id`, …) | 2,081 |
| toggle / bare roll option | 1,460 |
| static (`self:level`, `feat:`, `class:`, `heritage:`…) | 464 |
| per-strike (`item:trait/group/category/base/proficiency`, `armor:*`) | 331 |
| tracked state (`self:effect`, `self:condition`) | 282 |

### 1c. Coverage curve: implement the top-N keys, by frequency

"Items fully" means every rule on the item has an implemented key. 8,581 of 12,477 items (69%) have no rules at all.

| N | last key added | % instances | % items-with-rules fully | % all items fully |
|---|---|---|---|---|
| 1 | FlatModifier | 16.1 | 16.8 | 74.0 |
| 3 | +ItemAlteration, AE-like | 43.5 | 31.3 | 78.5 |
| 4 | +GrantItem | 55.3 | 44.1 | 82.5 |
| 5 | +RollOption | 66.0 | 54.0 | 85.6 |
| 6 | +ChoiceSet | 72.0 | 61.2 | 87.9 |
| 8 | +Note, Resistance | 79.6 | 70.4 | 90.8 |
| 11 | +DamageDice, AdjustDoS, AdjustModifier | 86.5 | 81.3 | 94.2 |
| 13 | +Strike, BaseSpeed | 90.0 | 85.3 | 95.4 |
| 17 | +Aura, MartialProf, DamageAlteration, CritSpec | 94.6 | 91.2 | 97.3 |
| 20 | +AdjustStrike, TokenLight, Sense | 97.2 | 94.7 | 98.3 |
| 25 | … | 99.0 | 97.9 | 99.4 |
| 35 | all | 100 | 100 | 100 |

**Sheet-focused curve.** If VTT-only keys, roll-time-only keys and display-only ItemAlterations are treated as ignorable, the order is:
- FlatModifier → AE-like → GrantItem → RollOption → ChoiceSet: 68.9% of the remaining instances; 64% of items-with-rules fully covered.
- Add Note, ItemAlteration (physical), Resistance, AdjustDoS, AdjustModifier, Strike, DamageDice, BaseSpeed, MartialProficiency, CritSpec, AdjustStrike, Sense: **97.6% of instances, 96.3% of items-with-rules**. That is 17 keys.

**MVP capability set with sub-feature checks** (`mvp.py`).
- Handled keys:
  - FlatModifier; AE-like (only paths in the ~47-pattern map plus flags); GrantItem; ChoiceSet (except `ownedItems`); RollOption
  - BaseSpeed, Sense, Resistance, Weakness, Immunity, MartialProficiency, Strike, AdjustModifier, Note, CreatureSize, ActorTraits, DexterityModifierCap
  - CriticalSpecialization, AdjustStrike, SpecialResource, TempHP, AdjustDoS, DamageDice, RollTwice, FastHealing
- Ignored: Token*, Aura, EphemeralEffect, SubstituteRoll, and display-only ItemAlteration.
- Result:
  - **3,606 / 3,896 items with rules (92.6%) have no gap.**
  - 290 items have a gap. The main ones are ItemAlteration-traits (190 instances), DamageAlteration (95), AE path outside the map (53), CraftingAbility (21), ItemAlteration-damage-dice-faces (20), ChoiceSet `ownedItems` (18).
  - By pack: class-features 10.2% of items have a gap, feats 3.2%, heritages 2.0%, equipment 0.8%.
  - Effect packs: 86% have no gap. Their gaps are ChoiceSet `ownedItems` 98, **BattleForm 76**, ItemAlteration-traits 36, DamageAlteration 34.

---

## 2. Sheet-relevant vs VTT/roll-time

Per-instance classification (`classify.py`; heuristic, ±5 pp):

| class | share | what it is | needed for |
|---|---|---|---|
| **sheet-static** | 26.1% | AE-like ranks/HP/bulk/languages (1,013), unpredicated or static/per-strike FlatModifier (417), Resistance (150), ItemAlteration on items (124), MartialProficiency (90), AdjustModifier (79), BaseSpeed (75), Strike (70) | static sheet numbers |
| **build** (+ build-cond 1.7%) | 16.1% | GrantItem (973), ChoiceSet (445) | build structure: features, choices |
| **sheet-toggle** | 14.0% | FlatModifier etc. gated by a toggle or effect (rage, stance, panache, banner…) | in-session tracking |
| **toggle-def / option-def** | 9.3% / 1.4% | RollOption definitions | in-session tracking |
| **sheet-situational** | 15.2% | FlatModifier with `target:`/`action:` predicates (594), Note (420), AdjustDegreeOfSuccess (192) | display as "+1 circ. vs fear" text; not in totals |
| **display-alteration** | 11.4% | ItemAlteration on spells/actions/feats (descriptions, other-tags) | nice-to-have text |
| **VTT-only** | 3.0% | Aura, TokenLight, TokenEffectIcon, EphemeralEffect, SubstituteRoll | none |
| **roll-time** | 1.9% | DamageAlteration, contextual DamageDice | none |

Summary:
- **~44%** of rule instances are needed for a correct *static* sheet.
- **~69%** if toggles and in-session tracking are included.
- **~84%** if situational modifiers are also shown as annotated text.
- **~16%** can be dropped entirely by a builder.

**[Inference]** Even "sheet-situational" FlatModifiers are cheap: they are the same FlatModifier code, simply not summed into totals. So the work splits into:
- *what to implement*: ~17 keys;
- *what to evaluate at sheet time*: totals use options from static, per-strike and active-toggle predicates; everything else becomes a predicate-labelled "situational" line.

---

## 3. Expression language and description markup

### In rules

Value kinds over all `value` fields:

| Kind | Count |
|---|---|
| integer | 2,405 |
| string literal (slugs, text) | 1,060 |
| **formula** | 459 |
| list | 444 |
| object | 356 |
| boolean | 37 |

**Formula functions** (counts):
- gte 300, ternary 178, when 145 (inside `match(...)`), floor 104, max 63, match 51, min 17, ceil 12, lt 8, btwn 7, lte 4, eq 4, clamp 2.
- These run through Foundry's `Roll.safeEval` plus pf2e-registered helpers.
- Example: `ternary(gte(@actor.level,15),4,ternary(gte(@actor.level,7),3,2))`.

**`@` references:**
- `@actor.level` 440; `@weapon.system.damage.dice` 39; `@actor.system.movement.speeds.*` 36; `@actor.system.proficiencies.defenses.*` 33.
- `@armor.system.runes.potency` 22; `@spell.rank` 21; `@actor.flags.system.*` (~50); `@actor.conditions.<x>.value` 16; `@item.level` 14.
- `@actor.system.skills.<x>.rank`; `@actor.system.abilities.<x>.mod`; `@item.timesTaken`.

**`{actor|…}` / `{item|…}` injection (string templating before evaluation):**

| Token | Count |
|---|---|
| `{item\|flags.system.rulesSelections.X}` (choice results) | 632 |
| `{item\|name}` | 520 |
| `{item\|id}` / `_id` | 487 |
| `{actor\|flags.system.*}` | 248 |
| `{item\|description}` | 124 |
| `{actor\|class.slug}` | 22 |
| `{actor\|signature}` | 18 |

**i18n:** 4,207 `PF2E.*` keys in rules: labels, prompts, `SpecificRule.*`.

**Converter/engine must provide:**
- a ~300-LOC arithmetic+function evaluator;
- a resolver for the ~40 `@` paths, through the same path adapter as AE-like;
- injection templating, with a "rule becomes ignored if injection fails" semantic, as Foundry does;
- i18n flattening at conversion time.

### In descriptions (12,477 items; 4,100 have no inline markup)

| Tag | Instances | Items with it |
|---|---|---|
| `@UUID[...]{label}` | 16,785 | 7,437 |
| `@Check[type\|dc:…\|basic\|…]` | 1,856 | 1,534 |
| `@Damage[formula[type]]` | 1,834 | 1,236 |
| `@Template[emanation\|distance:10]` | 886 | 710 |
| `@Embed` | 101 | |
| `@Localize` | 20 | |
| `[[/act …]]` | 526 | |
| `[[/r …]]` | 353 | |
| `[[/gmr …]]` | 69 | |
| `[[/br …]]` | 9 | |

- `@UUID` targets: spells 5,408, conditions 4,684, actions 2,682, feats 1,041, equipment-effects 858, equipment 545, spell-effects 441, journals 339, feat-effects 327, class-features 325.
- `@Check` parameters: `dc` 1,210, `basic` 509, `against`/`showDC`/`traits`/`options`, `flat` 178, skill names.
- `@Damage`: 22% (400) reference `@actor`/`@item`; for example cantrip/feat damage scales with level or attribute.
- HTML: `<span class="action-glyph">` 3,554, `pf2e` tables, plain `<p>`.

**[Inference]** The converter should keep enrichers as structured tokens, e.g. an AST or a small custom markup, rather than flatten them. A few hundred of them depend on actor values, and live rendering (DC from class DC, damage scaling) is a selling point. pf2e-mcp shows the flatten-to-text variant: `sheet.py` `_enricher_text`, `_template_text`.

---

## 4. Chassis, class features, archetypes, spellcasting

### Class chassis

`classes/<x>.json` `system` holds everything the engine needs at level 1, plus schedules:
- `hp`
- `keyAbility.value[]`
- `perception` (initial rank 0–4)
- `savingThrows{fortitude,reflex,will}`
- `attacks{simple,martial,advanced,unarmed,other{name,rank}}`
- `defenses{unarmored,light,medium,heavy}`
- `spellcasting` (initial rank only)
- `trainedSkills{value[],additional}`
- `ancestryFeatLevels`, `classFeatLevels`, `generalFeatLevels`, `skillFeatLevels`, `skillIncreaseLevels`
- `items{ id: {uuid, level, name, img} }`: class features by level, 556 grants over 29 classes
- `rules`, e.g. the fighter's Acrobatics/Athletics ChoiceSet plus an AE-like upgrade.

Foundry's class item writes only initial ranks (`Math.max` into actor ranks): `src/module/item/class/document.ts` L96–146.

### Proficiency progression

Level-based proficiency increases are **structured** in `system.subfeatures.proficiencies` on the feature item:
- 179 class-features and 119 feats carry it, e.g. Battle Hardened `{fortitude:{rank:3}}`, Weapon Legend, Fighter Expertise `{fighter:{rank:2}}`.
- Of 176 class features whose prose says "proficiency rank … increases to", 166 carry the structured field. The other 10 are conditional: Warpriest, Path to Perfection ×3, Light Mortar Innovation, Battle Creed, Cloistered Cleric, Eidolon ×3.
- Keys: saves, perception, weapon/armor categories, `spellcasting`, class slugs (class DC).

Other `subfeatures` fields:
- `senses` (31 feats)
- `languages.slots` (22)
- `keyOptions` (8 class features, e.g. Mastermind `["int"]`)
- `suppressedFeatures` (7: class archetypes such as War Magic suppressing Arcane School)

### Ancestry, background, heritage

These are structured:
- **Ancestry:** `boosts{0:[dex],1:[int],2:[free]}`, `flaws`, `hp`, `size`, `speed`, `languages`, `additionalLanguages`, `vision`, `reach`, `hands`, `traits`.
- **Background:** `boosts` (two slots), `trainedSkills{value,lore}`, `items` (skill feat).
- **Heritage:** an `ancestry` link plus rules.

### Subclass choices

Subclass choice is a **ChoiceSet over a tag query, followed by a GrantItem of the selection**. Example, Arcane School:
- `choices:{filter:["item:tag:wizard-arcane-school"]}`
- then `GrantItem uuid:"{item|flags.system.rulesSelections.arcaneSchool}"`

There are 192 ChoiceSets in class-features.

### Feats

- `category`: class 3,552; ancestry 1,112; skill 273; general 33; bonus 12.
- `traits`; `level`.
- `prerequisites.value[]` is **free text** (3,507 clauses over 3,015 feats). My simple parser handles 82%: feat/feature name 64%, "trained/expert… in <skill>" 15%, attribute +2 1.5%, or-lists 1%, other proficiencies 0.8%. The remaining 18% is a long tail: muses, heritages, "focus pool", "ability to cast spells from slots", trait-or lists, and so on. **[Inference]** About 20 more patterns would reach ~92%. Prerequisites should *warn*, not block.
- `maxTakable` is set on ~50 feats.

### Archetypes

- **Feats.** 168 dedications (traits `archetype`+`dedication`, plus `multiclass` for class archetypes) and 1,395 archetype feats (trait `archetype`). The prerequisite is the text "<X> Dedication". Archetype grouping is the folder `feats/archetype/<name>/…`: 257 folders in the source repo; release builds carry Foundry folder IDs and `_folders.json` names.
- **Journal.** The `Archetypes` journal has 271 pages of HTML prose with an "Additional Feats" paragraph (e.g. `<strong>4th</strong> link, link; …`). pf2e-mcp parses this into `archetype_additional_feats`.
- **Rules.** Dedication bookkeeping is AE-like `add` to `flags.system.<class>DedicationCount` and similar. The multiclass dedication's class DC/attribute/skill choice is a ChoiceSet plus AE-like.
- **Engine-side.** The "two more archetype feats before another dedication" rule and the class-feat-slot→archetype logic are code in Foundry (`actor/character/feats`). The builder must implement them, plus Free Archetype.

### Spellcasting

This is the **largest structured gap** in Foundry data.
- In Foundry, `spellcastingEntry` items (tradition, prepared/spontaneous/innate/focus, attribute, slots per rank, prepared lists) are **created by the player on the actor**. No compendium item carries them; they appear only in iconics/pregen and NPC actors.
- **Spellcasting features are prose-only.** "Bard Spellcasting" and "Cleric Spellcasting" have `rules: []`; Wizard Spellcasting only grants the Cast a Spell action.
- **Tradition and casting type** are not in class JSON. Heroes Heaven and Hearthbook both hand-supply a table: tradition, prepared vs spontaneous, repertoire.
- **Slot tables** exist only as HTML in the `Classes` journal. pf2e-mcp parses them and must override magus/summoner, whose journal tables are still pre-Remaster.
- **Focus pool** max is code: +1 per non-cantrip focus spell owned, cap 3 (`item/spell/document.ts` L653–657). Migration 889 removed most AE-likes on `focus.max`; 5 remain.
- **Granted spells** exist only as `@UUID` links in descriptions: bloodline, mystery, domain, devotion, innate ancestry spells, dedication cantrips.
  - 798 items link spells in their description (608 feats, 163 class-features), 2,286 links in total.
  - About 235 of them have text that explicitly says "gain / learn / innate / focus spell / add to repertoire".
  - Only 2 GrantItems target spells.
- Archetype spellcasting benefits (Basic/Expert/Master Spellcasting) are prose-only.
- Spell items themselves are well structured: `level`/rank, `traits`, `traditions`, `damage`, `heightening`, `area`, `range`, `defense`, `duration`. There are almost no rules (11 items).

**What the builder must model itself:**
- casting entries (prepared, spontaneous with repertoire/signature, flexible, innate, focus, plus staff/wand/scroll item casting);
- per-class slot tables and the class→tradition/type/attribute table;
- the focus pool formula;
- spell attack/DC statistics per entry, driven by `proficiencies.spellcasting` or `classDCs`;
- cantrip and focus auto-heightening;
- a *spell-grant overlay*: structured grants for the ~800 prose-only spell-granting items, semi-auto extracted from `@UUID` links and then curated.

---

## 5. How the other projects handle Foundry data

| project | license | data path | rule handling | size | skipped / notes |
|---|---|---|---|---|---|
| **Hearthbook** (`/tmp/repos/others/Hrovatic_Hearthbook`) | none (read only) | Offline distiller, *not in repo*, turns Foundry packs into compact custom JSON: `rules.json` (classes with `prog` built from `subfeatures`, `fm` tables), `feats.json` (all 6,486, plain-text descriptions, `lg` legacy flag), equipment, spells, creatures | **No runtime RE interpreter.** Pre-distilled lookup tables: `fm.feats` (18 unconditional FlatModifiers), `fm.items` (254 item bonuses), `fm.cond` (635 predicated modifiers turned into user switches with a human-readable condition), `fm.rank` (243 skill-rank grants), `hpmods` (11), class `prog` (from `subfeatures.proficiencies`) | Single `index.html`: ~181 KB JS (1,338 physical lines, very long; **[Inference]** ~4–6k formatted LOC) + 35 KB CSS | Drops GrantItem/ChoiceSet semantics, formulas, ItemAlteration, Strike REs, IWR (as REs), most AE-likes. Special classes are hand-coded (Commander tactics, Animist, Runesmith). Lossy but small and fast. |
| **Heroes Heaven** (`/tmp/repos/others/guybirinbom-hub_Heroes-Heaven`) | none (read only) | Started with `scripts/import-core.mjs` (2,226 lines): Foundry → own `ContentDatabase` schema, mapping a handful of RE keys (ChoiceSet, Resistance/Weakness/Immunity, Sense, AE-like, FlatModifier, CritSpec, BaseSpeed) to fields. Hand-supplied SPELLCASTING/SUBCLASS tables. **Later migrated off Foundry entirely** to an AoN scrape ("No value that ever originated in Foundry", `MIGRATION.md`). | Own schema of ~68 "mechanic lanes" (`docs/mechanic-lanes.md`): `passiveEffects`, `situational` stars, `modes` (toggles), `featGrantsAuto`, … Every record audited against printed text by agent pipelines. | **147k LOC TS in `src`** (rules 68k: `build.ts` 15k, `types.ts` 7.2k, `derive.ts` 7k, `situationalBonuses.ts` 5.1k, `play.ts` 3.4k) + **94k LOC scripts** (441 files, mostly one-off `apply-*.mjs` data patches) | Cautionary tale. Translating to a bespoke schema forced re-encoding mechanics per record. The project spent most of its effort on curation, audit tooling and owner rulings, not on the engine. Its clean idea: a "character stores choices only; derive() computes everything" contract (`src/rules/types.ts` header). |
| **pf2e-mcp** (`/tmp/repos/others/rjenks_pf2e-mcp`) | **Apache-2.0** | `ingestion/build.py` (1,226 LOC) downloads the release `json-assets.zip` into SQLite: entries; `item_grants` (GrantItem + predicate, UUID→id); `item_choice_sets` (inline / tag-query resolved / CONFIG-lookup, with labels localised); `item_stat_modifiers` (AE-like raw); `item_senses`; `subfeatures.proficiencies`; prereqs; class progression; **slot tables parsed from the Classes journal, with a Remaster magus/summoner override**; archetype additional feats from the journal; ancestry/background boosts | No general interpreter. `character_replay.py` (1,676 LOC) hard-codes: always-on unpredicated item FlatModifiers, untyped feat FlatModifiers by selector, speed rules with only a "not armored" predicate, Canny Acumen special case, HP-per-level feat list. `pf2e_math.py` (411) covers math and prereq checks. | 19.4k LOC Python total; `sheet.py` 6.2k is HTML/PDF sheet rendering | Skips predicates, toggles, AdjustModifier, Strike REs, IWR evaluation, formula evaluation (beyond special cases), ItemAlteration. Worth emulating: the ingestion design (release zip → normalised tables; journal parsing for slot tables and archetype lists; documented Remaster overrides). Apache-2.0, so ideas and code can be reused with attribution. |

**Lessons [Inference]:**
1. All three avoided writing a general RE interpreter and paid for it:
   - Hearthbook is lossy.
   - Heroes Heaven exploded into per-record curation.
   - pf2e-mcp has many hard-coded special cases.
2. The measured distribution argues the opposite way. **17 keys, ~47 AE paths, a ~250-line predicate evaluator (Foundry's, Apache-2.0, portable) and a ~300-line formula evaluator cover ~92% of rule-bearing items with no special cases.** A general interpreter is the cheaper path for *coverage*.
3. The things nobody gets from Foundry data, and every project hand-supplies, are:
   - casting entries, tradition and slot tables;
   - spell grants;
   - rune effects (in code);
   - weapon/armor CONFIG dictionaries;
   - archetype membership lists;
   - prerequisite parsing.
   Budget these as overlays.

---

## 6. Effort estimate (engine + converter only; UI excluded)

Assumptions:
- TypeScript;
- pure engine `derive(build, content, variants) → sheet`;
- converter runs offline (Node) and emits normalised JSON;
- one agent-working-day (AWD) ≈ 600–1,200 LOC of tested code for this kind of work.

Ranges reflect review/debug overhead, not just typing.

| component | scope | LOC (impl + tests) | AWD |
|---|---|---|---|
| **Converter** | Load packs (repo or release zip); remaster filter + legacy toggle; name/ID UUID resolution and pack aliases; per-type normalisers (ancestry, heritage, background, class, feature, feat, weapon/armor/shield/equipment/consumable/ammo/backpack, spell, effect, action, condition, deity); rules passthrough with schema validation and i18n flattening; precomputed item roll-option index for ChoiceSet filters; enricher tokenisation (`@UUID`/`@Check`/`@Damage`/`@Template`/`[[/act]]`/`@Localize`/`@Embed`); journal parsing (class slot tables with magus/summoner Remaster fix; archetype pages and additional feats); CONFIG/rune extraction (port `runes.ts` data, ~181 runes; weapon groups/base items; skills; traits glossary); prerequisite parser (~90%); snapshot tests | 4–5.5k | 4–6 |
| Converter overlays (data curation) | class casting table (≈16 casters); spell-grant overlay for ~800 spell-linking items (~235 explicit grants; semi-auto from `@UUID` + agent review); fixes for the 10 conditional proficiency features; archetype membership gaps | 1–2k data lines | 2–4 |
| **Core engine** | Build/choice log; level schedule from class arrays; attribute boosts (ancestry/background/class/L1 + 5/10/15/20, partial boosts, flaws, apex, gradual variant); proficiency model (skills, lores, saves, perception, weapon/armor categories + specific/group via MartialProficiency, class DCs, spellcasting) with `subfeatures` and level caps on skill increases; HP; AC (dex cap, armor, ACP); saves, perception, initiative, skills, DCs; speed/senses/size/languages; typed-modifier stacking + AdjustModifier + breakdowns; selector-domain table; **predicate evaluator** (port Foundry `predication.ts`, 253 LOC); roll-option generation (self/class/feat/heritage/level/attributes/ranks); **formula evaluator + `@`-path resolver + `{actor\|item}` injection**; RE ordering (priority/phase); variants (ABP, FA, PWoL, ancestry paragon, dual class) | 6–8k | 7–10 |
| **RE interpreter, sheet subset (17 keys)** | FlatModifier; AE-like with a ~47-pattern path adapter + flag store; GrantItem (nested, choice-driven, preselect, inMemoryOnly, onDelete); ChoiceSet (inline, filter, CONFIG, flag-path, UUID list, ownedItems later) as a *declarative prompt* stored in the choice log; RollOption toggles/suboptions; BaseSpeed; Sense; Resistance/Weakness/Immunity; MartialProficiency; Strike (natural/unarmed attacks); AdjustModifier; Note/AdjustDoS/RollTwice as annotations; DamageDice (static/per-strike on the strike line); CritSpec/AdjustStrike; physical ItemAlteration (traits, dice faces, bulk, hardness, AC bonus, runes); TempHP/SpecialResource/CreatureSize/ActorTraits/DexCap; golden tests | 4–5.5k | 6–9 |
| **Spellcasting** | Casting entries (prepared/spontaneous/flexible/innate/focus; staff/wand/scroll later); slot tables; repertoire/signature/spellbook; focus pool; spell attack/DC per entry; heightening and cantrip/focus scaling; spell-grant overlay application; archetype Basic/Expert/Master spellcasting | 2.5–3.5k | 4–6 |
| **Inventory / bulk / runes** | Items and containers; worn/held/stowed; invested limit; bulk (L, containers, `bulk.*Addend`), encumbrance; currency. Strikes from weapons: proficiency, attribute choice (finesse/ranged/thrown/propulsive), potency, MAP, striking dice, weapon specialization via REs, deadly/fatal/two-hand/versatile, property-rune damage from rune table. Armor: AC, dex cap, ACP, speed penalty, Str requirement, resilient, specialization. Shields: raise, hardness/HP/BT. ABP substitution. | 3–4k | 5–7 |
| **Effects/conditions for in-session tracking** (optional MVP+) | Effect items (1,684 remaster effects; 86% interpretable with the same interpreter); condition values (frightened/clumsy/…) driving modifiers; HP/temp HP/dying/wounded/hero points; rest | 1.5–2k | 2–3 |
| **Total** | | **~21–28k LOC** | **~30–45 AWD** |

**Expected correctness at MVP [Inference, from measured coverage]:**
- **Interpretability.**
  - 97.7% of the 12,477 Remaster character items are either rule-less (69%) or have rules entirely in the MVP set.
  - Among items with rules: **92.6%** have no gap (feats 93%, class features 86%, heritages 98%, equipment 97%).
- **Implementation-correctness discount.** First-pass bugs in edge semantics (priority, injection, choice-dependent grants) should be caught by golden tests. Estimate **~85–90% of rule-bearing items computing correctly at MVP**, rising to ~95% after a test-driven hardening pass.
- **Prose-only mechanics not encoded by Foundry.** These lower the effective number:
  - Spell grants: ~235 explicit, up to ~800 items.
  - Conditional proficiency features: 10.
  - Some passive bonuses in rule-less feats: a regex flags 521 of 3,051 rule-less feats as mentioning a mechanic, but most are action-scoped, so they do not affect the static sheet.
  - With the spell-grant overlay done: **~90% of all character-relevant Remaster content "correct" (numbers right or correctly description-only) at MVP**. Without the overlay, casters suffer most.
- **Per character.** A typical non-caster or simple-caster build at MVP should get core numbers right: attributes, HP, AC, saves, perception, skills, strikes. Weakest classes:
  - kineticist (gates/impulses; many flag-driven rules);
  - druid wild shape and other BattleForm users;
  - exemplar (ikons via flag lists);
  - summoner/eidolon;
  - inventor (innovations, ItemAlteration-heavy);
  - animist/thaumaturge implement edge cases.

**Golden-test sources [Inference]:**
- the `iconics` and `paizo-pregens` actor packs (build inputs; the printed pregens give expected totals);
- Pathbuilder JSON exports, which include computed totals; the user has one;
- Foundry itself as an external oracle: run separately, not as a dependency.
