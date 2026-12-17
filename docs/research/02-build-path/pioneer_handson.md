# Pioneer: hands-on evaluation (tests, accuracy, content, homebrew, performance, extraction)

Date: 2026-12-17. Repo: https://github.com/DavidDudson/pioneer (code MIT; content under ORC/OGL + Paizo Community Use Policy, see its NOTICE.md), HEAD `175ac491` (2026-12-16).
Companion to `pioneer_evaluation.md`, which is a desk review. This file records what happened when the code was actually run.

Working dirs:
- `/tmp/eval_pioneer/repo`: clone. No source edits. Two Foundry tarballs were placed in `.data/foundry/`.
- `/tmp/eval_pioneer/ourwork`: all scripts, homebrew sources, logs and result JSON.
- `/tmp/eval_pioneer/standalone`: the extracted, Nx-free workspace.
- `/tmp/eval_pioneer/foundry860`: shallow fetch of Foundry pf2e tag `pf2e-8.6.0`. The 8.7.2 tree is at `/tmp/data/pf2e/repo`.

---

## Verdict

**Yes. Pioneer's rules libraries are a sound foundation. Fork them once, freeze the fork, and own it from then on.** They are not a black box to depend on upstream.

Evidence for:
- About 7,520 unit tests pass and 1 fails; the failure is a trivial stale expectation.
- The libraries extract into a plain Bun-workspace monorepo in about 1¼ hours with no import rewrites. In that workspace all tests are green and `tsc` is clean.
- The engine model is good: typed modifiers with stacking, Kleene "conditional" lines, toggles with suboptions, innate and prepared spellcasting, an IWR (immunity/weakness/resistance) pipeline, and explained breakdowns.
- Four of the five homebrew examples work through the same content format official content uses. The fifth, (b), needs one small engine addition.
- Content: 96% of Foundry 8.7.2's Remaster character-relevant documents are already present.

Fix list before relying on it (all are tractable, and several are content-data fixes):
1. **Weapon Specialization never applies to Remaster classes.** It uses the wrong selector in G&G-published content.
2. **No default fist Strike.**
3. **Item- or effect-granted Proficiency is ignored.** Only build grants set ranks.
4. **No rule element to add a spell to a caster's list or spellbook.**
5. **`item:trait:mental`-style predicates from Foundry silently never fire.** This affects 46 official entries.
6. **Psychic has no class inputs, and cloistered cleric doctrine progression is missing.**
7. **Pathbuilder import puts boosts and skills in the wrong places.** This is the main cause of the 85% value agreement.
8. **Cold load is 15 s / 1.1 GB for all 61 packs.** It needs precompiled bundles or lazy per-book loading. A full sheet pass takes about 160 ms against the ADR target of under 10 ms; that is acceptable for a desktop app, but there is room to optimise.
9. **The homebrew JSON format is verbose.** We need our own authoring layer: a script now (prototype below), an editor UI later.
10. **Re-importing from Foundry would overwrite Pioneer's hand fixes.** There is no merge workflow. Treat the committed JSON as the source of truth, and diff new Foundry releases rather than regenerating.

---

## 1. Test suites (main @175ac491)

Install: `bun install --frozen-lockfile --ignore-scripts` installed 1,462 packages in 8 s. Two postinstalls were blocked and never needed:
- `msgpackr-extract`: optional native build.
- `esbuild@0.18.20`: `node install.js`.

`bunfig.toml` already sets `trustedDependencies: []`, a socket scanner and `minimumReleaseAge`.

| Library | Pass | Fail |
|---|---:|---:|
| shared/kernel | 102 | 0 |
| shared/utils | 22 | 0 |
| shared/bench | 13 | 0 |
| rules/core | 226 | 0 |
| rules/sdk | 120 | 0 |
| rules/formula | 55 | 0 |
| rules/predicate | 58 | 0 |
| rules/dice | 148 | 0 |
| rules/rule-elements | 704 (32 s) | 0 |
| rules/grants | 189 | 0 |
| rules/engine | 694 | 0 |
| rules/catalog | 960 (52 s) | 0 |
| character/domain | 2056 (49 s) | 0 |
| character/application | 464 | 0 |
| interop/foundry | 1287 | **1** |
| interop/pathbuilder | 142 | 0 |
| interop/pioneer | 23 | 0 |
| homebrew/domain | 8 | 0 |
| homebrew/application | 103 | 0 |
| tools/content-import | 158 | 0 |

