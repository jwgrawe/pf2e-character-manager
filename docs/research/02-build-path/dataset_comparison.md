# Content dataset comparison: Wanderer's Guide dump vs Foundry VTT pf2e packs

Date: 2026-12-17. This is not legal advice.

**Inputs.** Both repositories were treated as read-only, untrusted data. No code from either was run.
- **Wanderer's Guide (WG):** `/tmp/repos/wg`, HEAD `84abdf14` (2026-12-16). Data is in `data/data.sql` (pg_dump COPY format, 57.6 MB) and `data/schema.sql`.
- **Foundry pf2e:** `/tmp/data/pf2e/repo`, HEAD `b81a14a9` (2026-12-16), system version 8.7.2, packs under `packs/pf2e/*`.
- **PF2e Legacy Content module:** shallow-cloned to `/tmp/legacy_mod/repo`, last commit 2025-09-03.

**How the numbers were produced.** I wrote my own Python scripts and ran them with `python3 -I`. They are in `/tmp/cmp_scripts/`:
- `wg_to_json.py` converts the dump to JSONL in `/tmp/cmp_data/wg/`.
- `load.py` and `classify.py` load both datasets and assign categories.
- `coverage.py`, `pooled.py` and `books.py` measure coverage.
- `mech.py` and `profprog.py` measure how much mechanics are encoded.
- `sample.py` produces the side-by-side sample; its output is in `/tmp/cmp_data/sample.txt`.

Release dates come from tag dates. I fetched them into a separate bare repo (`/tmp/fhist`, treeless fetch).

---

## 0. Verdict (TL;DR)

**Base the content on the Foundry pf2e packs. Use WG as a design reference and a QA cross-check, not as shipped data.**

| Criterion | Foundry pf2e packs | WG dump | Winner |
|---|---|---|---|
| Coverage of the newest Remaster books | Complete through Nov–Dec 2026: Hellfire Dispatches, High Seas, Feybound, Cheliax, APs #219–#225 | Lags. Partial or "(in progress)" for the newest books (numbers in §1) | **Foundry** |
| Overall Remaster coverage | 4,985 remaster feats, 1,628 spells, 4,430 items | About the same for older books, plus some WG-only extras (runesmith runes, class-archetype modelling) | Foundry, slightly |
| Mechanics encoding, passive feats (32-item sample) | Better on 11, worse on 4, tie on 14, neither on 3 | Mirror of the Foundry column | **Foundry** (more precise, machine-evaluable predicates) |
| Class / ancestry / background structure | Structured fields: boosts, HP, ranks, feat-level arrays, proficiency progression via `subfeatures` | Everything is in `operations` (100% coverage), plus slot placeholders and conditional boosts | Tie (both complete) |
| Items (weapons/armour) | Structured damage, runes, AC, etc. | Same schema, copied from Foundry (≈95–99% identical values) | Tie; Foundry is upstream |
| Spells | Structured damage on 436 spells, heightening on 502 | No structured damage (0); heightening data on 201 | **Foundry** |
| Conversion effort, text | HTML with enrichers: 67% of descriptions contain `@UUID`/`@Check`/… | Markdown with simple `[x](link_trait_123)` links; my converter was 77 lines | **WG**, slightly |
| Conversion effort, mechanics | 36 Rule Element (RE) types, predicate language, formula language, 264 data paths | 17 op types, 367 variables, simpler to execute | **WG** (simpler) |
| Licence compatibility with an MIT app | Repo is Apache-2.0 for code; no stated licence for the pack JSON; no copyleft | The whole repo, including `data.sql`, is GPL-3.0, with no separate data licence | **Foundry** |
| Update cadence / versioning | 29 tagged pf2e releases Jan–Nov 2026; about 180 commits/month | Weekly CI dump, but small diffs recently and new books arrive slowly | **Foundry** |
| Legacy (pre-Remaster) option | Separate PF2e Legacy Content module, about 12k character items, almost the same schema | Partial: 8 legacy classes, about 2.2k rows marked "(legacy)", gaps (e.g. no Magic Missile) | **Foundry** |
| Provenance | Upstream | Heavily derived from Foundry (evidence in §4) | Foundry is the source of truth |

