# Rules/Calculation Engine & Overall Tech Design for a Custom PF2e (Remastered) Character Builder

Method note: I shallow-cloned `foundryvtt/pf2e` (commit `b81a14a9`, 2026-12-16) and `wanderers-guide/wanderers-guide` (commit `84abdf14`, 2026-12-16) into `/tmp/engine/` and read the source. I did not run any of their code. File links below are pinned to those commits:
- FVTT = `https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/`
- WG = `https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/`

Line numbers refer to those commits. Anything marked **[Inference]** or **[Recommendation]** is my own judgment, not a sourced fact. Per the user's later instruction, Obsidian integration is low priority and gets only a brief note in §5.

---

## 1. Foundry VTT pf2e system rules engine: Rule Elements, predicates, modifier stacking, Statistic, data-prep order

### Takeaway
Foundry's pf2e system stores mechanics as data. Each item (feat, class, ancestry, equipment, effect) carries a `system.rules` array of JSON "Rule Elements" (REs). At data-prep time the REs emit "synthetics": modifiers, roll options, senses, IWR, strikes and so on. `Statistic`/`StatisticModifier` objects then combine these with PF2e typed-bonus stacking and filter them with a small string-set predicate language.

This is the most complete declarative PF2e model that exists, and it already encodes thousands of Remaster feats. But it is tightly bound to Foundry's Document/DataModel lifecycle and to raw actor data paths. You would port its *ideas and data*, not lift its code as a library.

### Cited Findings