- **The single failure** is `interop/foundry/src/translate-feat-archetype.test.ts:114`. The Pharasma deity expectation lacks the `anathema: []` field that PR #3003 added. It is a stale test, not a bug, so no bisect was needed.
- `bun check` (typecheck) is clean on rules/core, rules/engine, character/domain and interop/foundry.

Logs: `ourwork/logs/libs_*.log`, `tc_*.log`.

## 2. Correctness against real characters

Method (`ourwork/pb_compare.ts`, sharded ×3; aggregation `py/analyze_pb.py` → `pb_summary.txt`):
- Inputs: 263 real Pathbuilder exports. 254 come from the pathmuncher fixtures (top-level, edge/ and generated/); the rest are Pioneer's own fixtures.
- Each export is imported through `PathbuilderImportService`.
- Compared: AC, saves, Perception, skills, HP, class DC, spell DC, focus points and spell slots, plus Strikes (with the imported weapons held).

Results:
- **262 of 263 imported.** One 2020-era export schema was rejected with a readable validation error.
- **14,800 values compared, 2,210 differ: 85.1% agreement.** 10 characters match exactly.

Characters with a total mismatch, out of 262:

| Stat | Count |
|---|---:|
| AC | 13 |
| HP | 21 |
| Speed | 0 |
| Perception | 7 |
| Fortitude | 24 |
| Reflex | 21 |
| Will | 22 |
| Class DC | 26 |
| Focus points | 20 |

Differences by family:

| Family | Diffs | Mean diff |
|---|---:|---:|
| skill total | 1028 | −6.8 |
| skill rank | 696 | |
| spell slots | 192 | −1.1 |
| save total | 67 | −1.8 |
| defence rank | 56 | |
| save rank | 40 | |
| class-dc | 26 | −0.9 |
| attack rank | 24 | |
| hp | 21 | −13.4 |
| focus | 20 | −1.7 |
| ac | 13 | −1.0 |
| spellcasting rank | 8 | |
| perception | 7 | −1.7 |
| spell-dc | 6 | −3.8 |

**Most differences come from the importer, not the engine's arithmetic:**
- 94 characters end up with different attribute modifiers after import (boost placement, mostly Str/Int off by 1).
- 214 characters have skill gaps (824 skills in total), meaning skill increases were not mapped.
- 202 characters have spell gaps.
- About 1,103 class-feature names are unmatched. Most of these are cosmetic (Pathbuilder lists display names).
- 426 values differ even where the rank agrees. Most are −1 or −20 from the attribute problem.

Unmatched names: 1103 class-feature, 73 feat, 69 background, 64 spell, 28 custom language, 20 item, 14 heritage, 13 formula.

### Diagnosed engine/content defects
1. **Weapon Specialization is missing on every Remaster class.**
   - Classes grant the G&G/8.x copy of Weapon Specialization (`ffa82ea1-…`). Its FlatModifier selectors are `weapon-damage` / `unarmed-damage`, which are not domains of Pioneer's strike-damage statistic (that statistic uses `damage`, `strike-damage`). The legacy CRB copy was hand-fixed to `strike-damage`.
   - Effect: Mordred (Champion 12) shows damage +4 vs Pathbuilder's +6 on every weapon; Magus 9 shows +0 vs +2.
   - 20 occurrences of `weapon-damage` remain in the packs.
   - Fix: a content data fix, or a selector alias.