**Recommended combination.**
1. Ship content as a Foundry → internal-format converter that runs at build time or on user demand, filtered by `publication.remaster`.
2. Use WG's *operations model* as inspiration for our own internal, homebrew-friendly mechanics format. Reimplement it ourselves; do not copy WG's GPL code.
3. Optionally, at development time only, diff our converted data against the WG dump. This catches gaps such as runesmith runes, the Sarangay heritage-conditional boosts and class-archetype feature swaps, plus missing proficiency or lore grants. Fix our data by hand from the rules text; do not bundle WG rows.
4. Offer the Legacy Content module as an optional "legacy" pack using the same adapter.

---

## 1. Coverage

### 1.1 Raw counts per category (Pathfinder only; WG Starfinder content excluded)

**Definitions.**
- "F rem": Foundry entries with `publication.remaster == true`. Archetype journals have no flag and are counted as remaster.
- "WG valid": WG rows that pass all of these filters:
  - the source group is not `starfinder-core` or `playtest`;
  - the source is not deprecated;
  - the row is not deprecated or unselectable;
  - the name does not contain "(legacy)", "(playtest)" or "(deprecated)".
- The "legacy" group (CRB/APG/SoM/…, which WG labels "Core Backports") is included in WG valid. WG uses these rows as still-valid backports; for example, Rage of Elements spells live under the SoM source in WG.

| Content type | Foundry total | Foundry remaster | WG total (all) | WG PF | Notes |
|---|---|---|---|---|---|
| Ancestries | 54 | 38 | 118 | 63 | All 38 remaster ancestries match 1:1. WG's extra entries are Starfinder or legacy-labelled. |
| Heritages | 339 (+18 versatile) | 239 (+12) | 679 (+31 vers.) | 414 (+23) | Only 2–3 Foundry remaster heritages are missing from WG. |
| Backgrounds | 547 | 269 | 656 | 503 | 50 Foundry remaster backgrounds are absent from WG: Cheliax 12, Dead God's Hand 6, Myth-Speaker/Vaultlines/Spore War/RotR player's guides. |
| Classes | 29 | 29 | 59 | 45 (29 current + 8 legacy + playtests) | Same 29 current classes. |
| Class features | 882 | 816 | 2,328 | 1,769 | WG splits per class and adds 483 "X Feat"/"Skill Increase"/"Attribute Boosts" slot rows. |
| Feats (all) | 6,486 | 4,985 | 11,558 | 8,957 (7,439 unique names) | WG stores many subclass options (implements, eidolons, mysteries, domains) and granted actions as "feat" rows. |
| ↳ ancestry | 1,671 | 1,088 | — | — | WG categories come from traits, so per-category counts are not comparable. |
| ↳ class | 2,008 | 1,795 | — | — | |
| ↳ archetype | 2,413 | 1,762 | — | — | |
| ↳ skill | 232 | 193 | — | — | |
| ↳ general | 41 | 34 | — | — | |
| ↳ mythic | 49 | 49 | — | — | |
| Spells (all) | 2,036 | 1,628 | 2,735 | 2,359 | |
| ↳ focus | 500 (+ cantrip/ritual) | 416 | 789 | 706 | |
| ↳ rituals | 174 | 141 | 152 | 150 | |
| Items | 6,005 | 4,430 | 7,182 | 6,036 | |
| ↳ weapons | 1,031 | 762 | 1,534 | 1,251 | |
| ↳ armour | 222 | 181 | 274 | 224 | |
| ↳ shields | 126 | 100 | 197 | 166 | |
| Archetypes | 271 journal pages (HTML only) | — | 310 | 288 (240 valid; 238 have `dedication_feat_id`) | |
| Class archetypes | Feats + journal text only | — | 18 rows with structured `feature_adjustments` | | WG advantage. |
| Conditions | 43 items (19 with rules) | 43 | Not in the dump; hard-coded in WG's GPL TypeScript (`process/conditions/condition-handler.ts`) | | Foundry advantage. |
| Deities | 483 | 450 | Not a table | | |
| Familiar abilities | 117 | 92 | 61 of 117 found by name | | |

**Remaster-flagged Foundry entries with no same-name row anywhere in WG** (loose match: a trailing "(…)" is ignored):