**Rule Element catalogue**
- The RE registry (`src/module/rules/index.ts`) maps `key` strings to classes. Keys include:
  - ActiveEffectLike, ActorTraits, AdjustDegreeOfSuccess, AdjustModifier, AdjustStrike, Aura, BaseSpeed, BattleForm
  - ChoiceSet, CraftingAbility, CreatureSize, CriticalSpecialization, DamageAlteration, DamageDice, DexterityModifierCap
  - EphemeralEffect, FastHealing, FlatModifier, GrantItem, Immunity, ItemAlteration, LoseHitPoints, MartialProficiency
  - MultipleAttackPenalty, Note, Resistance, RollOption, RollTwice, Sense, SpecialResource, SpecialStatistic, Strike
  - SubstituteRoll, TempHP, Token*, Weakness, and others.
  - — [FVTT src/module/rules/index.ts](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/index.ts); [rule-element directory](https://github.com/foundryvtt/pf2e/tree/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element)
- Every RE shares a base schema: `key`, `label`, `slug`, `predicate`, `priority` (integer, default **100**) and `ignored`. REs are sorted by `priority` before they run. — [FVTT rule-element/base.ts L57-58](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element/base.ts); [FVTT actor/base.ts `prepareRuleElements`](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/base.ts)
- RE lifecycle hooks: `onApplyActiveEffects`, `beforePrepareData`, `afterPrepareData`, `beforeRoll`, `afterRoll`, `preUpdateActor`, `preCreate`, `onCreate`, `onDelete`, plus encounter-event hooks. — [FVTT rule-element/base.ts L390-472](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element/base.ts)
- RE string values support injection and a small expression language:
  - `resolveInjectedProperties` replaces `{actor|path}` and `{item|path}` tokens.
  - `resolveValue` evaluates `@actor.level` or `ternary(gte(@actor.level,17),3,2)`.
  - — [FVTT rule-element/base.ts L218-334](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element/base.ts)
- ActiveEffectLike (AE-like) writes straight to an actor data path.
  - Modes: `multiply`, `add`, `subtract`, `remove`, `downgrade`, `upgrade`, `override`.
  - Phases: `applyAEs`, `beforeDerived`, `afterDerived`, `beforeRoll`.
  - — [FVTT rule-element/ae-like.ts L50, L166-204](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element/ae-like.ts)

**ChoiceSet and GrantItem: how choices are resolved and persisted**
- ChoiceSet `choices` can come from:
  - an inline `{label, value}` array;
  - a data path;
  - owned items;
  - a compendium **query** with a predicate `filter` (e.g. `item:level:1`, `item:category:class`, `item:trait:{actor|system.details.class.trait}`).
- Other ChoiceSet fields: `flag`, `prompt`, `adjustName`, `actorFlag`, `rollOption`, `allowedDrops`, `allowNoSelection`, custom selections. — [FVTT choice-set/data.ts](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element/choice-set/data.ts); Natural Ambition example in `packs/pf2e/feats/ancestry/human/level-1/natural-ambition.json`
- **Persistence:** the choice is made in `preCreate`, when the item is added to the actor.
  - It is written back into the owned item's stored RE source: `this.selection = ruleSource.selection = selection.value`.
  - It is exposed as an item flag `flags.pf2e.rulesSelections.<flag>`, or on the actor if `actorFlag` is set.
  - It can optionally set a roll option.
  - So choices live *inside the owned copy of the feat*, not in a separate build log.
  - — [FVTT choice-set/rule-element.ts L197-278](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element/choice-set/rule-element.ts); [choice-set/data.ts L48-58](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element/choice-set/data.ts)
- GrantItem schema fields:
  - `uuid`: the compendium item to grant.
  - `flag`, `reevaluateOnUpdate`, `inMemoryOnly`, `allowDuplicate`.
  - `onDeleteActions`: behaviour when the granter or grantee is deleted.
  - `preselectChoices`: pre-answers the granted item's ChoiceSets, keyed by flag.
  - `nestUnderGranter`, `alterations`, `track`.
  - A grant creates a real embedded item, linked through `flags.pf2e.itemGrants` / `grantedBy`.
  - — [FVTT grant-item/schema.ts](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element/grant-item/schema.ts); [grant-item/rule-element.ts L44, L133, L182, L262](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element/grant-item/rule-element.ts)

**Real Remaster examples: how a feat's `rules` JSON drives stats**
- **Toughness** has two rules:
  - `{"key":"FlatModifier","selector":"hp","value":"@actor.level"}`
  - an AE-like `subtract` of 1 on `system.attributes.dying.recoveryDC`.
  - — `packs/pf2e/feats/general/level-1/toughness.json` in [FVTT packs](https://github.com/foundryvtt/pf2e/tree/b81a14a966c91851b909f5e479ed054e44a58656/packs/pf2e/feats)
- **Canny Acumen** has two rules:
  - a ChoiceSet over the data paths `system.saves.{fortitude|reflex|will}.rank` and `system.perception.rank`, with flag `cannyAcumen`;
  - an AE-like `upgrade` on path `{item|flags.system.rulesSelections.cannyAcumen}` with value `ternary(gte(@actor.level,17),3,2)` (expert, or master at level 17).
  - — `packs/pf2e/feats/general/level-1/canny-acumen.json`
- **Fighter Dedication** has these rules:
  - an AE-like `add` to a dedication counter;
  - a ChoiceSet for the class-DC attribute (str/dex), followed by an AE-like override of `system.proficiencies.classDCs.fighter.attribute`;
  - a ChoiceSet for a skill (acrobatics/athletics), followed by an AE-like `upgrade` of `system.skills.{item|flags.system.rulesSelections.skill}.rank`;
  - an AE-like upgrade of simple-weapon proficiency.
  - Its **prerequisites are free text** (`"Strength +2"`, `"Dexterity +2"`).
  - — `packs/pf2e/feats/archetype/fighter/fighter-dedication.json`
- Pack items carry a `publication` block, e.g. `{"license":"ORC","remaster":true,"title":"Pathfinder Player Core"}`. The checkout has 6,487 feat JSON files, of which about 4,985 have `"remaster": true` (my grep count). — FVTT `packs/pf2e/feats/**`

**Predicates (roll options)**
- A predicate is an array of statements. All must be true against a Set of string "roll options"; an empty predicate is true.
- Atoms are strings, e.g. `self:trait:elf`, `item:level:1`.
- Compound operators: `and`, `or`, `nand`, `nor`, `xor`, `not`, `if/then`, `iff`.
- Binary operators: `eq`, `gt`, `gte`, `lt`, `lte`. Numeric operators match suffixes, so `{"gt":["actor:level",5]}` matches the option `actor:level:6`.
- — [FVTT system/predication.ts](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/system/predication.ts)
- The character emits numeric roll options for predicates to test, e.g. `perception:rank:N`, `attribute:<abbr>:mod:N`, `skill:<slug>:rank:N`. — [FVTT actor/character/document.ts `setNumericRollOptions`](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/character/document.ts)

**Modifier stacking and Statistic**
- `MODIFIER_TYPES` = ability, circumstance, item, potency, proficiency, status, untyped. — [FVTT actor/modifiers.ts L29-37](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/modifiers.ts)
- `applyStackingRules`:
  - only the best `ability` modifier counts (`force` can override this);
  - `untyped` modifiers always stack;
  - every other type takes only its highest bonus and its lowest penalty, tracked separately.
  - — [FVTT actor/modifiers.ts L471-512](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/modifiers.ts)
- `StatisticModifier` steps:
  1. Collects the modifiers for a slug.
  2. Tests each modifier's predicate against the roll options.
  3. Applies `AdjustModifier` adjustments, largest absolute value first.
  4. Applies stacking and sums `totalModifier`.
  - `CheckModifier` clones a statistic's modifiers for a single roll.
  - — [FVTT actor/modifiers.ts L519-661](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/modifiers.ts)
- A Statistic's DC = `10 + totalModifier`. — [FVTT system/statistic/statistic.ts L742-750](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/system/statistic/statistic.ts)

**Data-preparation order**
- `prepareBaseData` resets roll options and IWR, computes allowed boosts per level (1/5/10/15/20, plus the gradual-boost variant), and builds empty save/skill structures.
- `prepareEmbeddedDocuments` calls `prepareDataFromItems`, which:
  - runs sibling data prep and `prepareActorData` for each item;
  - calls `prepareRuleElements`, which orders items ancestry → heritage → background → class → other items → effects/conditions, flattens their REs, drops ignored ones and sorts by `priority`;
  - then runs `onApplyActiveEffects` on all REs.
- `prepareSynthetics` runs `beforePrepareData` on each RE, and later `afterPrepareData`.
- `prepareDerivedData` builds HP, attributes (`prepareBuildData`), feats, saves, skills, martial proficiencies, class DCs and strikes.
- — [FVTT actor/base.ts L813-960](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/base.ts); [FVTT actor/character/document.ts L230-600](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/character/document.ts)

**Pain points the project's own wiki documents**
- There is no master list of data paths; you explore them in the console.
- Values referenced before they are calculated are unreliable: "Once `speed.total` is calculated, it can no longer be modified". Referencing proficiency rank "will not be safe" in some AE-likes. The fix is to change phase or priority.
- Syntax traps (numbers vs strings, `@actor.level -2` vs `@actor.level-2`) break rules silently.
- Naming is inconsistent: DamageDice uses `category`, FlatModifier uses `damageCategory`.
- Advanced REs "could in theory damage actors or cause Foundry to hang".
- — [FVTT wiki: Quickstart guide for rule elements](https://github.com/foundryvtt/pf2e/wiki/Quickstart-guide-for-rule-elements)

**Licensing**
- Code: "All HTML, CSS and Javascript in this project is licensed under the Apache License v2."
- Game mechanics: OGL 1.0a, plus Paizo's Community Use Policy and a Paizo–Foundry license agreement.
- — [FVTT README](https://github.com/foundryvtt/pf2e/blob/master/README.md)
- Individual Remaster pack items are tagged `"license": "ORC"`. — FVTT pack JSON (above)

### Inferences
- **[Inference] Not extractable as a library.** Core math reads Foundry globals directly. For example, `createProficiencyModifier` reads `game.pf2e.settings.variants.pwol`. REs also extend Foundry `DataModel` and depend on the Document lifecycle (`preCreate`, embedded items, flags). Porting means rewriting the runtime around the same JSON. That is feasible because the JSON is plain data.
- **[Inference] Design flaws to avoid in a homebrew-friendly builder:**
  1. AE-like targets raw internal data paths (`system.skills.x.rank`), coupling content to one data model.
  2. Correctness depends on implicit `priority`/`phase` ordering.
  3. Choices are stored inside the owned item copy. The "build" is therefore not a clean, replayable choice log, which makes re-leveling and retraining awkward.
  4. Prerequisites are free text and are not checked.
  5. The mini expression language is string-typed and not statically validated.
- **[Inference] Worth copying:** the predicate/roll-option system, almost verbatim. It is tiny (~250 lines), serializable, expressive enough for nearly every PF2e conditional, and easy for homebrew authors to learn. Also copy typed modifiers (highest bonus / lowest penalty per type, untyped stacks) with breakdown strings, which are the right core abstraction.
- **[Inference] Most valuable reusable asset:** the Foundry pack JSON, i.e. thousands of Remaster feats with `rules`. A converter from Foundry REs to your own DSL could import most mechanics automatically. The licensing of redistributing this data (ORC/OGL per item) needs checking by whoever covers licensing.

### Gaps
- I did not read every RE schema field by field (e.g. Strike, Sense, IWR, MartialProficiency, RollOption). Only their existence, plus the base, AE-like, ChoiceSet and GrantItem schemas, is confirmed.
- I did not measure the fraction of feats with no `rules` (description only).
- The wiki page was truncated at 100k characters; later RE docs were unread.

---

## 2. Wanderer's Guide v2 "operations" system

### Takeaway
Wanderer's Guide (WG) attaches an `operations` array to every content row. Operations read and write a named, typed **variable store** of about 166 variables, such as `SKILL_ATHLETICS`, `ATTRIBUTE_STR` and `MAX_HEALTH`. Player choices are `select` operations whose answers are saved in one flat map on the character, `operation_data.selections`.

This decouples content from data layout better than Foundry's raw paths, and the build is a replayable function of (content + selections). But the engine has piled up heavy special-case logic: about 6,200 lines in `process/operations`. Creating homebrew content sources on the hosted service requires **Patreon tier 2+**, which matches the user's complaint. The code is GPL-3.0.

### Cited Findings

**Operation shape and types**
- Every operation is `{id: uuid, type, data}`.
- The zod enum of types: adjValue, addBonusToValue, setValue, createValue, bindValue, giveAbilityBlock, removeAbilityBlock, giveLanguage, removeLanguage, conditional, select, giveSpell, removeSpell, giveItem, giveTrait, giveSpellSlot, injectSelectOption, injectText, sendNotification, defineCastingSource.
- — [WG frontend/src/schemas/operations.ts](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/frontend/src/schemas/operations.ts); [WG docs/guides/operations.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/operations.mdx)

**Variables**
- Variable types: `num`, `str`, `bool`, `prof`, `attr`, `list-str`. About 166 variables are defined in `variable-manager.ts`.
- The docs warn: "The engine fails silently on unknown variable names."
- — [WG operations.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/operations.mdx)
- A proficiency variable stores rank letter, increases and linked attribute, e.g. `SAVE_FORT: newVariable('prof','SAVE_FORT',{value:'U',increases:0,attribute:'ATTRIBUTE_CON'})`. `AC_BONUS` is a `num`. — [WG process/variables/variable-manager.ts L60-215](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/frontend/src/process/variables/variable-manager.ts)

**Value operations**
- `adjValue` behaves by variable type:
  - `num`: additive.
  - `attr`: +1 boost or -1 flaw; "boosts at +4 or higher follow the partial-boost rules".
  - `prof`: steps the rank U→T→E→M→L. Numeric increases respect level caps (master from 7, legendary from 15).
  - `list-str`: appends, e.g. `"fire, 5"` for resistances.
  - — [WG operations.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/operations.mdx)
- `addBonusToValue` is a typed bonus (`item`/`status`/`circumstance`/`""`) under PF2e stacking: "the highest bonus and worst penalty of each type apply separately; untyped modifiers add together". With `value:null` plus `text`, it attaches a non-numeric rider note to a stat.
- `setValue` is last-write-wins.
- `bindValue` links one variable to another, e.g. class DC follows a casting attribute.
- — [WG operations.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/operations.mdx)

**Conditionals and choices**
- `conditional`: a list of conditions (variable, operator, value) combined with AND, plus `trueOperations` and `falseOperations`. Operators: INCLUDES, NOT_INCLUDES, EQUALS, …, GTE, LTE. OR needs nesting, so this is less expressive than Foundry predicates. — same
- `select` has two modes:
  - **PREDEFINED**: inline custom options, each carrying its own operations.
  - **FILTERED**: a content query, e.g. ABILITY_BLOCK with level min/max, `abilityBlockType: feat`, traits `["wizard"]`.
  - Option types: CUSTOM, ABILITY_BLOCK, SPELL, LANGUAGE, TRAIT, ADJ_VALUE.
  - "The chosen option id is recorded on `character.operation_data.selections`, keyed by the select operation's id." — same
- The character schema has `operation_data: {selections?: Record<string,string>, notes?: Record<string,string>, daily_preparation?: uuid}`. — [WG frontend/src/schemas/content.ts L908-913](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/frontend/src/schemas/content.ts)
- `injectSelectOption` lets an archetype or feat add options to another row's `select` without editing that row. `injectText` appends conditional prose to another row. — [WG operations.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/operations.mdx)
- Selections are keyed by operation UUID. WG had to add `selectionAliases` so that Lore choices survive branches being restructured. — same

**Engine runtime**
- Grant cycles are detected and fail the calculation.
- Limits: nesting depth 64; 100,000 operations; 200,000 retained effects.
- Calculation runs in a Web Worker (`operations.worker.ts`).
- Removal is handled by replay/reconstruction.
- — [WG operations.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/operations.mdx); [WG frontend/src/process/operations/](https://github.com/wanderers-guide/wanderers-guide/tree/84abdf148aa97f5c42105e2a6b147f15f20e4e66/frontend/src/process/operations)
- The docs describe many PF2e special cases baked into engine code, e.g. skill increases resolve "in earned-level order", language-override semantics, and qualified list checks. `process/operations/*.ts` totals about 6,199 lines (my `wc -l`). — same

**Prerequisites**
- Prerequisites are free-text strings. `meetsPrerequisites` parses them heuristically (`checkForSpecificText`, `checkForProf`, …) into FULLY / PARTIALLY / UNKNOWN / NOT. — [WG process/variables/prereq-detection.tsx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/frontend/src/process/variables/prereq-detection.tsx)

**Content model and homebrew**
- Tables: `trait`, `ability_block` (feats, actions, class features, heritages, senses…), `spell`, `item`, `ancestry`, `versatile_heritage`, `class`, `class_archetype`, `archetype`, `background`, `creature`, `language`, `content_source`. — [WG docs/guides/content-data.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/content-data.mdx)
- "Every content row has a `content_source_id`". Sources are owned by a user, or are `null` for official Paizo sources. Homebrew is just another content_source, toggled per character via `content_sources.enabled`. Each entity gets a `uuid` hashed from name + type + level + source. — same
- "Creating a new homebrew content source requires Patreon tier 2+." — [WG docs/api-reference/content/create-content-source.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/api-reference/content/create-content-source.mdx)

**Stack and license**
- Stack: React 19, Vite, strict TypeScript, Mantine, Jotai, React Query, Supabase (Postgres/Auth/Storage), Deno edge functions. — [WG AGENTS.md](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/AGENTS.md)
- The repo includes docker-compose and a `data/data.sql` dump (~57 MB). — WG `data/` directory
- License: GNU GPL v3. — [WG LICENSE.txt](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/LICENSE.txt)

### Inferences
- **[Inference] Comparison:**

| Aspect | Foundry REs | WG operations |
|---|---|---|
| Effect targets | Raw data paths + selector slugs | Named, typed variables (stable API) |
| Conditionals | Rich predicates (and/or/not/nor/xor/gte…) over roll options | AND-only condition lists; nest for OR |
| Choices | ChoiceSet; selection stored inside owned item copy | `select`; answers in one flat `selections` map keyed by op UUID → replayable |
| Situational modifiers | First-class (predicate per modifier, evaluated at roll time) | Mostly display text (`addBonusToValue` + `text`) |
| Ordering | `priority` + `phase` (fragile, author-visible) | Passes / deferred ops / bindings (complex, engine-internal) |
| Prereqs | Free text | Free text + heuristic parser |
| Content volume | Thousands of Remaster feats encoded | Full catalogue (DB dump in repo) |
| Code license | Apache-2.0 | GPL-3.0 |

- **[Inference] Best hybrid:**
  - From WG, take the *named stat/variable API* and the *flat choice log*. Key the log by stable, content-relative IDs rather than random UUIDs.
  - From Foundry, take the *predicate language* and *typed, predicated modifiers*.
- **[Inference] Forking WG:** legally possible (GPL-3), and self-hosting via Docker removes the Patreon gate. But it is a large multi-user Supabase stack, heavy for a personal, local-first app. Modifying it means inheriting ~6k lines of operation-engine special cases.

### Gaps
- I did not read the full evaluation order in `operation-runner.ts`, only its documentation.
- Whether WG's `data/data.sql` content dump may be redistributed is unverified (a licensing question).

---

## 3. Pathbuilder's approach

### Takeaway
Pathbuilder 2e is closed source, and I found no public documentation of its custom-pack schema or its internal rules model. Evidence shows that custom packs are JSON files, which third parties generate and import, with list keys per content type (e.g. `listCustomScrolls`, `listCustomEquipment`).

### Cited Findings
- A community tool generates Pathbuilder 2e custom-pack JSON for scrolls and wands from AoN Remaster data, using `listCustomScrolls` and `listCustomEquipment`. — [search-result summary of codeberg.org/kimmitk/pathbuilder-scrolls-generator](https://codeberg.org/kimmitk/pathbuilder-scrolls-generator) (a direct fetch returned 404, so this is unverified)
- Third-party publishers ship `.json` files for import into Pathbuilder. — [Demiplane forum](https://forums.demiplane.com/t/pathbuilder-json-import-for-3rd-party-conetent/3293) (search snippet only)
- Pathbuilder exports character JSON, which community Foundry modules such as Pathmuncher import. — [Pathmuncher](https://foundryvtt.com/packages/pathmuncher) (search snippet)

### Inferences
- **[Inference]** Pathbuilder's character-export JSON is a de facto interchange format. An importer for it, and possibly for Foundry actor JSON, would help migrate existing characters and provide golden test cases.

### Gaps
- Unknown: the custom-feat schema, which mechanics Pathbuilder custom feats can express, and whether custom packs are paywalled. No primary documentation was found.

---

## 4. PF2e core math to compute, and code vs data

### Takeaway
Write the stable "chassis" math as hand-written, unit-tested code; it is a few hundred lines:
- proficiency;
- attribute boosts, including partial boosts;
- HP;
- AC, saves, Perception, skills and DCs;
- Strikes;
- Bulk;
- typed-bonus stacking;
- the ABP and PWoL variants.

Keep per-class and per-ancestry *numbers* (HP, initial proficiencies, feat levels, skill-increase levels) and all feat and item effects as data. The Foundry code is a good executable reference for each formula.

### Cited Findings
- **Proficiency.** Base bonus by rank is `[0, 2, 4, 6, 8]` (untrained → legendary), plus level when rank > 0 (`addLevel ??= rank > 0`). Under Proficiency Without Level (PWoL), no level is added and the base bonuses become user-configurable settings. — [FVTT actor/modifiers.ts L389-410](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/modifiers.ts); [FVTT system/settings/variant-rules.ts L116-164](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/system/settings/variant-rules.ts)
- **Attribute boosts.** Sections: ancestry, background, class (key attribute), level 1 (four free boosts), then levels 5/10/15/20.
  - Each boost adds +1, or **+0.5 if the modifier is already ≥ +4**. The value is stored fractionally and then truncated, which implements the partial boost.
  - Ancestry flaws subtract 1. The modifier is clamped to [-5, 10].
  - Code: `ability.mod += ability.mod >= 4 ? 0.5 : 1` … `attribute.base = Math.trunc(attribute.mod)`.
  - A gradual-boost variant spreads the four boosts across levels.
  - — [FVTT actor/character/document.ts L260-280, L642-685](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/character/document.ts)
- **Partial-boost rule text.** A boost to a modifier already at +4 or higher marks a partial boost; two partial boosts raise the modifier by 1. No modifier may exceed +4 at 1st level. — [Paizo forum quoting Core Preview](https://paizo.com/threads/rzs43um7); [unofficial OPF Core preview guide](https://doughahn.github.io/unofficial-opf-guides/second-edition/core-preview) (secondary sources; the primary AoN page was not retrieved)
- **Known erratum.** Player Core p.91 lists the class key-attribute boost as +2; the intended value is +1. — [Paizo forum](https://paizo.com/threads/rzs43x23) (secondary)
- **HP** = ancestry HP + (class HP + Con mod) × level. The code computes Con HP as `con.mod * Math.max(level,1)`. Feats add `hp` (flat) or `hp-per-level` (× level) modifiers. — [FVTT actor/character/document.ts L535-575](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/character/document.ts)
- **Class data holds the per-class numbers.** Fighter example:
  - `hp: 10`;
  - keyAbility `[dex, str]`;
  - ancestryFeatLevels `[1,5,9,13,17]`;
  - classFeatLevels `[1,2,4,…,20]`;
  - generalFeatLevels `[3,7,11,15,19]`;
  - skillFeatLevels `[2,4,…,20]`;
  - skillIncreaseLevels `[3,5,…,19]`;
  - trainedSkills.additional 3;
  - initial attack, defense, save and perception ranks;
  - class features as items with levels.
  - — FVTT `packs/pf2e/classes/fighter.json`; [FVTT item/class/document.ts L41-44](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/item/class/document.ts)
- **Feat-slot groups:**
  - ancestry;
  - class;
  - skill (background plus class skill-feat levels);
  - general;
  - optional Free Archetype (even levels 2–20, archetype feats);
  - optional mythic.
  - The class-slot filter switches to "archetype" once a dedication is taken.
  - — [FVTT actor/character/feats/collection.ts L60-175](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/character/feats/collection.ts)
- **DC** = 10 + total modifier of the same Statistic. — [FVTT system/statistic/statistic.ts L742-750](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/system/statistic/statistic.ts)
- **AC** applies a Dex cap from worn armor plus `DexterityModifierCap` synthetics. — [FVTT actor/character/document.ts L728-745](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/character/document.ts)
- **Bulk.** Encumbered above `5 + Str`, maximum `10 + Str`, each with addends from feats. — [FVTT actor/inventory/bulk.ts L22-39](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/inventory/bulk.ts)
- **Automatic Bonus Progression (ABP):**
  - Striking dice: `level < 4 ? 0 : level < 12 ? 1 : level < 19 ? 2 : 3`.
  - Adds `potency`-typed modifiers to saves, AC, Perception and strike attacks from level tables (thresholds such as 7/13/19 and 8/14/20).
  - Strips potency, striking, resilient and property runes from items.
  - The attribute apex is applied at level ≥ 17.
  - — [FVTT actor/character/automatic-bonus-progression.ts](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/character/automatic-bonus-progression.ts); [document.ts L669-673](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/character/document.ts)
- **Strikes** combine weapon potency from runes and synthetics (best choice wins), attack and damage domains, and modifier adjustments. — [FVTT actor/character/document.ts L1250-1350](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/character/document.ts)
- **Skill increases** are level-capped (master from 7, legendary from 15) and resolve in earned-level order. — [WG operations.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/operations.mdx)
- **PWoL** is a GM-facing variant. Some tools apply -2 to untrained checks when it is enabled. — [Demiplane update notes](https://forums.demiplane.com/t/update-notes-5-24-2023/1845) (secondary)

### Inferences
- **[Recommendation] Put in engine code (the "chassis"):**
  - rank → bonus;
  - boost and partial-boost resolution, with the "max +4 at level 1" validation;
  - typed-modifier stacking with breakdowns;
  - Statistic (check and DC);
  - HP assembly;
  - AC with Dex cap and armor check penalty;
  - save, Perception, skill, class DC and spell attack/DC assembly from (rank + key attribute);
  - Strike attack and damage assembly: proficiency category, finesse/agile/ranged attribute choice, MAP, potency/striking runes, ABP;
  - Bulk and encumbrance;
  - feat-slot scheduling from class data;
  - level-capped skill increases;
  - validators (prerequisites, the dedication rule, rarity/access);
  - variant toggles: Free Archetype, ABP, PWoL, gradual boosts, dual class, ancestry paragon.
- **[Recommendation] Put in data:**
  - class, ancestry, background and heritage numbers, and feature grants by level;
  - all feat, item and spell definitions and their effects: modifiers, rank upgrades, grants, choices, senses, IWR, speeds, roll options, notes;
  - spellcasting slot tables;
  - focus-point grants;
  - archetype metadata.
  - The archetype rule ("no new dedication until two more feats from the current archetype") is a code validator driven by the data tags `dedication` and `archetype`.
- **[Inference] Spellcasting.** Prepared, spontaneous (repertoire), innate and focus casting differ structurally. Foundry and WG both model a "spellcasting entry / casting source" object (WG: `defineCastingSource` + `giveSpellSlot`). Keep slot tables as data and the casting-type logic in code.

### Gaps
- I did not retrieve primary AoN pages with the exact Remaster wording of each formula; the AoN rule IDs I tried were wrong. The formulas above come from Foundry code plus secondary sources. Verify against Player Core / GM Core.
- Not extracted in detail: spell-slot tables, full ABP tables, and Strike damage specifics (deadly/fatal, two-hand, etc.).

---

## 5. Recommended architecture & tech stack (rules engine, data model, homebrew authoring, stack)

### Takeaway
**[Recommendation]**
- Build a local-first TypeScript app around a pure, framework-agnostic rules engine: `derive(buildLog, contentIndex, variants) → Sheet`.
- All content, official and homebrew alike, lives in "source packs" of zod-validated JSON/YAML.
- Effects use a small declarative DSL: typed effects, Foundry-style predicates and explicit choice nodes.
- A character is a choice log keyed by stable content IDs.
- Ship it as a PWA (Vite + React or Svelte), optionally wrapped in Tauri for a desktop app with plain-file storage.
- Homebrew authoring gets first-class tooling: form editor, JSON Schema, live preview, and validation tests.

### Cited Findings (enablers / precedents)
- WG uses zod schemas for operations and character data. — [WG schemas/operations.ts](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/frontend/src/schemas/operations.ts); [WG schemas/content.ts](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/frontend/src/schemas/content.ts)
- WG runs calculation in a Web Worker, with cycle detection and operation limits, to stay responsive and safe against bad homebrew. — [WG operations.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/operations.mdx)
- WG treats homebrew as just another `content_source`, enabled per character. Entity UUIDs are hashed from name + type + level + source. — [WG content-data.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/content-data.mdx)
- WG's `injectSelectOption` / `injectText` show the need for homebrew to *extend* existing content (add options to a class choice) without forking it. — [WG operations.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/operations.mdx)
- Foundry's wiki lists, as major author pain points, silent failures from syntax and type mistakes and an undocumented data-path space. — [FVTT RE quickstart](https://github.com/foundryvtt/pf2e/wiki/Quickstart-guide-for-rule-elements)
- For Obsidian, low priority per the user: Obsidian's API provides `FileManager.processFrontMatter` and `registerMarkdownCodeBlockProcessor` should a plugin ever be wanted. — [Obsidian processFrontMatter](https://docs.obsidian.md/Reference/TypeScript+API/FileManager/processFrontMatter); [Obsidian Plugin API](https://docs.obsidian.md/Reference/TypeScript+API/Plugin)

### Inferences / Recommendations

**A. Content data model [Recommendation]**

*Packs*
- A **source pack** is a folder or single file with a manifest: `{id, name, version, license, kind: official|homebrew, dependsOn[]}`. It holds entities of these kinds:
  - ancestry, heritage, versatileHeritage, background, class, classFeature, subclass ("class option");
  - feat, archetype, item (weapon/armor/shield/equipment/consumable/rune), spell;
  - trait, condition, language, deity, action.
- Homebrew packs can **add** entities, **patch** entities by ID (house rules, errata), and **extend** choice lists (WG-style injection). Every entity resolves through a layered index: core → enabled packs, in user-defined order.

*Entities*
- Fields: stable namespaced `id` (`core:feat/toughness`, `hb.myhouse:feat/iron-gut`), `name`, `level`, `traits[]`, `rarity`, `source{pack,page}`, `description` (markdown), `prerequisites` (a structured predicate plus display text), `effects[]`.
- Unknown fields are tolerated so that pack versions stay forward-compatible.

*Validation*
- Use **zod** as the single source of truth. From it, derive TypeScript types, runtime validation for imported packs, and generated **JSON Schema** (e.g. via zod-to-json-schema). The JSON Schema gives VS Code / Monaco autocomplete when hand-editing homebrew.
- Validation also checks references: unknown IDs, unknown stat names, malformed predicates. Errors are surfaced instead of failing silently, avoiding both Foundry's and WG's silent-failure pain points.

**B. Effect DSL [Recommendation]** — roughly 15–25 effect kinds, all declarative:
- `modifier {target, value: Expr, type: item|status|circumstance|untyped|potency|proficiency, predicate?, label?}`
  - `target` comes from a **closed, documented catalogue** of stat selectors, never raw data paths. Examples: `hp`, `hp-per-level`, `ac`, `perception`, `save:fortitude`, `save:*`, `skill:athletics`, `skill:*`, `class-dc`, `spell-attack`, `spell-dc`, `strike-attack`, `strike-damage`, `speed:land`, `initiative`.
  - Predicate-bearing modifiers stay attached as *situational* modifiers and display with their condition ("+1 circumstance vs. fear").
- `proficiency {target, rank | upgradeTo, predicate?}` covers skills, lore, saves, perception, weapon and armor categories or groups/specific weapons, class DC, and spellcasting traditions.
- `attribute {boost|flaw, options[] | "free"}`.
- `grant {ref: entityId}` and `grant {query: Predicate, count}` (via a choice).
- `choice {id, prompt, from: inline[] | query{kind, predicate}, count, effectsPerOption}`. This merges Foundry's ChoiceSet and WG's select. `id` is local to the owning entity, so the persisted key is `ownerEntityId#choiceId`.
- `rollOption {option, toggleable?}`, which feeds predicates (e.g. stance or rage toggles).
- Further kinds: `sense`, `speed`, `iwr {resistance|weakness|immunity, type, value}`, `language`, `size`, `strike {natural/unarmed attack definition}`, `spellcasting {entryId, tradition, type, attribute, slotTable}`, `spell {entryId, spellRef, rank}`, `focusPool`, `resource`, `note {target, text, predicate}`.
- `Expr` is a tiny, safe, side-effect-free expression language: `level`, `attr.con`, `floor(level/2)`, `ternary(gte(level,17),3,2)`, `rank("skill:athletics")`. Implement it with a hand-written parser or json-logic. **No JS `eval`/user scripts.**
  - **[Inference]** Scripts hurt portability, safety and validation. Both Foundry and WG show that declarative data covers most feats, and unautomated rules fall back to `note` (as WG's `value:null` riders do).
- Predicates: port Foundry's semantics (and/or/not/nor/xor/if/iff/eq/gt/gte/lt/lte over a Set of strings). The engine generates options such as `self:level:5`, `self:trait:elf`, `feat:toughness`, `class:fighter`, `skill:athletics:rank:2`, `attribute:str:mod:4`, `variant:free-archetype`, `armor:category:heavy`.
- Prerequisites become structured predicates, e.g. `{"gte":["attribute:str:mod",2]}`, with free-text fallback marked "unchecked". This is better than both Foundry's and WG's free text.

**C. Engine design [Recommendation]**
- `derive()` is pure and deterministic, and is recomputed on every change; it is cheap. Run it in a Web Worker if needed.
- Use explicit, fixed phases rather than numeric priorities. Authors never deal with ordering.
  1. Resolve enabled packs and patches into a content index.
  2. Collect build entities (ancestry, heritage, background, class, features by level, feats in slots).
  3. Resolve grants and choices recursively, with cycle detection and depth limits (as WG does).
  4. Attributes (boosts, flaws, partial boosts).
  5. Proficiency ranks (max-wins `upgradeTo`, level-capped increases).
  6. Generate roll options.
  7. Collect modifiers and apply stacking per stat.
  8. Derived values: HP, AC, saves, skills, DCs, Strikes, spell DCs, Bulk.
  9. Validation report: unfilled choices, failed prerequisites, illegal boosts.
- Every computed number carries a **breakdown** (list of modifiers, enabled or suppressed, with source entity). This is essential for debugging homebrew, and Foundry's `breakdown` and WG's riders both do it.
- Feat slots come from class data plus variant rules: Free Archetype adds an archetype slot at even levels, plus dual class, ancestry paragon and gradual boosts. Slots are typed by predicate (e.g. class slot = `feat:category:class` + `trait:{classTrait}` OR archetype feat).

**D. Character state = choice log [Recommendation]**

```
{
  schemaVersion,
  id,
  name,
  level,
  variants: {freeArchetype, abp, pwol, gradualBoosts},
  packs: [enabled pack ids + versions],
  ancestry, heritage, background, class,                      // entity IDs
  boosts: {ancestry:[...], background:[...], class:"str", L1:[4], L5:[4], L10:[4], L15:[4], L20:[4]},
  feats: {"L1.ancestry": id, "L1.class": id, "L2.class": id, "L2.archetype": id, ...},
  skillIncreases: {"L3": "athletics", ...},
  choices: {"core:feat/canny-acumen#save": "will", "core:class/fighter#L1.skills": [...]},
  inventory: [{itemId, qty, runes, material, invested, worn, containerId}],
  spellcasting: {entries: {...}, known/prepared...},
  resources: {hpCurrent, tempHp, focus, heroPoints, conditions[]},
  notes
}
```

- **[Inference]** A choice log with content-relative keys makes several things trivial: retraining, leveling down, undo/redo, diffing, migration when content changes, and file/git storage. It also avoids both Foundry's "choice baked into item copy" problem and WG's "UUID-keyed selections orphaned by edits" problem.
- Dangling references (a pack removed, an entity renamed) should surface as validation warnings, not crashes.

**E. Homebrew authoring UX [Recommendation]**
1. **Form-based editor** generated from the zod schema: pick an effect type, pick a target from a dropdown of known selectors, then a predicate builder. This makes homebrew accessible without writing JSON.
2. **Raw JSON/YAML mode** with Monaco and JSON Schema autocomplete for power users. Round-trips with the form editor.
3. **"Clone & modify"** an official entity into a homebrew pack. Most homebrew is a variant of existing content.
4. **Live preview:** apply the entity to a chosen test character and show the stat diff with breakdowns.
5. **Pack import/export** as a single `.json`/`.zip`, so packs can be shared with a group.
6. **Validation report** per pack: schema errors, unknown references, unreachable choices.

**F. Storage [Recommendation]**
- PWA: IndexedDB (e.g. Dexie) for characters and packs, plus JSON import/export and optional File System Access API folder sync (Chromium only).
- Tauri desktop: plain JSON/YAML files in a user-chosen folder, git-friendly. SQLite is unnecessary at this scale. **[Inference]**
- Official content ships as a prebuilt, versioned JSON bundle with a client-side search index (e.g. MiniSearch or FlexSearch).

**G. Stack choice [Recommendation]**
- **Monorepo:**
  - `engine/`: pure TypeScript with zero UI dependencies, vitest unit tests and golden-character tests.
  - `content-tools/`: Foundry pack → DSL converter, validators, bundle builder.
  - `app/`: Vite + React (or Svelte) PWA.
  - Optional `desktop/`: a Tauri wrapper.
- PWA first: cross-platform, works offline, no install, easiest to develop. Add Tauri later only if plain-file storage or a native app is wanted. Tauri is preferred over Electron for bundle size; this is general knowledge, not verified in this session.
- No backend is required, so the app is free to run and there is no paywall. Sharing works via exported files, or later via optional sync such as a git repo or WebDAV.

**H. Content acquisition [Inference]**
- Write an importer from Foundry pf2e pack JSON (Apache-2.0 repo; per-item ORC/OGL license tags) into the DSL. Mappings:
  - FlatModifier → `modifier`;
  - AE-like `upgrade` on `*.rank` paths → `proficiency`;
  - ChoiceSet → `choice`;
  - GrantItem → `grant`;
  - Sense, Resistance, Weakness, Immunity, BaseSpeed → the matching effects.
- Keep unmapped REs as raw `foundryRules`, flagged "not automated".
- This yields a large Remaster catalogue on day one. Redistribution licensing must be confirmed separately.

**I. Obsidian (low priority, brief note)**
- An optional "export to Markdown" producing a sheet with YAML frontmatter (level, class, AC, HP…) is enough. A full Obsidian plugin is not recommended for now.

### Gaps
- Not benchmarked: bundle size and performance of shipping the full content catalogue client-side.
- I did not evaluate specific form-generator libraries for zod (e.g. AutoForm-style libraries).

---

## 6. Effort estimate considerations (MVP vs full)

### Takeaway
**[Inference]** The math engine is not the hard part. The hard parts are content coverage (encoding thousands of feats, spells and items) and the long tail of special cases: spellcasting variants, companions, battle forms, kineticist and inventor oddities. Reusing Foundry's encoded data through a converter is the single biggest accelerator.

### Cited Findings
- WG's operations engine alone is about 6,200 lines. Its docs record many edge-case rules (skill-increase ordering, language overrides, qualified list checks, cycle limits), which shows the complexity a full builder accumulates. — [WG process/operations](https://github.com/wanderers-guide/wanderers-guide/tree/84abdf148aa97f5c42105e2a6b147f15f20e4e66/frontend/src/process/operations); [WG operations.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/docs/guides/operations.mdx)
- Foundry has about 45 RE types and thousands of feat files. It needs dedicated code for strikes, ABP, battle forms and elemental blasts (`elemental-blast.ts`). — [FVTT rules dir](https://github.com/foundryvtt/pf2e/tree/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element); [FVTT actor/character/](https://github.com/foundryvtt/pf2e/tree/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/character)

### Inferences
- **[Inference] Minimal viable scope:**
  - Engine: attributes with partial boosts, proficiencies, HP, AC, saves, Perception, skills, class DC, typed stacking with breakdowns, feat-slot scheduling (including Free Archetype), and Strikes for standard weapons with runes.
  - Content: a Foundry → DSL importer for ancestries, heritages, backgrounds, classes, feats, items and spells (metadata), with "not automated" notes where mapping fails.
  - Homebrew: a form editor plus JSON mode with schema validation, and pack import/export.
  - Multiple characters with local storage.
  - Spellcasting simplified to a slot tracker with a spell list.
  - Order of magnitude: weeks to a couple of months for one developer.
- **[Inference] Full-featured scope adds:**
  - full spellcasting (prepared, spontaneous, innate, focus, rituals);
  - animal companions and familiars;
  - archetype dedication validation;
  - structured prerequisite checking across the catalogue;
  - all variants (ABP, PWoL, dual class, gradual boosts);
  - condition and effect toggles with situational predicates;
  - containers, Bulk and the investment limit;
  - retraining history;
  - polished homebrew tooling with live preview.
  - Order of magnitude: many months, and long-tail content QA never fully ends.
- **[Recommendation]** Use golden-file tests: reference characters (pregens, or Pathbuilder exports of known builds) with their derived numbers asserted. This is the cheapest way to keep the engine correct as content grows.

### Gaps
- No published effort data exists for comparable projects. The estimates above are judgment only.