2. **No baseline fist Strike.** It appears only through `Strike {fist:true}` rule elements from deities and feats. Foundry adds it in actor code.
3. **Psychic (7 builds):** class inputs are undefined. The result is `engine.statistic.noClass` on class-dc and hp:max, and empty spellcasting.
4. **Cloistered cleric:** spellcasting stays trained instead of reaching legendary (spell DC −6). Doctrine progression is not applied.
5. **Gunslinger L1 Coat Pistol:** +5 vs +8, because firearm expert proficiency is missing.
6. Guardian 3 is −1 on attack and damage. This is boost placement in the import, not the engine.
7. Dual-class skill rules: Pathbuilder's own rules differ here. Already documented in the repo's golden test.

### Strikes (14 weapons compared)

| Character / weapon | Pathbuilder | Pioneer | Note |
|---|---|---|---|
| Mordred: all weapons | +22, dmg +6 | +22, dmg +4 | WS bug |
| Magus9: Rapier | +19 2d6+2 | +19 2d6+0 | WS bug |
| Fighter5: Lion Scythe | +13 1d6+4 | +13 1d6+4 | exact |
| Necromancer9: Corset Knife | +16 2d4 | +16 2d4 | exact |
| Thaumaturge1: Longsword | +3 1d8 | +3 1d8 | exact |
| Fists / special unarmed | (various) | none | no default fist |
| Gunslinger1: Coat Pistol | +8 | +5 | proficiency |
| Gunslinger1: Axe Musket melee mode | +5 1d8+2 | none | melee mode not derived (likely combination-weapon handling; not diagnosed) |

Attack bonuses agree whenever the import is right.

### Iconics / pregens
These could not be used as an oracle. Foundry actor JSON stores no computed totals, and Pioneer has no Foundry-actor importer.

## 3. Content breadth

Full table: `ourwork/content_breadth.txt`. Pioneer has **61 packs and 27,393 entries**.

Top packs: CRB 2552, PC 2374, PC2 2027, APG 1580, TV-R 1307, Impossible Magic 1269, GMC 900, SoM 891, Battlecry 825, G&G 796, RoE 738, WoI 703, HotW 694, Divine Mysteries 689, Monster Core 681, DA-R 556, Tian Xia CG 529, …

The packs also include legacy OGL books (CRB, APG, SoM, LO guides, Bestiaries) and Lost Omens / Adventure Path player content.