| Type | Missing | Share |
|---|---|---|
| Ancestries | 0 of 38 | 0% |
| Classes | 0 of 29 | 0% |
| Heritages | 2 of 251 | 1% |
| Spells | 72 of 1,628 | 4% |
| Feats | 434 of 4,985 | 9% |
| Equipment | 766 of 4,430 | 17% |
| Backgrounds | 50 of 269 | 19% |
| Class features | 218 of 816 | 27% (partly naming and structure) |
| Familiar abilities | 36 of 92 | 39% |

**WG-valid selectable rows with no same-name entry in Foundry** (slot placeholders excluded):

| Type | Missing | Share |
|---|---|---|
| Ancestries | 0 | 0% |
| Backgrounds | 7 of 479 | 1% |
| Spells | 21 of 1,970 | 1% |
| Heritages | 11 of 362 | 3% |
| Feat rows | 457 of 7,097 | 6% |
| Items | 398 of 5,272 | 8% |

The WG-only rows are mostly naming and structure differences. The real WG-only content is:
- the **44 Runesmith runes** (Impossible Magic). Foundry 8.7.2 has no item for them; I grepped for "Atryl"/"Feikris".
- subclass options that WG stores as feats (114).
- a few books Foundry lacks: Pathfinder Comics items (56), PFS "extras", and some AP 189/196/197 entries.

### 1.2 Per-book view (character-relevant entries; F∈W = Foundry entries whose name exists in WG)

| Book | Foundry | Foundry in WG | WG | Comment |
|---|---|---|---|---|
| Player Core | 1,987 | 1,893 | 2,150 | Both complete. |
| Player Core 2 | 1,744 | 1,584 | 1,990 | Both complete. |
| Impossible Magic | 1,131 | 1,075 | 1,291 | Both. |
| Treasure Vault (Remastered) | 1,148 | 1,020 | 1,161 | Both. |
| GM Core | 780 | 598 | 744 | |
| Guns & Gears | 734 | 637 | 772 | |
| Battlecry! | 614 | 553 | 676 | |
| War of Immortals | 545 | 458 | 586 | |
| Rage of Elements | 504 | 466 | 532 | |
| Howl of the Wild | 491 | 458 | 479 | |
| Tian Xia Character Guide | 458 | 401 | 425 | |
| **Feybound** | 252 | 82 | **67** | WG partial. |
| **LO Cheliax, Infernal Inheritance** | 235 | 94 | **72** | WG partial. |
| **LO Hellfire Dispatches** | 163 | 23 | **14** | WG mostly missing. |
| **LO High Seas** | 98 | 11 | **12** | WG mostly missing. |
| **#222 Hellbreakers** | 60 | 1 | ~7 | WG missing. |
| **#225 Vaultlines** | 39 | 0 | 0 | WG missing. |
| **Season of Ghosts HC compilation** | 107 | — | 10 | WG partial. |
| #218 Titanbane / #208 / #223 | 30 / 31 / 29 | 7 / 5 / 15 | 4 / 5 / 8 | WG partial. |

**Which is more current: Foundry.** The newest Paizo releases are complete in Foundry and missing or partial in WG. Several WG sources are explicitly labelled "(in progress)".

---

## 2. How mechanics are encoded

### 2.1 Share of entries with machine-readable mechanics

Foundry = non-empty `system.rules`, or a non-empty `system.subfeatures.{proficiencies,senses,languages,keyOptions}`. WG = non-empty `operations`. Remaster/valid, selectable entries only.

| Category | Foundry | WG | Notes |
|---|---|---|---|
| Ancestry | 9/38 rules, but 100% structured (`hp`, `size`, `speed`, `boosts`, `flaws`, `languages`, `vision`) | 55/55 (100%) ops | Equivalent coverage. |
| Background | 70/269 rules, but 100% structured (`boosts`, `trainedSkills` incl. lore, `items` = granted feat) | 478/479 ops | Equivalent coverage. |
| Class | 7/29 rules, but 100% structured (`keyAbility`, `hp`, ranks, five `*FeatLevels` arrays, `items`{level, uuid}) | 29/29 ops, plus 483 slot-placeholder class features | Equivalent coverage. |
| Class features | 659/816 (81%) | 1,091/1,163 (94%) | |
| Heritage | 211/239 (88%) | 317/362 (88%) | |
| Versatile heritage | 11/12 | 0/21 | WG has the lineage feats instead. |
| Ancestry feats | 636/1,088 (58%) | 839/1,576 (53%) | |
| Class feats | 583/1,795 (32%) | 426/2,036 (21%) | |
| Archetype feats | 669/1,762 (38%) | 924/2,404 (38%) | |
| Skill feats | 57/193 (30%) | 73/225 (32%) | |
| General feats | 20/34 (59%) | 26/48 (54%) | |
| Weapons | 249/762 rules, but 100% structured damage, group, category, runes | 131/882 ops; meta_data carries Foundry-identical damage, runes, group, category | |
| Armour | 62/181 rules, 100% structured AC, dexCap, etc. | 49/194 ops; meta_data has `ac_bonus`, `dex_cap`, … | |
| Spells | ~1% rules; structured damage 436, heightening 502, defense 631, area 380 | 0% ops; structured damage 0; `heightened.data` 201 (copied from Foundry); defense 624; area 459 (string) | Foundry clearly better. |
| Conditions | 19/43 rules | Not data; hard-coded | |

