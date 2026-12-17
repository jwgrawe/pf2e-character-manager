# Open Character Format (OCF): hands-on evaluation

**Date:** 2026-12-17.
**What was run:** OCF at upstream HEAD `1e3d8541` (= the same commit as the earlier read-only review; `git ls-remote` confirmed it is still HEAD).
**Where:** fresh clone in `/tmp/eval_ocf/oc`, Node 22.23.5, pnpm 10.20.0, 4 cores, 15 GB RAM. The read-only clone `/tmp/ro_ocf/oc` was not touched.
**My scripts, characters, homebrew, converter, patches and logs:** `/tmp/eval_ocf/ourwork/`.
**Screenshots:** `ocf_screens/` next to this file.

Companion to `ocf_evaluation.md` (the earlier read-only review). That review's claims are now checked by execution.

---

## Verdict

**Adopt OCF as the engine (vendored, pinned at a tag), and also use it as the test oracle for Pioneer on core-book characters.**

Reasons, from what I ran:

1. **Correctness.**
   - 3,514 of 3,514 conformance and formula-conformance cases pass.
   - The whole unit suite passes, apart from timing budgets that fail only when tests run in parallel.
   - The engine matches every value I checked by hand on 3 independent characters: 2 Foundry iconic pregens and 1 Pathbuilder export. In the one place I disagreed (Valeros' Will save), OCF was right and I was wrong: I had forgotten Bravery.
2. **Performance is fine for a desktop app.**
   - Loading the PF2e ruleset takes about 0.3–0.9 s.
   - `computeSheet` takes about 20–40 ms for a level-10 character, in both Node and Chromium (the Chromium figure stands in for WebView2).
   - The JS heap is about 50–100 MB.
   - The one slow path is the stateless level-up action runner: about 3 s for a 4-answer level-up. It can be avoided by editing choices directly and recomputing, which takes about 40 ms.
3. **Homebrew works.**
   - All 5 of the user's real homebrew examples could be written in OCF's character-embedded homebrew.
   - 23 of 23 dynamic checks pass: mode switching, conditional bonuses, weakness, spellbook and slot casting, the innate cantrip, the downtime bonus and the text-only blessing.
   - Two small upstream bugs had to be fixed first. Both are fixed, with one-hunk patches in `/tmp/eval_ocf/ourwork/*.patch`:
     - **Engine:** a situational toggle that homebrew or an add-on pack defines breaks every matching roll.
     - **orc-2e pack:** casting any non-cantrip innate spell errors.
   - Two gaps remain, both app-level or small pack work:
     - Innate 1/day spells have no use tracking.
     - Daily preparations have no hook for an item's "pick a mode" prompt.
4. **A Foundry → OCF converter is feasible.**
   - A 300-line Python prototype converted the Minotaur ancestry, a heritage, its horns attack and 23 Minotaur feats from *Howl of the Wild*.
   - The output passes OCF's validator with 0 errors and computes correct numbers.
   - About half of the feats get machine-readable effects automatically.

**What it costs us:**
- We own a large, dense dependency: about 27k LOC of engine, and the spec, with a bus factor of 1.
- Its pack editor is not an end-user homebrew UI (§5). We build our own "recipe" forms on top of the format.

---

## 1. Install, build, unit tests, conformance

| Step | Result |
|---|---|
| `pnpm install --frozen-lockfile --ignore-scripts` | OK, 347 packages, 3.7 s. Only one package has an install script: `esbuild@0.28.2 postinstall node install.js`, a binary check. It was never run, because the platform binary comes in as an optional dependency. The engine and packs need no install scripts. |
| `pnpm build` (TypeScript + all 15 packs) | OK, 37 s. `orc-2e` 0.4.1: 4,644 items and 5,157 formulas. `dist/release.json` is 10.2 MB, 572 KB gzipped. |
| `pnpm test` (vitest, everything) | **49,467 passed, 1 failed**, plus 1 test file errored; 117 files; 6 min 46 s on 4 cores. |
| Failures | (a) `actions-performance` "levels up an oracle in a few seconds": 5,309 ms against a 5,000 ms budget. (b) `apps/web-editor/test/api.test.ts`: beforeAll hook timeout, 10 s. **Both are CPU-contention artefacts.** Rerun alone, the perf tests pass 10/10 and the editor API test passes 14/14. |
| Conformance (`packages/engine/test/conformance/*` + `formula-conformance`) | **3,514 of 3,514 pass**, 85 s. That is 2,526 spec cases plus 978 formula cases. By area: sheets 93 orc + 430 other; actions 187 orc + 1,175 other; changes 368; loads 156; options 40; upgrades 83; partition 3; examples 1. |

**Engine floor:** the root `package.json` says `engines.node >= 26`, which only produces a warning on 22. The engine package itself targets Node ≥22 and current browsers. The esbuild browser bundle of the engine is 425 KB minified, 131 KB gzipped, and needs no Node polyfills.

## 2. Example characters and independent cross-checks

### 2a. The 17 orc-2e example characters vs the conformance expectations

The prompt says 19 examples; that count includes the 2 Starfinder characters, `orc-sf-*`, which I left out.

Script: `ourwork/examples_compare.mjs`. Output: `examples_compare.out`.

- All 17 compute with 0 errors, 0 issues and 0 pending choices.
- 16 have a mirrored conformance case. **381 expected values were compared: 0 mismatches.**
- The values are attributes, HP, AC, saves, Perception, class DC, skill ranks and modifiers, Bulk, Speed, languages, held feats, and per-weapon numbers.
- `orc-corvin` (L6 fighter with the wizard archetype) has no mirrored case. It computes HP 86, AC 23, F/R/W 12/12/11, class DC 22; its file comment states spell attack +11 / DC 21.

### 2b. Rebuilt from other sources, and checked by hand against the PC1/PC2 rules

| Character | Source | Values compared | Result |
|---|---|---|---|
| **Merisiel L5**, whisper elf thief rogue: +1 striking rapier, +1 shortbow, leather, Bracelet of Dashing, Doubling Rings, Fleet, Forlorn, Ageless Patience, Terrain Stalker and others | Foundry iconic `iconics/merisiel/merisiel-level-5.json` (`ourwork/chars/merisiel5.yaml`) | 26: attributes 2/4/2/1/3/0, HP 56 (same as the pregen's stored HP), AC 22, F/R/W 9/13/12, Perception 12, class DC 21, Speed 35, Acrobatics 14 (+1 item from the bracelet), Stealth/Thievery 13, Deception 9, Athletics 9, Society 8, Underworld Lore 8, rapier and shortbow +14 (expert from Weapon Tricks), 12 held feats | **26 of 26 match** |
| **Valeros L5**, skilled human fighter: +1 striking longsword, half plate, steel shield, Toughness, Natural Ambition → Reactive Shield, Haughty Obstinacy and others | Foundry iconic `valeros-level-5.json` (`chars/valeros5.yaml`) | 24: Str 4 (the level-5 boost is a partial +½), HP 78 (same as the pregen's stored HP), AC 23 (Str meets half plate, so no penalty), F/R/W 12/11/10, Perception 10, class DC 21, Speed 20, Athletics 13, Intimidation 10 (skilled human gives expert at 5), longsword +16 (master, from Weapon Mastery: sword), shortbow +11 | **All match.** I first calculated Will as 8; OCF's 10 is correct (Bravery at level 3 makes Will expert). |
| **Pathbuilder export 477013**, L4 skilled human fighter with the archer archetype | pathmuncher fixture `477013-fighter4-archer.json` (`chars/pb477013.yaml`) | Pathbuilder's own `acTotal` of 17 (prof 6 + Dex 1), its proficiency map, HP 52, F/R/W 9/9/8, class DC 19, Athletics 9, Diplomacy/Medicine/Alcohol Lore 6, encumbered Bulk 10 (Hefty Hauler) | **All match.** OCF correctly reports the export's incomplete build as `pending`: missing L1 free boosts, missing fighter skill picks and a missing language. |
| **Valeros L10** (my extension, used for the perf test): +2 striking flaming longsword, +1 resilient half plate, Fleet, Hardy Traveler and others | `chars/valeros10.yaml` | HP 158, AC 29, Fort 21 (master from Battle Hardened, +1 resilient), longsword +23, damage Str 5 + 3 specialization, Speed 25 | All match. OCF correctly flagged Battle Medicine with `prerequisite-not-met`, because Valeros is untrained in Medicine. |

**Session state also behaves correctly:**
- Applying frightened 2 to Valeros L10 gives −1 to AC, saves and skills, because Bravery reduces frightened by 1. On Merisiel it gives −2.
- Adjusting HP by −10 clamps and tracks correctly.

**Gotcha:** `hp.current` defaults to **0**. An app must set it to `hp.max` on creation; the example files set it explicitly.

**As an oracle for Pioneer:** OCF is suitable. Its numbers are deterministic, it exposes each value's breakdown (`values[k].breakdown`), and it agrees with independent hand calculation.

## 3. Performance

Script: `ourwork/bench.mjs` → `bench.out`. In Chromium 158, headless, via Playwright → `bench_browser.out`.

| Measure | Node 22 | Chromium (≈ WebView2) |
|---|---|---|
| Read + `JSON.parse` of `release.json` (10.2 MB) | 30 + 40 ms | 99 ms (fetch + parse) |
| `loadRuleset([orc2e])`, full formula checks | 1,090 / 786 / 722 / 629 ms (first is a cold JIT) | 867 / 507 / 398 ms |
| `loadRuleset`, release vouched with `{prechecked}` | 360–500 ms | 280–295 ms |
| `computeSheet`, Valeros L10 | first 98–122 ms, then median 28–39 ms | first 78 ms, median **19 ms** |
| `computeSheet`, L1–L6 examples | median 25–41 ms | — |
| `applyChanges` (damage + condition) + recompute | median 40 ms | — |
| `level-up` action (oracle 5→6, 4 answers; it replays from the start on each answer) | **2.9–3.5 s** | — |
| Guided character creation action (22 answers) | 365–461 ms | — |
| Memory | heap 46–51 MB used after GC with 1 ruleset; RSS 340–440 MB (V8 reservations) | JS heap 102 MB |

**Conclusion:**
- Interactive editing at about 20–40 ms per recompute is fine.
- Startup costs about 0.5 s; run it in a web worker.
- Use direct `choose` changes plus `computeSheet` for level-up UI instead of the action runner, or show progress.

## 4. Homebrew expressiveness: the user's real examples

**Files:**
- Homebrew: `ourwork/homebrew/homebrew.yaml`.
- Test character: `ourwork/chars/hb_tessaly.yaml`, built by `homebrew/assemble.py`. It is the orc-tessaly example (gnome wizard) at L5 with the homebrew attached.
- Dynamic test: `homebrew/hb_test.mjs`. **23 passed, 0 failed with the engine patch.**
- Extra tests: `homebrew/a2_test.mjs` and `homebrew/stock_innate_test.mjs`.

The whole homebrew loaded on the first try: `withHomebrew` gave 0 errors, and the sheet had 0 errors and 0 issues.

| # | Example | Result | Notes |
|---|---|---|---|
| a | Ancestry feat: cast a specific existing spell as an innate cantrip | **Works as-is** | `spells.innate` grant plus `grants`. Cast through `cast-spell`: mode innate, auto-heightened to rank 3 at L5, DC 18 (Cha-based innate DC), 4d6. I also turned a *leveled* spell into a cantrip with `extends: spells.fear` plus the `trait.cantrip` tag. It casts at rank 3, unlimited. |
| b | Ancestry feat adds a homebrew spell (a modified clone) to the **wizard spellbook**, cast with wizard slots | **Works as-is** | The clone uses `extends: spells.breathe-fire` and overrides `damageType: cold` and `defense: fortitude`; everything else is inherited. The feat grants it into `spells.book`. `prepare-spells` offers it. Casting the prepared copy expends the slot copy (`setState expended`), uses DC 21 (wizard), asks for a basic Fortitude save and proposes `damage.cold` damage. |
| c | Invested pet slime: weakness fire 1; a mode set at daily preparations. Guile: +1 item to Will vs mental, and trained in Deception. Slick: +1 item to saves vs grappled or restrained | **Works, with the engine patch.** Mode switching: app-level | Weakness: 5 fire becomes 6, cold stays 5. Guile: Deception rank 1 (mod 8); the +1 applies only to *Will* saves with `againstMental`. Slick: +1 to saves with `againstRestraint`, which already exists in orc-2e. Switching the mode by `unchoose`/`choose` on the item's choice puts Deception back to untrained. Divesting removes everything. Item bonuses don't stack: +1 slime with +2 from another item gives +2. **Daily-prep prompt:** `daily-preparations` is a fixed rules action with no tagged step for content to hook into. OCF's convention (see Ancestral Longevity) is "the app re-picks the choice at daily preparations". **Display:** the bonuses are roll-time effects, so they don't appear in static sheet values. The app reads `sheet.effects` and `sheet.situational`. There is no `weaknesses` field. |
| d | Blessing from a homebrew deity: +1 to checks made as part of downtime activities | **Works, with the engine patch.** A deity can be defined | The homebrew declares new content types `deity` (with `domains`) and `blessing` (with `deity: id of deity`). The blessing gives +1 status, automatically on the rolls of Craft, Earn Income, Subsist, Treat Disease, Create Forgery and Learn a Spell. Any other check gets it through a homebrew situational toggle, `downtimeActivity`. Verified: a generic Crafting check is +0 normally and +1 when marked. Earn Income is +1 automatically. With both effects, status bonuses don't stack, so it stays +1. **Caveat:** orc-2e's champion and cleric "deity" is a set of class choices (font, sanctification, skill, favored weapon), *not* a content reference. A homebrew deity item is therefore descriptive. It is not wired into cleric or champion choices unless we extend those. |
| e | Narrative blessing ("can speak last words when dying") | **Works as-is** | A `blessing` item with only i18n text, held as a feature. |

### Bugs found and fixed in the clone

These are worth reporting upstream.

1. **Engine (`packages/engine/src/core/actions.ts`, `rollCandidates`).**
   - **Problem:** roll effects are evaluated with the *action's pack's* situational root. A situational choice defined by homebrew or by an add-on pack is out of scope for an `orc-2e` action. **Every** roll the effect targets then fails with `no-such-key`, not only the ones where the toggle is on. Example: the blessing's `rolls: [check]` effect broke *all* checks.
   - **Fix:** give each candidate effect `situationalRoot(ruleset, effect.pack, frame.situational)`. `changes.ts` already does this. Patch: `ourwork/engine-homebrew-situational.patch`, +12/−2 lines.
   - **Verification:** after the patch, the 2,564 tests in conformance + `homebrew` + `incoming-situational` + `situational-costs` still pass.
2. **orc-2e pack (`rules/spellcasting.yaml`, the `cast-spell` → `spend` step).**
   - **Problem:** a `forEach` over `self.id` is evaluated even when its `when` is false. Casting **any non-cantrip innate spell** granted by a feat errors with `no-such-key "id"`. This also happens with stock content, for example Homeward Bound → *interplanar teleport*.
   - **Fix:** guard with `has(self.id) ? … : []`. Patch: `ourwork/orc2e-innate-cast.patch`.
   - **Coverage:** no conformance case covers this path.
3. **Gap, not fixed: innate "once per day" is not tracked.**
   - The innate cost option changes nothing, so a 1/day innate spell can be cast again and again.
   - Fix either in the app (track daily uses on the feat pick's state) or in the pack (a `setState used` on the granting pick, plus a `noUse` outcome).

### Ergonomics

- **Simple bonuses** are one line each.
- **Things you need to know about the vocabulary:**
  - roll tags: `save.will`, `skill-action.earn-income`, `check`
  - situational ids, and that `againstMental` and `againstRestraint` already exist
  - `stackKey` names
  - the training idiom: `skills.trained` grant + `skills.trainings`, versus `rank atLeast`
  - the resistance and weakness idiom: a signed add on `incoming` with `min(-incoming.amount, N)`
  - change tags are *unqualified* (`damage.fire`, not `orc-2e:damage.fire`)
- **`extends` is excellent for spell variants.** Note that `tags` are replaced whole.
- **A new Lore skill needs about 40 lines of boilerplate fields**: `increases`, `trainedByIncrease`, `rank` and `mod`. There is no template. The converter copies orc-2e's dwarf-lore block.
- **For end users we need a "recipe" layer.** Forms like "bonus to roll X (type, when)", "resistance/weakness N to type", "grant spell (innate / spellbook)", "choose one of N modes" and "text-only feature" would emit this YAML.

### The homebrew, verbatim

This is `ourwork/homebrew/homebrew.yaml`. It is appended to the character file.

```yaml
homebrew:
  defaultLanguage: en
  rules:
    # Two new content types: a deity (pure data) and a blessing (holds effects, references a deity).
    contentTypes:
      deity:
        fields:
          domains: { type: set, of: string }
      blessing:
        fields:
          deity: { type: id, of: deity }
    # Roll-time situational toggles the app asks about (or the player sets) when rolling.
    situational:
      # (c) mode B uses orc-2e's existing `againstRestraint` situational (saves); no need to define it.
      # (d) a check made as part of a downtime activity
      - { id: downtimeActivity, type: boolean, default: false, rolls: [check] }

  content:
    # (a) Ancestry feat: cast one specific existing spell as an innate cantrip.
    - id: feats.ancestry.ember-of-the-first-world
      type: feat
      fields: { level: 1, category: ancestry, ancestry: ancestries.gnome }
      effects:
        - { target: spells.innate, op: grant, value: { item: spells.vitality-lash } }
      grants:
        - item: spells.vitality-lash

    # (b) Homebrew spell: a modified variant (cold instead of fire, Reflex vs Fortitude) of Breathe Fire,
    # made with `extends`, so it inherits everything else (rank, area, damage, heightening).
    - id: spells.frost-breath
      type: spell
      extends: spells.breathe-fire
      tags: [trait.concentrate, trait.cold, trait.manipulate, tradition.arcane, tradition.primal]
      fields: { damageType: cold, defense: fortitude }
    # (b) Ancestry feat: the variant goes into the wizard's spellbook, so it is prepared and cast with
    # normal wizard spell slots.
    - id: feats.ancestry.frostbreath-scholar
      type: feat
      fields: { level: 5, category: ancestry, ancestry: ancestries.gnome }
      effects:
        - { target: spells.book, op: grant, value: { item: spells.frost-breath } }

    # (c) Invested "item" that is really a pet slime. Always: weakness 1 to fire. Mode picked at
    # daily preparations (the app re-picks the `mode` choice):
    #   guile: +1 item bonus to Will saves vs mental effects (situational) and trained in Deception
    #   slick: +1 item bonus to saves vs being grappled or restrained (situational)
    - id: worn.pet-slime
      type: worn
      tags: [trait.invested, trait.magical]
      fields: { level: 3, price: 0, usage: worn }
      effects:
        - target: { incoming: { fields: [hp.current] } }
          op: add
          stackKey: weakness
          value: -1
          when: "incoming.amount < 0 && 'damage.fire' in incoming.tags"
      choices:
        - id: mode
          from:
            options:
              - id: guile
                effects:
                  - target: { rolls: [save.will] }
                    op: add
                    value: 1
                    stackKey: item-bonus
                    when: situational.againstMental
                  - { target: skills.deception.rank, op: atLeast, value: 1 }
              - id: slick
                effects:
                  - target: { rolls: [save] }
                    op: add
                    value: 1
                    stackKey: item-bonus
                    when: situational.againstRestraint

    # (d) Homebrew deity and its blessing: +1 (status) to checks made as part of downtime activities.
    - id: deities.hearthmother
      type: deity
      fields: { domains: [family, home] }
    - id: blessings.hearthkeepers-favor
      type: blessing
      fields: { deity: deities.hearthmother }
      effects:
        # Automatic on the core downtime skill actions' rolls...
        - target:
            rolls:
              [skill-action.craft, skill-action.earn-income, skill-action.subsist,
               skill-action.treat-disease, skill-action.create-forgery, skill-action.learn-a-spell]
          op: add
          value: 1
          stackKey: status-bonus
        # ...and on any other check the player marks as part of a downtime activity.
        - target: { rolls: [check] }
          op: add
          value: 1
          stackKey: status-bonus
          when: situational.downtimeActivity

    # (e) Purely narrative blessing: text only.
    - id: blessings.last-words
      type: blessing

  i18n:
    en:
      types.deity.name: Deity
      types.blessing.name: Blessing
      situational.downtimeActivity.name: Part of a downtime activity
      feats.ancestry.ember-of-the-first-world.name: Ember of the First World
      feats.ancestry.ember-of-the-first-world.description: You can cast vitality lash as an innate cantrip.
      spells.frost-breath.name: Frost Breath
      spells.frost-breath.description: As breathe fire, but the cone deals cold damage and targets make a basic Fortitude save.
      feats.ancestry.frostbreath-scholar.name: Frostbreath Scholar
      feats.ancestry.frostbreath-scholar.description: Frost breath is added to your spellbook; you prepare and cast it with your wizard spell slots.
      worn.pet-slime.name: Gloop (pet slime)
      worn.pet-slime.description: >-
        A pet slime you invest like a magic item. You have weakness 1 to fire while it is with you.
        During daily preparations, set it to Guile (+1 item bonus to Will saves against mental effects;
        trained in Deception) or Slick (+1 item bonus to saves against being grappled or restrained).
      worn.pet-slime.choices.mode.prompt: Slime mode (set during daily preparations)
      worn.pet-slime.choices.mode.options.guile.name: Guile
      worn.pet-slime.choices.mode.options.slick.name: Slick
      deities.hearthmother.name: The Hearthmother
      blessings.hearthkeepers-favor.name: Hearthkeeper's Favor
      blessings.hearthkeepers-favor.description: +1 status bonus to checks made as part of downtime activities.
      blessings.last-words.name: Blessing of Last Words
      blessings.last-words.description: Should you die, you may still speak a few last words.
```

The leveled-spell-as-cantrip variant, from `a2_test.mjs`:

```yaml
- id: spells.fear-cantrip
  type: spell
  extends: spells.fear
  tags: [trait.cantrip, trait.concentrate, trait.emotion, trait.fear, trait.manipulate, trait.mental,
         tradition.arcane, tradition.divine, tradition.occult, tradition.primal]
```

**How the test character uses the homebrew:**
- `choices.ancestry-feat-1: homebrew:feats.ancestry.ember-of-the-first-world`
- `ancestry-feat-5: homebrew:feats.ancestry.frostbreath-scholar`
- The prepared copy is a features entry: `{ id: frost-breath-1, item: homebrew:spells.frost-breath, state: { rank: 1 } }`.
- The item is an inventory entry: `{ id: slime, item: homebrew:worn.pet-slime, equipped: true, state: { invested: true }, choices: { mode: [{ option: guile }] } }`.
- The blessings are features entries: `homebrew:blessings.hearthkeepers-favor` and `homebrew:blessings.last-words`.

## 5. The pack editor (`apps/web-editor`)

I ran `pnpm editor` (Vite on 127.0.0.1:5173) and drove it with Playwright. The screenshots are in `ocf_screens/` at deviceScaleFactor 1, 1440 px wide.

| Screenshot | What it shows |
|---|---|
| `01_start.png` | Start screen. While the tree loads, the left pane is blank for a few seconds. |
| `02_tree_collapsed.png` | Pack tree. |
| `03_item_forlorn_form.png` | Feat form. |
| `04_item_charm_of_resistance.png` | Item form: name, description, tags, typed fields with enum dropdowns. |
| `05_item_choices_effects_form.png`, `06_item_effect_form_formula.png` | "Effects, actions, choices and more": deeply nested forms generated from JSON Schema, with union pickers such as `{ rolls } / { incoming } / …` and `op`, a live formula check and the canonical form. |
| `07_item_yaml_tab.png` | Raw YAML tab. |
| `08_preview_tessaly_filter.png` | Preview: a raw dump of a chosen example character's computed fields, with a filter. |
| `09`–`12` | Creating a new `worn` item in orc-2e (the pet slime) through "New item", then the YAML tab and Save. |
| `13_translations_table.png` | Translations table. Missing required keys are starred; here, the choice prompt and option names the validator demands. |
| `14_git_diff.png` | Git diff panel. |

**What works:**
- Schema-driven forms cover the whole spec.
- Formulas are checked live.
- Saving keeps comments and runs the formatter.
- Validation runs after each save. It re-validates the whole repo, about 20 s.
- The translations table is useful.

**Bugs and quirks seen:**
- Saving the translations rewrapped unrelated long folded strings in `i18n/en.yaml`. This contradicts the README's "changes only what you changed".
- The Form tab showed stale, empty fields after a YAML-tab save.
- Missing-translation errors were attributed to an unrelated file, `i18n/en/affliction-rules.yaml`.
- Validation is repo-wide and slow.
- The preview is a flat field dump, not a sheet.

**Assessment:**
- It is a **dev tool for pack authors** (localhost, writes into `packs/`, git as the database), not an end-user homebrew editor.
- It is a good **reference** for two pieces we will want:
  - JSON-Schema-generated "advanced" forms, plus a raw YAML tab, as an escape hatch.
  - Live formula validation with the engine's parser.
- **It is not a base for our UI.** For players we should build task-specific recipe forms (§4), with an "advanced" panel that reuses this schema-form idea.
- It is Apache-2.0, so borrowing `SchemaForm.tsx` ideas or code is allowed.

All editor writes in the clone were reverted afterwards. Both servers I started were stopped.

## 6. Foundry → OCF converter feasibility (*Howl of the Wild*, Minotaur)

**Files:**
- Prototype: `ourwork/converter/foundry2ocf.py`, about 300 lines, run with `python3 -I`. It reads Foundry JSON and OCF YAML/i18n as data.
- Output: `ourwork/converter/out-hotw-minotaur/`. It is also in the clone at `packs/hb/hotw-minotaur/`, so that `pnpm validate` sees it.
- Report: `converter/report.txt`.
- Test: `converter/minotaur_test.mjs` with `chars/minotaur5.yaml`.

**What was converted:**
- The Minotaur ancestry. Boosts, flaw, HP, size, speed, languages and vision are mechanical. The standardCopies wiring is by hand.
- The Horns unarmed attack, from the Strike rule element.
- The Glacier Cavern Minotaur heritage.
- **23 Minotaur ancestry feats.**
- Rule elements handled automatically:
  - FlatModifier: static, or roll-time with a predicate → a generated situational toggle.
  - ActiveEffectLike: skill-rank upgrade → the OCF training idiom; bulk addends; Lore override → a generated Lore skill plus a rank-by-level formula.
  - GrantItem → `grants`, by name match against OCF i18n.
  - Sense → senses grant.
  - Resistance → an incoming effect.
  - AdjustDegreeOfSuccess → `successToCrit` on skill-action tags.
  - MartialProficiency → `attacks.familiar`.
  - "Cast X as an innate spell" in the description → an innate grant.
  - Prerequisites "trained/expert in X", "<feat>" and "<heritage> heritage" → formulas.

**Results:**
- **25 items: 10 auto, 2 partial, 13 text-only.**
  - The text-only ones are action feats such as Friendly Nudge and Begin Stampede, which have no rule elements in Foundry either.
  - The partial ones are Minotaur Weapon Familiarity (critical specialization not mapped) and the ancestry itself.
  - Remaining TODOs: DamageDice (Goring Charge), ItemAlteration (Siphon Torment), and *claim curse*, which is missing from OCF.
- **OCF validator:**
  - First run: 11 errors, all actionable. Two were prerequisites naming heritages I hadn't converted. Nine were missing i18n keys (choice prompts, parent tag names, the generated lore's field names).
  - After fixing the converter: **17 packs validated, 0 errors, 0 warnings.**
- **Computed L5 Glacier Cavern minotaur fighter** (Minotaur Lore, Beast of Burden):
  - HP 80 = 10 + (10 + 4) × 5.
  - Str 4, Dex 3, Con 4, Cha −1 (the flaw).
  - Languages: Common + Giant. The converter maps Foundry "Jotun" to OCF's renamed "Giant".
  - Darkvision; Society and Stealth trained.
  - Minotaur Lore expert at L5, +9.
  - Bulk 13 / 18 (+4 / +4).
  - Horns: an expert unarmed attack at +13.
  - Cold damage 10 → 8 (resistance 2).
  - All correct.

**Estimate:**
- For feats, heritages and ancestries of a new book, a converter gives about 40–50% automatic mechanics, stubs plus text for the rest, and a small hand-fix list per book.
- New ancestries need about 15 minutes of hand wiring each.
- **Lore skills, situational toggles and setting-renamed IDs (languages) are the main friction points.**
- New classes remain a hand-authoring job, as the earlier review said.

---

## What to tell the coordinator

- **Verdict: adopt OCF as the engine** (vendor a pinned fork, with our patches upstreamed if possible) **and as the Pioneer test oracle.**
- **Required patches before relying on it:**
  - the situational-scope engine fix
  - the innate-cast guard in the pack
- **App work we should plan for:**
  - daily-preparation prompts for item modes
  - innate 1/day tracking
  - hp.current initialisation
  - displaying roll-time and situational effects, weaknesses and resistances from `sheet.effects`
  - a recipe-based homebrew editor
  - running the engine in a worker
  - avoiding the slow action-runner level-up path