**Against Foundry 8.7.2:**
- Character-relevant docs: 20,270 in total; 17,409 are in Pioneer by `_id`.
- **Remaster-flagged docs: 15,604, of which 14,993 (96%) are in Pioneer.**
- About 98–100% coverage: PC, PC2, TV-R, IM, GMC, G&G, Battlecry, WoI, Divine Mysteries, RoE, HotW, DA-R, TXCG, Rival Academies, Hellfire Dispatches, Shining Kingdoms, Draconic Codex, High Seas, and APs #201–224.
- **Remaster gaps:** Feybound 7% (released after Pioneer's 8.6.0 pin), LO Pathfinder Society Guide 0%, LO Legends 0%, Vaultlines 0%, Cheliax 89%.
- **Legacy gaps:** Gods & Magic, World Guide, Firebrands, Highhelm, Kingmaker, Monsters of Myth, Travel Guide, APs #145–199.

### Foundry importer re-run (`ourwork/reimport_diff.ts`)
This drives the importer's own pipeline functions: readFoundryRelease → loadFoundryConfig → selectEntries → translateImport → packOutput → carrySources. Each run takes about 20–25 s. The tarballs were built from git (codeload returned 403).

| Run | Result |
|---|---|
| player-core vs 8.6.0 (control) | 2289 selected, 2298 generated, 2374 committed (75 hand-authored). 1499 identical; 223 differ in rules, 577 in data, 59 in description. 2861 rule elements generated vs 2982 committed; 443 backlog. **Committed JSON has diverged substantially through hand fixes and enrichment.** |
| player-core vs 8.7.2 | Works. +5 entries (Favored Terrain effects, consolidated Animal Form effect), −13 (9 Animal Form variant effects, Underwater environment, 3 Armorskin Robes moved to Cheliax). 1468 identical. |
| cheliax vs 8.6.0 (control) | Entry set identical to committed. |
| cheliax vs 8.7.2 | +33 new entries (Contract Blade, Swing the Censer, effects and items). 301 rule elements vs 217; backlog 54 vs 72. |

Caveats:
- `main.ts` requires a `pin` + `sha256` per pack. The GitHub tarball SHA could not be verified here.
- `loadFoundryConfig` writes and **executes** Foundry config TS modules. That is acceptable for our own pipeline, but note it.
- Per ADR-0031 the committed JSON is hand-owned, so re-import overwrites fixes. **Strategy for us:** keep Pioneer's JSON as the source of truth. Use the importer to produce *new* entries and a diff report for each Foundry release, then merge by hand or with a script.

## 4. Homebrew expressiveness

Approach:
- Hand-authored sources live in `ourwork/homebrew/src/`. They use conveniences: no id, pack or sources fields; plain-string descriptions; `"@ref pack/slug"` references; and `"clone"` + `"set"` for variants.
- `ourwork/homebrew/build_homebrew.ts` compiles them to real Pioneer format in `ourwork/homebrew/pack/`. It computes UUIDv5 ids, the homebrew source, the rich-text AST, and resolves refs and clones.
- Test driver: `ourwork/homebrew_test.ts`, log `logs/homebrew_test.log`. It registers the pack (validated in 5 ms), imports a Gnome Wizard and sets level 10, then applies everything through `CharacterService.patch`. Every patch was accepted, apart from the one refusal the test expected.

### Sources (verbatim)

`pack.json`
```json
{ "id": "our-campaign", "title": "Our Campaign Homebrew", "publisher": "Our table", "license": "homebrew",
  "rollOptionNamespaces": { "option:gloam-mode": "known" } }
```

`feat.json`, for (a) and (b)
```json
[
  { "slug": "feat:spark-of-the-first-world", "name": "Spark of the First World", "level": 1, "rarity": "common",
    "traits": ["gnome"],
    "description": "You can cast electric arc as a primal innate cantrip, heightened like any cantrip.",
    "rules": [
      { "key": "SpellcastingEntry", "slug": "spark-first-world", "tradition": "primal", "attribute": "cha", "preparation": "innate" },
      { "key": "InnateSpells", "entry": "spark-first-world", "spells": [{ "rank": "cantrip", "spell": "@ref player-core/spell:electric-arc" }] }
    ],
    "data": { "category": "ancestry" } },
  { "slug": "feat:frostbreath-lineage", "name": "Frostbreath Lineage", "level": 5, "rarity": "common",
    "traits": ["gnome"],
    "description": "Your ancestors breathed the winter's chill. You gain access to breathe frost and can prepare it in your spell slots like any spell of your tradition.",
    "rules": [],
    "data": { "category": "ancestry" } }
]
```

`spell.json`, for (b): a clone of Breathe Fire
```json
[
  { "clone": "player-core/spell:breathe-fire", "slug": "spell:breathe-frost", "name": "Breathe Frost",
    "rarity": "uncommon", "traits": ["cold", "concentrate", "manipulate"],
    "description": "A gust of rime sprays from your mouth. You deal 2d6 cold damage to creatures in a 20-foot cone with a basic Reflex save. Heightened (+1) The damage increases by 2d6.",
    "set": { "data.area.size": 20, "data.damage.0.damageType": "cold" } }
]
```

`equipment.json`, for (c)
```json
[
  { "slug": "equipment:gloam-slime", "name": "Gloam (Pet Slime)", "level": 3, "rarity": "unique",
    "traits": ["invested", "magical"],
    "description": "A small pet slime that clings to you. It is attuned (invested) as a magic item. Its body makes you weak to fire. During your daily preparations choose its mode: Mirror Skin (+1 item bonus to Will saves against mental effects; trained in Deception) or Sticky Skin (+1 item bonus to saves against being grabbed or restrained).",
    "rules": [
      { "key": "Weakness", "type": ["fire"], "value": 1 },
      { "key": "RollOption", "option": "option:gloam-mode", "toggleable": true, "value": true,
        "suboptions": [ { "value": "mirror", "label": "Mirror Skin" }, { "value": "sticky", "label": "Sticky Skin" } ],
        "display": { "label": "Gloam: daily mode" } },
      { "key": "FlatModifier", "selectors": ["save:will"], "type": "item", "value": 1,
        "predicate": { "nodes": ["option:gloam-mode:mirror", "option:mental"], "roots": [0, 1] },
        "display": { "label": "Gloam (Mirror Skin) vs mental" } },
      { "key": "Proficiency", "selector": "skill:deception", "rank": "trained",
        "predicate": { "nodes": ["option:gloam-mode:mirror"], "roots": [0] } },
      { "key": "FlatModifier", "selectors": ["skill:deception"], "type": "untyped", "value": "ternary(@rank.skill.deception, 0, @level + 2)",
        "predicate": { "nodes": ["option:gloam-mode:mirror"], "roots": [0] },
        "display": { "label": "Gloam (Mirror Skin): trained in Deception (workaround: item Proficiency is ignored)" } },
      { "key": "FlatModifier", "selectors": ["saving-throw"], "type": "item", "value": 1,
        "predicate": { "nodes": ["option:gloam-mode:sticky", "inflicts:grabbed", "inflicts:restrained", { "or": [1, 2] }], "roots": [0, 3] },
        "display": { "label": "Gloam (Sticky Skin) vs grabbed/restrained" } }
    ],
    "data": { "bulk": "negligible", "usage": { "type": "worn" } } }
]
```

`deity.json` and `effect.json`, for (d) and (e)
```json
[
  { "slug": "deity:the-quiet-harvest", "name": "The Quiet Harvest", "rarity": "unique", "traits": [],
    "description": "A homebrew deity of patient labour and full granaries.", "rules": [],
    "data": { "category": "deity", "domains": { "primary": ["creation", "family"], "alternate": ["nature"] },
              "font": ["heal"], "attributes": ["con", "wis"], "skills": ["skill:crafting"], "weapons": ["sickle"], "spells": [] } }
]
```
```json
[
  { "slug": "effect:blessing-of-the-quiet-harvest", "name": "Blessing of the Quiet Harvest", "level": 1, "rarity": "unique", "traits": [],
    "description": "The Quiet Harvest favours your work: +1 status bonus to checks you make as part of downtime activities.",
    "rules": [
      { "key": "FlatModifier", "selectors": ["skill-check", "perception"], "type": "status", "value": 1,
        "predicate": { "nodes": ["action:trait:downtime"], "roots": [0] },
        "display": { "label": "Blessing of the Quiet Harvest (downtime)" } } ],
    "data": { "category": "other", "duration": { "type": "unlimited" } } },
  { "slug": "effect:last-words", "name": "Blessing: Last Words", "level": 1, "rarity": "unique", "traits": [],
    "description": "Should you die, you may speak a few last words before your spirit departs.",
    "rules": [], "data": { "category": "other", "duration": { "type": "unlimited" } } }
]
```

### Compiled Pioneer format (example: the feat, abbreviated)
```json
{ "id": "57e47cac-cb60-5fa1-b222-58d035984477", "pack": "our-campaign", "kind": "feat",
  "slug": "feat:spark-of-the-first-world", "name": "Spark of the First World", "level": 1, "rarity": "common", "traits": ["gnome"],
  "description": [ { "type": "paragraph", "content": [ { "type": "text", "text": "You can cast electric arc …" } ] } ],
  "rules": [ { "key": "SpellcastingEntry", "slug": "spark-first-world", "tradition": "primal", "attribute": "cha", "preparation": "innate" },
             { "key": "InnateSpells", "entry": "spark-first-world", "spells": [ { "rank": "cantrip", "spell": "af70a0e9-8098-5ea9-9c72-12ee05e62eb1" } ] } ],
  "data": { "category": "ancestry" },
  "sources": [ { "kind": "homebrew", "author": "00000000-0000-4000-8000-00000000beef", "pack": "our-campaign" } ] }
```

### Results per example

| # | Example | Status | Detail |
|---|---|---|---|
| a | Ancestry feat: existing spell as innate cantrip | **Works** | Innate entry `spark-first-world` (primal/innate/Cha). Electric Arc is listed and auto-heightened to rank 5 at level 10. Own spell DC 26 / attack +16. Feat slot status: filled. |
| b | Ancestry feat adds a homebrew clone spell, preparable in Wizard slots | **Works with one manual step; needs a small engine addition** | The clone resolves (uncommon, arcane/primal, cold, 20-ft cone). Preparing it without access is correctly **refused** (`character.validation.spellNoAccess`, because it is uncommon). After a `grantSpellAccess` patch it was prepared in `prepared:wizard:1:0` and heightened in `prepared:wizard:3:0`, and the slots show as filled. **Gap:** the feat itself cannot grant that access or add the spell to the list. There is no "SpellAccess / add-to-list" rule element, and no spellbook model (ADR-0044: a wizard is offered the whole arcane list). Workarounds: make the spell common, or grant access manually. Proper fix: a new rule element of roughly 50–150 lines plus tests. |
| c | Invested pet slime: weakness fire 1 + daily mode toggle | **Works; one sub-part needs a workaround** | Weakness fire 1 is applied in `characterDefences` (origin: inventory → invested). The toggle offers Mirror/Sticky suboptions and `applyToggleCommand` switches them. **Mirror:** Will shows a conditional +1 item line; with context traits [mental] the total is 17 vs 16. **Sticky:** saves show a conditional +1 line; with `inflicts:grabbed` Fort is 19 vs 18. **Off:** no lines. **Trained in Deception:** a `Proficiency` rule element on an item or effect is **ignored by the engine**; ranks come only from build grants. Verified on Diplomacy with no predicate. The workaround FlatModifier `ternary(@rank.skill.X, 0, @level+2)` works (Diplomacy 2 → 14, mirror mode only). The real fix belongs in the engine. Two more findings: the pack had to declare `option:gloam-mode` as a *known* namespace, otherwise the inactive mode's lines show as "conditional"; and `item:trait:mental` (the Foundry convention) never fires (see below). |
| d | Homebrew deity + blessing: +1 to downtime checks | **Works** | The homebrew deity fills the deity slot. The blessing is added as a permanent **boon** (`build.boons`). Every skill and Perception shows a conditional "(downtime)" line on `action:trait:downtime`, and claiming it gives Crafting 5 vs 4. **Typing:** I used **status**: divine favour, like *bless*, and it doesn't stack with other status bonuses. Untyped is the alternative if the GM wants it to stack with everything. Circumstance is a poor fit, because it describes the situation rather than the creature. Changing it is a one-field edit. |
| e | Text-only "last words" blessing | **Works** | A text-only effect with `rules: []`, stored as a boon and shown with its description. |

**Import bug found (official content):** 46 official entries, e.g. Resolute Mind Wrap, use the Foundry predicate `item:trait:mental`. In Pioneer, `item` is a *known* namespace, so the option is simply false: the line never applies and is not even shown as conditional. The situational spelling is `option:mental`. Fix: in the Foundry translator, map `item:trait:*` on roll-context predicates to `option:*`.

**Ergonomics:** the raw format is heavy: UUIDv5 ids, a sources array, a rich-text AST, node-table predicates, UUID references, and namespace knowledge. Our ~80-line build script removes most of the pain. Pioneer's own homebrew editor is unbuilt (M7, 0/5). We'll build an authoring UI on top of the same format.

**Validation UX:** zod errors are readable keys, for example: RollOption needs a namespaced option; Proficiency rank must be lowercase; price `gp 0` is invalid.

## 5. Performance (level-10 wizard; Bun 1.4.4, Linux container)

| Step | Time |
|---|---|
| Validated load of all 61 packs | **15.3 s** (13.9–20.7), **1.1 GB RSS** |
| Validated load of PC + PC2 + GMC + core-rules | 3.2 s, 309 MB |
| `JSON.parse` of all packs only | 0.55 s |
| Trusted (pre-decoded) path | 0.6 s / 410 MB, but needs codec-decoded bundles; raw files fail |
| Pathbuilder import (L20 wizard) | 2.5 s (corpus median 4.2 s, with 3 shards in parallel) |
| One CharacterService patch | 8 ms |
| slotContent / inputs / statistics | 33.7 / 27.7 / 18.6 ms |
| characterSlots | 67.5 ms |
| **Full sheet pass** (stats + strikes + defences + spellcasting + slots) | **~160 ms** (homebrew test: 114 ms) |

Implications:
- Precompile packs into a decoded bundle at build time; the code path exists via `content-bundle-write`.
- Load books lazily based on the campaign's book list.
- Memoise sheet derivation per change. 160 ms per edit is fine for a desktop UI, but it should be debounced or computed off the main thread.

## 6. Standalone extraction (no Nx)

Closure: 17 libraries.
- shared/{kernel,utils,bench}
- rules/{core,sdk,formula,predicate,dice,rule-elements,grants,engine,catalog}
- character/{domain,application}
- interop/{foundry,pathbuilder,pioneer}
- Plus content/{packs,import,enrichment} and tools/content-import.

External runtime deps (5): zod, uuid, temporal-polyfill, htmlparser2, domhandler.
Dev deps: typescript, @types/bun, fast-check, @faker-js/faker, zod-schema-faker, tslib (for `importHelpers`), vitest (types only; Bun runs the tests).

Layout (`/tmp/eval_pioneer/standalone`, 125 MB, of which 112 MB is content):
- `packages/<group>/<lib>`: keeps the libs' depth, so relative `../../../../content` paths still resolve.
- One package.json per group (`@pioneer/shared|rules|character|interop`), with an `exports` map generated from the old tsconfig `paths`. Import specifiers therefore stay **unchanged; no codemod was needed**.
- `workspace:*` dependencies, and a `@pioneer/content` package that exports `./packs/*`.

`bun install --ignore-scripts` installed 24 packages in 0.4 s, with no lifecycle scripts.

| Workspace | Pass | Fail |
|---|---:|---:|
| packages/shared | 137 | 0 |
| packages/rules | 3154 | 0 |
| packages/character | 2520 | 0 |
| packages/interop | 1453 | 0 |
| tools/content-import | 158 | 0 |
| `tsc --noEmit` (all) | **0 errors** | |

Obstacles, all small:
1. **Pharasma `anathema` stale test:** the upstream failure; I fixed it in the copy.
2. **`pack-writes.test.ts` hardcodes `libs/rules/catalog/src/*-packs.js`:** a path change.
3. **Missing tools workspace and package.json:** the module resolution failure.
4. **`tsc` needs `allowImportingTsExtensions` plus the `tslib` and `vitest` dev deps:** Bun had been masking these.

Effort was **about 1¼ hours**, scripted with `py/closure.py` and `py/make_standalone.py`. Remaining work for a real fork:
- Rename the `@pioneer/*` scope, or keep it and add attribution.
- Prune the creature/AP packs we don't need.
- Add CI.
- Keep the MIT LICENSE and NOTICE.md (Paizo CUP, ORC/OGL attributions) with the content.

## 7. Recommended next steps if adopted
1. Fork the standalone workspace into our repo and pin it.
2. Fix the bugs found here, each with a regression test:
   - the WS selector;
   - the default fist;
   - item/effect Proficiency;
   - the `item:trait:*` → `option:*` translation;
   - Psychic inputs;
   - cloistered cleric doctrine;
   - firearm proficiency.
3. Add a `SpellAccess` / `AddToSpellList` rule element (homebrew b) and, eventually, an optional spellbook model for wizards.
4. Build-time pack bundling and lazy per-book loading.
5. Homebrew authoring: adopt the `src → pack` compiler format from `ourwork/homebrew/build_homebrew.ts`, then a UI on top.
6. A content update workflow: diff each new Foundry release with the importer (as `reimport_diff.ts` does) instead of regenerating. Feybound, Vaultlines, LO Legends and the PFS Guide are the first Remaster gaps to fill.
7. Pathbuilder import is low priority (the user will rebuild by hand). The 85% figure mostly reflects the importer, not the engine.