**Matched pairs (same name and same broad type) — which side encodes something:**

| Pair type | n | Both | Foundry only | WG only | Neither |
|---|---|---|---|---|---|
| Class features | 475 | 370 | 30 | 42 | 33 |
| Ancestry feats | 1,003 | 472 | 124 | 66 | 341 |
| Class feats | 2,019 | 192 | 485 | 211 | 1,131 |
| Archetype feats | 1,490 | 402 | 178 | 184 | 726 |
| Heritages | 234 | 194 | 14 | 12 | 14 |
| Weapons | 634 | 74 | 130 | 25 | 405 |

**Proficiency progression in class features.** Among the 159 matched class features whose text says "proficiency rank … increases to X" or "you become an expert/master/legendary in":
- Foundry encodes the rank change in 156/159 via `subfeatures.proficiencies`.
- WG encodes it in 156/159 via `adjValue` to T/E/M/L.
- Both miss Eidolon Defensive Expertise/Mastery and Eidolon Unarmed Expertise.

Caveat: if you only look at `rules`, Foundry seems to encode just 17/159. The rank ups live in `system.subfeatures`, which a converter must read.

### 2.2 Side-by-side sample

**Method.** I took a random sample (seed 20261217) of 32 entries from 1,017 candidates. A candidate had to be:
- present in both datasets with a unique name;
- passive (Foundry `actionType: passive`) or a class feature or heritage;
- written with stat-affecting text (bonus, proficiency, HP, speed, senses, resistance).

The full dump is in `/tmp/cmp_data/sample.txt`.

| # | Entry | Foundry | WG | Better |
|---|---|---|---|---|
| 1 | Expert Kinetic Control | `subfeatures`: kineticist rank 2 | injectText only | F |
| 2 | Natural Ambassador | nothing | +1 circ. Diplomacy with rider | WG |
| 3 | Wilderness Born | predicated FlatModifier (terrain, actions) | bonus with text rider, plus note | tie (F more precise) |
| 4 | Ancestral Suspicion | predicated saves + perception + crit-success note | +2 circ. on 3 saves + perception, with riders | tie |
| 5 | Eidolon Unarmed Expertise | — | — | neither |
| 6 | Guarded Movement | toggle + AC | AC with rider | tie |
| 7 | Medium's Awareness | level-scaled formula, predicated | level conditionals | tie |
| 8 | Harmlessly Cute | initiative +1 when using Deception, plus feat grant | feat grant, but **bonus on Deception skill (wrong stat)** | F |
| 9 | Bugbear Lore | ranks + grants Additional Lore (lore not bound) | ranks + Additional Lore with `grantedLore: Bugbear` | WG |
| 10 | Born of Elements | cantrip ChoiceSet + bonus | spell select + bonus | tie |
| 11 | Warshard Warrior Ded. | GrantItem | 2× giveAbilityBlock | tie |
| 12 | Earthbond | predicated Fort/Ref **DC** | save bonus with rider | tie (F more precise) |
| 13 | Incredible Initiative | `initiative` selector | PERCEPTION + rider "to initiative" | F |
| 14 | Runic Expertise | `subfeatures` class DC expert | — | F |
| 15 | Death Speaker | predicated | rider | tie |
| 16 | Greater Unassailable Soul | rank 4 + AdjustDegreeOfSuccess | rank L + 2 text notes | tie |
| 17 | Respite of a Thousand Roofs | Crafting + feat, **missing Cooking Lore** | complete | WG |
| 18 | Resolute Faith | rank 3 + degree adj | rank M + note | tie |
| 19 | Elemental Shape | Resistance (predicated) + form list | — | F |
| 20 | Cadre | — | — | neither |
| 21 | Mental Balm | amp toggle + ItemAlteration | — | F |
| 22 | Stealthy Companion | — | — | neither |
| 23 | Dream Magic | spellcasting rank only | spell choice only | tie (both partial) |
| 24 | Keen Nose | Sense + predicated bonus | sense block + rider | tie |
| 25 | Wandering Chef Ded. | rank + grants + SpecialResource + CraftingAbility | rank + text | F |
| 26 | Thaumaturgic Mastery | class DC rank, **missing skill increase** | rank + skill-increase choice | WG |
| 27 | Deathless Servant | AC/damage scaled by wounded | — | F |
| 28 | Herbalist Ded. | rank + CraftingAbility + grant | rank + grant | F (slightly) |
| 29 | Alchemist Ded. | ranks (Crafting, bombs, class DC) + vials + crafting + grants | ranks + grant | F (slightly) |
| 30 | Third Path to Perfection | ChoiceSet + rank + degree adj + note | select + rank + notes | tie |
| 31 | Muscular Exoskeleton | predicated + AdjustModifier | — | F |
| 32 | Deific Mastery | class DC rank | class DC rank | tie |

**Tally: Foundry better 11, WG better 4, tie 14, neither 3.**

- **Static sheet numbers** (ranks, lore, permanent bonuses) are close to even. Foundry wins #1, #8, #13 and #14; WG wins #9, #17 and #26.
- **Conditional and combat automation** clearly favours Foundry. Its predicates, toggles and formulas can be evaluated by a machine. WG puts a number plus free text in a "rider": 1,601 of WG's 2,271 `addBonusToValue` ops are numeric+text riders, which WG displays but does not total.
- **Both datasets have real errors and omissions.** Examples: WG puts Harmlessly Cute's bonus on Deception instead of initiative; Foundry drops Cooking Lore and Thaumaturgic Mastery's skill increase.
- **Neither is complete.** About 56% of matched class feats have no mechanics on either side; many of these are activated abilities that need none.

### 2.3 Structural comparison

**Classes**
- **Foundry:** key-attribute choices (`keyAbility.value: ["dex","str"]`); starting HP and ranks; the five feat/skill-increase level arrays (`classFeatLevels` etc.); `items` map {name, level, uuid} granting class features by level. Later proficiency changes are in each class feature's `subfeatures.proficiencies`.
- **WG:** `operations` with `adjValue` ranks and a `select` for the key attribute, which also sets the attribute for `CLASS_DC`. The feat-slot schedule is a set of class-feature rows such as "Fighter Feat" (L1, 2, 4, …) and "Skill Feat", each holding a FILTERED `select`. 483 such rows are valid; 15 at level 20 have no max-level filter, which is harmless. Class features link to the class by trait and level.
- **Verdict:** both are complete. Foundry's arrays are easier to consume.

**Ancestries**
- Field agreement across 55 matched ancestries: HP 54, size 52, speed 54, boosts 54, flaws 54.
- The disagreements were representational. For example, WG encodes Awakened Animal size/HP inside options. WG's Sarangay uses a heritage `conditional` (the Full Moon Sarangay boost swap) that is *more* complete than Foundry's base fields. I checked Foundry's Sarangay base boosts against AoN: they are correct.

**Weapons** (617 matched)
- Agreement: dice 609, die 586, damageType 573, category 607, group 597, price 604, level 614, potency rune 611.
- Trait agreement is only 355, mostly because of naming (`thrown-20` vs `thrown-20-ft`).
- WG uses the *same field names* as Foundry (`damage{dice,die,damageType}`, `runes{potency,striking,property}`, `material{type,grade}`, `base_item`, `category`, `group`). This shows the data was imported from Foundry. WG has a few typos (e.g. "bludeoning") and a few fixes.

**Armour** (152 matched)
- Agreement: AC 150, dexCap 149, strength 148, check penalty 150, speed penalty 148.
- Category agreement is 127; the gap is naming (`unarmored` vs `unarmored_defense`).

**Prerequisites:** free text in both datasets. Foundry has 4,024 feats with prerequisites, as `[{value}]`; WG has 4,048, as `varchar[]`. WG has a heuristic text detector (`prereq-detection.tsx`, GPL code).

**Archetypes**
- **WG:** a structured `archetype` table with `dedication_feat_id` (238/240), plus a `class_archetype` table with `feature_adjustments` (18).
- **Foundry:** 271 HTML journal pages with no source metadata; class archetypes are only feats plus text.
- WG is better here.

---

## 3. Parseability / conversion effort

**WG**
- pg_dump COPY text format to JSON took **77 lines of Python**. It handles `\N`, backslash escapes, postgres array literals (including `json[]`), and types taken from `schema.sql`.
- All 27,495 rows parsed with zero errors in seconds; I did not need a Postgres server. Content tables: ability_block 14,942; item 7,182; spell 2,735; trait 1,278; creature 1,591; background 656; …
- **Text:** Markdown with custom links (`[Text](link_trait_1437)`: 29.6k trait, 18.9k action, 8k item, 7.9k spell, 5.1k feat links), `<abbr cost="ONE-ACTION">` action glyphs (3.8k rows), and 28 leftover Foundry enrichers.
- **Cross-references** are integer DB ids. Traits are id arrays and need a join; ops use `abilityBlockId`, `spellId`, etc.
- **Integrity is very good.** Op references: 30/3,610 ability-block and 15/399 item references dangle. Description links: 346 of about 70k dangle.
- **Mechanics:** 17 op types and 367 variables. The semantics are documented in `docs/guides/operations.mdx`, but WG's GPL TypeScript engine is the reference implementation.

**Foundry**
- Already one JSON per entry. However:
  - **67%** of 17,204 character-item descriptions contain enrichers: `@UUID` 10,240; `@Check` 2,230; `@Damage` 1,694; `@Template` 924; `[[/act]]` 422; `[[/r]]` 380; `@Embed` 82.
  - Rules contain **PF2E.\* i18n keys** in 1,722 items. Resolving them needs `static/lang/en.json` (572 KB) + `re-en.json` (744 KB) + `action-en.json`.
  - **Formula and templating strings** (`@actor.level`, `ternary(...)`, `{item|flags...}`) appear in 1,924 items.
  - **Predicates** appear on 5,860 of 11,299 rules.
  - Rules touch 264 distinct ActiveEffectLike data paths and 169 modifier selectors, all tied to Foundry's actor model.
- UUIDs are name-based (`Compendium.pf2e.feats-srd.Item.Shameless Request`) and use pack aliases from `system.pf2e.json` (`feats-srd`→`feats`, `classfeatures`→`class-features`, `actionspf2e`→`actions`, …). Only 17 of 1,095 GrantItem references failed to resolve by name.
- 36 distinct RE keys. A builder realistically needs: FlatModifier, ActiveEffectLike (rank and speed paths), GrantItem, ChoiceSet, BaseSpeed, Sense, Resistance/Weakness/Immunity, MartialProficiency, AdjustDegreeOfSuccess (as a note), Note, RollOption (toggles), Strike, CreatureSize, DexterityModifierCap, CraftingAbility/SpecialResource (display only). The rest can be shown as text.

**Verdict on effort**
- **Text and import:** WG is a little cheaper (Markdown versus HTML with enrichers). Even so, Foundry's enrichers are a regular grammar, roughly 200–400 lines to convert into our own link and inline-roll markup.
- **Mechanics:** WG ops are easier to execute. Foundry REs are richer and need a translator for the subset above, roughly a few thousand lines including predicates and formulas.
- **The trade-off:** the Foundry translator is a one-time cost, and it buys the more current, more permissively licensed and better-versioned upstream.

---

## 4. Provenance and licensing

### 4.1 WG content is substantially derived from Foundry

- The schema column `content_source.foundry_id` maps WG books to Foundry publication titles.
- The admin importer `frontend/src/process/upload/content-upload.ts` + `foundry-utils.ts` uploads Foundry JSON files. It includes `stripFoundryLinking` for `@Damage`/`@Check`/`@UUID`, and has a `REQUIRE_REMASTER` flag. It also calls an OpenAI-based `classifySkillForAction`.
- WG rows carry Foundry rule blobs in `meta_data.foundry.rules`: 3,295 ability blocks, 2,518 items and 996 spells have a non-empty `meta_data.foundry` object.
  - 6,415 of these rows have a same-name Foundry entry. **5,274 are byte-identical** to a current Foundry `rules` array, and 689 of those are non-empty.
  - 97 ability-block rows and 8 item rows contain Foundry `ChoiceSet` JSON there. These are the "Foundry-style ChoiceSet JSON" reported earlier. They sit in `meta_data`, *not* in `operations`: 0 rows embed Foundry RE or UUID JSON in `operations`.
- 73 rows (Starfinder Tech Core) record full Foundry provenance `{id, path: "packs/sf2e/...", sha256, revision, publication}`.
- The dump contains 233 `Compendium.pf2e.*` references and 33 `systems/pf2e/icons/...` paths.
- Item `meta_data` uses Foundry's schema and values (§2.3).
- WG's own docs warn not to "assume every Foundry record reflects the latest printing" (`docs/guides/content-data.mdx`). WG verifies against AoN: 10,381 ability blocks carry `meta_data.source.url` pointing to AoN.
- What *is* WG's own work: the `operations` (hand-written for the WG engine), the Markdown text conversion, and the table structure (archetypes, class archetypes, slot placeholders).

### 4.2 Licences as stated in the repos

**Foundry pf2e**
- The `LICENSE` file is **Apache-2.0**.
- README: "All HTML, CSS and Javascript in this project is licensed under the Apache License v2." Pathfinder content is used "with permission granted by the license agreement between Paizo Inc and Foundry Gaming LLC". "Game system information and mechanics are licensed under the Open Game License." Similar projects are pointed to Paizo's Community Use Policy (CUP).
- The licence of the pack JSON itself (the volunteer-written rule encodings) is **not explicitly stated**. The most natural reading is that the repository's Apache-2.0 covers the project's own contributions, while Paizo text stays under Paizo's terms.
- Items carry `publication.license` ("ORC" or "OGL").

**WG**
- The repository `LICENSE.txt` is **GPL-3.0**. There is **no separate data or content licence**, and `data/data.sql` is committed inside that GPL repository.
- The homebrew publish dialog makes users agree that content "is published under the ORC license and complies with Paizo's Community Use Policy."
- There is no CUP notice in the repo README.

**PF2e Legacy Content module:** ships an `Open Gaming License.txt` and no other licence file.

### 4.3 What this means for an MIT-licensed app (not legal advice)

- **App code under MIT:** fine in both cases, as long as we don't copy WG's TypeScript engine, which is GPL-3.0. Reimplementing a design from documentation or ideas is not copying code.
- **Shipping Foundry-derived data:**
  - Paizo rules text stays under **ORC** (Remaster) or **OGL 1.0a** (legacy), with the required notices.
  - Setting-specific material (Lost Omens/AP names, deities, etc.) is Paizo Reserved Material. It needs the **CUP**, which means the app must be free, with the CUP notice.
  - The volunteer-authored encodings would most plausibly fall under Apache-2.0. Apache-2.0 is MIT-compatible; keep attribution and NOTICE.
  - Foundry's Paizo partnership licence does **not** pass to us, so we rely on ORC + CUP directly. That is fine for a free fan tool.
- **Shipping WG-derived data:**
  - The WG-authored operations most plausibly carry **GPL-3.0**, because they are in a GPL repo with no other licence, on top of the same ORC/OGL/CUP layer.
  - Bundling them with an MIT app could arguably be "mere aggregation" if they ship as a separate data file. It is still a copyleft entanglement, and WG's data is itself partly derived from Foundry.
  - If WG data is wanted, ask the WG maintainers for a permissive data grant first.
- Either way, put the data in a **separately licensed content package** (e.g. `content/LICENSE-CONTENT.md` listing ORC, OGL, CUP and upstream attribution), separate from the MIT code.

---

## 5. Updates over time

**Foundry**
- 29 tagged `pf2e-X.Y.Z` releases from 2026-01 to 2026-11-27, about one every 1–3 weeks. Recent tags: 8.1.2 (05-08), 8.2.0 (06-02), 8.3.0 (07-06), 8.4.0 (07-31), 8.4.1 (08-16), 8.5.0 (09-02), 8.5.1 (09-15), 8.6.0 (10-07), 8.6.1 (10-11), 8.7.0 (11-04), 8.7.1 (11-16), 8.7.2 (11-27).
- Default-branch commits ran at about 135–225 per month through 2026. Every CHANGELOG release has a "Data Updates" section.
- New books appear within weeks: Hellfire Dispatches, High Seas and APs #222–#225 are already in.
- A clean consumption path exists: pin a release tag, or sparse-clone `packs/pf2e` on a tag.

**WG**
- `data/data.sql` is refreshed by CI ("[no ci] Update Schema"). 404 commits since 2025-01-02 touch it.
- Monthly counts: 2025-12: 62; 2026-01: 45; Feb–Jun 2026 almost none (14 in June); Jul: 10; Aug: 23; Sep: 10; Oct: 5; Nov: 5; Dec: 3.
- Recent weekly diffs are small, 20–70 lines (e.g. 2026-12-16: +39/−23).
- About 17k rows have `updated_at` in 2026-08, which looks like a bulk migration.
- New-book ingestion lags (§1.2). There are no versioned data releases; the data is whatever `main` holds.

---

## 6. Optional pre-Remaster (legacy) module

**Foundry route: the PF2e Legacy Content module** (github.com/dogstarrb/pf2e-legacy-content)
- A snapshot from before system 5.9, with automation as it was then.
- Pack counts: feats 4,238 (1,281 with rules), equipment 4,563, spells 1,520, class features 553, classes 23, ancestries 36, heritages 230, backgrounds 389, deities 275, actions 361, plus effects and bestiaries.
- The schema is nearly identical to the current one: same keys, plus `_migration`, and `publication` with `remaster:false`. **The same converter works**, with dedupe against base packs because the module also copies items that were later remastered.
- Updates are minimal; the last commit was 2025-09-03. Licence: an OGL text file.
- **Base Foundry packs** also keep never-reprinted legacy content (`remaster:false`). Examples: 231 Core Rulebook items, the LO Ancestry Guide, Book of the Dead.

**WG route**
- 2,173 PF rows are explicitly "(legacy)" or deprecated (feats 1,017, items 410, spells 353, class features 249, …), including 8 legacy classes (Barbarian, Sorcerer, Monk, Alchemist, Champion, Swashbuckler, Investigator, Oracle).
- The "Core Backports" group (CRB, APG, SoM, GMG, BotD, Bestiaries) holds 2,760 rows.
- Coverage is **incomplete and inconsistent**. There are no legacy Wizard/Cleric/Bard/etc., no Magic Missile, and no legacy wizard schools.

**Verdict:** a legacy module is easy with Foundry (same adapter plus dedupe) and awkward with WG.

---

## 7. Practical recommendations for the build

1. **Importer.** A build-time tool reads a pinned Foundry release (`packs/pf2e/{ancestries,heritages,backgrounds,classes,class-features,feats,spells,equipment,conditions,actions,deities,familiar-abilities}` + `journals/archetypes`). It then:
   - filters by `publication.remaster` and `publication.title`;
   - resolves i18n keys and pack aliases;
   - turns enrichers into our own link and inline-roll markup;
   - emits our internal JSON, with a source-attribution field.
2. **Mechanics.**
   - Translate the builder-relevant REs, plus `subfeatures.proficiencies`/`senses`/`languages`, into our own operation model. Model it on WG: a variable store, typed bonuses, select/choice and conditional, but **with machine-readable predicates** instead of free-text riders.
   - Keep untranslated REs as raw passthrough, so a later version can support them.
   - Homebrew uses the same internal format.
3. **QA.** A dev-only script diffs our converted data against the WG dump (as in `/tmp/cmp_scripts`). It flags missing proficiency, lore or skill grants and entries absent upstream (e.g. runesmith runes). Fixes are written by hand from the rules text; WG rows are not copied.
4. **Gaps to fill by hand or via homebrew-style patches:**
   - Runesmith runes (44).
   - Structured archetype → dedication links (derive from feats with the `dedication` trait plus the archetype trait).
   - Class-archetype feature swaps.
   - Spell structured damage is fine in Foundry, so no work is needed there.
5. **Legacy.** Optional pack from the Legacy Content module through the same pipeline.
6. **Licensing.** MIT for code. A separate content licence file covering ORC + OGL notices, the Paizo CUP notice, and Apache-2.0 attribution to the Foundry pf2e project. Don't bundle WG data unless its maintainers grant permission.
