# Open Character Format (OCF): adoption evaluation

**Method:** I only read code and data. **Nothing from OCF or any other downloaded repository was installed or
executed.** I ran no npm, pnpm, node, tsx or vitest, and no test suites.

- **Source:** a full-history clone of `https://github.com/pixelqueue/opencharacter` at HEAD `1e3d8541`
  (2026-12-09), in `/tmp/ro_ocf/oc`.
- **Comparison data:** Foundry pf2e data in `/tmp/data/pf2e/repo/packs/pf2e`.
- **My scripts:** all in `/tmp/ro_scripts_ocf/`, run with `python3 -I`. They only read the repos' YAML and JSON as data.
  - `foundry_counts.py`
  - `ocf_classify.py`
  - `ocf_refs.py`
  - `foundry_rules_share.py`
  - `fdesc.py`
  - `conv_est.py`
- **Network:** the GitHub web pages, API and Actions pages were blocked for this session (403 from the session
  proxy). The npm registry could be reached.

---

## TL;DR verdict

**Adopt OCF as the engine, the character format and the Remaster core content, provisionally.** Before we commit, a
short execution spike in a sandbox has to pass. If it fails, fall back to *learn-from / adopt parts*: the spec design,
the stacking model and the `orc-2e` data as a source.

**Why adopt:**
- The architecture fits our requirements almost exactly:
  - data-driven rules
  - typed stacking
  - homebrew that changes the math
  - session state in the character file
  - Remaster-only content
  - Apache-2.0 code, so MIT code can depend on it
- The data quality is high on what I could check:
  - 3 of 3 hand-verified characters matched exactly.
  - About 20 hand-checked feats and heritages were correct where modeled.
- The content counts match Foundry for the three books almost one to one.

**Why only provisionally:**
- **Bus factor of 1.**
  - Two months old.
  - 102 of 103 human commits are by one person.
  - About 770k lines were added in 2 months, in bursts of 20–30 commits a day. That strongly suggests heavy AI
    assistance; this is my inference, not something the repo states.
- **The spec is 0.x and churns fast.** Spec 0.1 → 0.4 took 7 weeks.
- **The spec is large and intricate.** About 11k lines of spec docs.
- **Runtime performance is unverified.** The repo's own perf tests allow up to about 1.5 s to load `orc-2e`, under 3 s
  for a guided creation and under 5 s for a level-up.
- **About half of all feats are text-only.**
- **Coverage stops at PC1, PC2 and GM Core.**

---

## 1. Architecture, API, code quality, tests, CI

### Layout (monorepo, pnpm, TypeScript 7, vitest)

- `packages/engine`: 26,808 LOC TS in `src/`. This confirms the "~27k" figure.
  - Largest files:
    - `core/actions.ts` 4,940
    - `core/sheet.ts` 4,383
    - `check/formulas.ts` 2,275
    - `core/load.ts` 2,198
    - `core/changes.ts` 2,182
    - `core/upgrade.ts` 1,551
  - Runtime dependencies: only `semver` and `@opencharacter/spec`. There are no Node APIs, so it runs in a browser,
    Tauri or Electron.
- `packages/spec`: the spec docs.
  - 15 docs, about 11.2k lines.
  - 23 JSON Schemas (draft 2020-12), plus 13 schemas for the engine call I/O.
  - 15 "fixed set" data files: effect ops, stacking policies, change types, error codes, safety limits and others.
  - The conformance suite.
- `packages/text`: about 1.7k LOC. It turns engine output keys into localized text.
- `apps/web-editor`: the pack editor (§4).
- `packs/`: 16 game packs. OCF is **multi-system** (5e, Draw Steel, Mörk Borg and more), not PF2e-specific.
  - `packs/orc/2e`: 4,644 content YAML files and 64 rules files.
  - About 77k lines of YAML in `content/` and `rules/`, plus about 18k lines of i18n.

### Public API (`packages/engine/src/core/index.ts`)

| Call | What it does |
|---|---|
| `loadRuleset(packs)` | Loads packs into a ruleset. |
| `computeSheet(ruleset, character, competing?, links?, appliers?)` | Returns `values` (each with a breakdown and shown flag), `copies` (per-item computed values such as a weapon's attack bonus), `groups`, `effects`, `actions`, `situational`, `pending` choices, `offers`, `auras`, `issues` and `errors`. |
| `listOptions` | The options for a choice. |
| `applyChanges` | Typed changes: `adjust`, `set`, `addItem`, `applyEffect`, `removeEffect`, `setState`, `setHomebrew` and others. |
| `startAction` / `continueAction` | Pausable action runs for dice and choices: guided or random creation, level-up, Strike, cast, skill actions, daily preparations, turns. |
| `describeAction` | Describes an action. |
| `upgrade` / `checkRelease` | Migration of saved characters and homebrew between pack versions. |
| `createExport` / `readExport` | Exports. |
| `withHomebrew` | Layers a character's homebrew onto the ruleset. |
| `buildRelease` | Builds a pack release. |

### Evaluation model

- **Fields have formulas.** OCF has its own small expression language: lexer, parser, checker and evaluator, about
  2.5k LOC, with `@id` literals, ternaries and set membership with `in`.
- **Effects** change a target with `op`:
  - Ops: `set`, `add`, `multiply`, `atLeast`, `atMost`, `grant`, `rollModifier`, `tag`, `option`, `changes`, `action`
    and `params`.
  - Ops apply in a fixed stage order: set → add → multiply → atLeast/atMost.
- **Effect targets** can be:
  - a field
  - a tag-queried set of fields ("every check and DC")
  - rolls by tag, at roll time
  - incoming changes (resistance and weakness)
  - action choice or changes steps
  - listed actions
- **Stacking** works through `stackKey` plus a policy declared by the game: `addAll`, `highestOnly`, `lowestOnly` or
  `playerChooses`.
  - `orc-2e` declares `circumstance-bonus`, `status-bonus`, `item-bonus` and `potency-bonus` as highestOnly, and the
    matching penalties as lowestOnly. That is "each type has a key per sign".
  - Resistance is highestOnly and weakness lowestOnly.
  - Implementation: `Sheet.applyStacking` in `sheet.ts` around line 2832. It is clear and commented. Suppressed and
    competing instances are reported to the app.
- **Choices** come in several forms:
  - inline options, written values, or content queries (`from: {type, where}`)
  - `pick: n` and `unique` groups
  - slotted choices
  - `eligible` and `prerequisites` formulas
  - The effects of a choice can read `pick`.
- **Grants** add content, with `when`, `scope: applied` and `waivePrerequisites`.
- **Overrides and extends:** a content file with `override: <qid>` patches another pack's item. Arrays are replaced
  whole, which the spec marks *PROVISIONAL*. Content types and rules fields **cannot** be overridden.
- **Determinism:** character files hold only the player's choices and state, and everything is derived. Actions replay
  from the start on each answer, which is stateless. That is the reason for the multi-second level-up budget.

### Code quality (read, not run)

- Strict TS and consistent style.
- Heavily commented, spec-referencing code. The comments explain why.
- Typed error codes.
- Safety limits for untrusted files.
- Minor inefficiencies, for example quadratic array spreads in `applyStacking`.
- It is dense, very feature-rich code. Owning a fork would mean understanding about 27k LOC plus the spec.

### Tests

- 117 `*.test.ts` files with about 664 `it`/`test` declarations.
- A language-neutral conformance suite in `packages/spec/tests/cases` with **2,526 `expected.yaml` cases**:
  - 523 sheets, 93 of them `orc-*`
  - 1,362 actions, 187 `orc-*`
  - 368 changes, 22 `orc-*`
  - 156 loads
  - 83 upgrades
  - 40 options
  - 28 formula files
- `examples.test.ts` only checks that every example character computes **without errors**. The expected *values* for
  the 19 `orc-*` example characters live in the conformance sheet cases that mirror them. For example,
  `sheets/orc-champion-aldric` uses the same character file as `examples/characters/orc-aldric.yaml`. An earlier note
  said the expected values were "in comments"; that is only partly right.
- One of the 19 examples, `orc-corvin`, has no mirrored case. `orc-sf-*` are Starfinder.
- Sampled tests:
  - `homebrew.test.ts`: a homebrew weapon gets its type's actions, a homebrew skill joins class picks and
    prerequisites, and `applyChanges`/`continueAction` keep the homebrew.
  - The `conformance/run.ts` runner validates case keys strictly.

### CI

- `.github/workflows/ci.yml` runs on every push to main and on every PR:
  - lint and typecheck
  - vitest sharded 3 ways on Node 26
  - the full test suite on Node 22 and on Node 24
  - `build:packs`, `release:check`, the upgrade-fixture test and `build:website`
- **I could not see the pass/fail evidence.** The badge, the Actions pages and the API were blocked for this session.
- **Indirect evidence that tests pass:** `release.yml` runs `pnpm release` (`= pnpm check && pnpm build &&
  release:check`, where `check` = lint + typecheck + **test** + validate) *before* `changesets/action` publishes.
  - npm shows `@opencharacter/engine`, `spec` and `orc-2e` 0.4.1 published 2026-12-09 with SLSA provenance
    attestations.
  - Earlier releases: 0.1.0 on 10-16, 0.1.1 on 10-20, 0.2.0 on 10-22, 0.3.0 on 10-24 and 0.4.0 on 11-02.
  - So the full test suite passed on main at least at each release commit.
- npm downloads: `@opencharacter/engine` had 3,114 in the last month (2026-11-16 to 12-15).

---

## 2. Content depth of orc-2e vs Foundry (PC1 + PC2 + GM Core)

Foundry items were filtered by `system.publication.title` ∈ {Pathfinder Player Core, Player Core 2, GM Core}.

| Type | OCF orc-2e (files) | Foundry | Note |
|---|---|---|---|
| Ancestries | 16 | 16 | ✓ |
| Heritages | 106 | 106 | ✓ |
| Backgrounds | 64 | 63 | ✓ (one is split or extra) |
| Classes | 16 | 16 | ✓ |
| Class features | 222 `features/` + 195 `classes/` subfiles | 341 | Different granularity: OCF splits instincts, rackets and similar into files |
| Feats: ancestry | 403 | 403 | ✓ exact |
| Feats: general | 31 | 31 | ✓ exact |
| Feats: skill | 154 | 176 | OCF says "all"; Foundry also files some archetype or variant feats as skill |
| Feats: class + archetype | 896 class + 331 archetype + 15 spellcasting = 1,242 | 1,207 | OCF repeats multi-class feats per class |
| Feats total | 1,830 | 1,817 | ≈ |
| Spells (cantrip / rank 1–10 / focus) | 630 (48 / 377 / 205) | 628 (48 / 377 / 203) | ✓ |
| Rituals | 32 | 32 | ✓ |
| Weapons | 222 | 218 | ✓ |
| Armor / shields | 31 / 25 | 35 / 26 | ≈ |
| Consumables | 390 | 392 | ✓ |
| Worn / held / staves / wands / runes / materials | 154 / 54 / 54 / 53 / 72 / 43 | (in equipment 391) | ≈ |
| Conditions | 33 | 43 | Foundry counts variants |

### Machine-readable mechanics

I classified each item by whether its YAML has `effects`, `actions`, `choices`, `grants`, `standardCopies` and so on,
beyond `fields`, `tags` and `prerequisites`.

- **Feats:** 730 have their own mechanics, and 152 more are referenced by rules or class features (for example skill
  feats wired into skill actions).
  - That makes **882 / 1,830 (48%) with machine-readable effects**.
  - 534 are text plus prerequisites only.
  - 414 are bare stubs (name, level, traits).
  - For comparison, Foundry has rule elements on 800 / 1,817 (44%) of the same feats.
- **Feats by category, own mechanics only:**

  | Category | Share |
  |---|---|
  | Ancestry | 61% |
  | Archetype | 54% |
  | Oracle | 69% |
  | General | 48% |
  | Bard / witch | ~40% |
  | Barbarian / champion / monk | ~35% |
  | Ranger / swashbuckler / sorcerer | ~30% |
  | Druid / cleric / alchemist / fighter / wizard / rogue / skill | ~20% |
  | Investigator | 7% |

- **Other content types:**
  - Heritages 71%.
  - Class features 86%.
  - Conditions 91%.
  - Runes, staves, wands and materials 100%.
  - Worn items 72%.
  - Consumables 30%.
- **Spells:** 21% have effects or grants. Most spells still carry structured fields such as damage, defense, basic save,
  area and heightening, and the generic `cast-spell` action uses those. Weapons and armor are likewise
  "fields-driven".
- **Rules text:** paraphrased, in `i18n/en/*.yaml`. Feat and class-feature descriptions are mostly **one-sentence
  paraphrases**. Spell text is fuller (degrees of success and heightening are included). This is not the official
  wording.

### Hand-check of feats and heritages against Foundry rules text

Checked against the PC1/PC2 text and rule elements from Foundry.

| Item | OCF model | Verdict |
|---|---|---|
| Toughness | hp.max +level; recovery DC −1 (→ 9 + dying) | ✓ |
| Fleet | speed +5 | ✓ |
| Incredible Initiative | +2 circumstance to Perception rolls when `situational.initiative` | ✓ |
| Canny Acumen | chosen save or Perception rank ≥ expert, master at 17 | ✓ |
| Diehard | `dying.base` +1 (die at 5) | ✓ |
| Armor Proficiency | next category trained, expert at 13 | ✓ |
| Untrained Improvisation | level−2 / −1 at 5 / level at 7, untrained skills | ✓ (same as Foundry formula) |
| Breath Control | +1 circumstance and success→crit vs inhaled (situational) | ✓ |
| Hefty Hauler | encumbered/max Bulk +2 | ✓ |
| Mountain's Stoutness | +level HP; recovery DC −1, or −3 with Toughness (→ 6 + dying) | ✓ |
| Dwarven Doughtiness | extra −1 frightened at turn end (total 2) | ✓ (Foundry doesn't automate this) |
| Nimble Elf | speed +5 | ✓ |
| Unburdened Iron | ignores armor speed penalty; −5 off the encumbered penalty | ◐ only the encumbered case, not "any other penalty" |
| Athletic Might | success→crit on Climb/Swim | ✓ |
| Peerless Form | +2 status Fort and Will | ✓ |
| Hunter's Aim | +2 circumstance attack on its Strike | ✓ (concealed/cover part is text) |
| Sly Striker | 1d6 (2d6 at 14 with ≥3 sneak dice) precision vs non-off-guard, sneak-attack-eligible weapons | ✓ |
| Divine Health | +2 status, success→crit vs disease/poison; crit-fail→fail at level ≥ 9 (Sacred Body proxy) | ✓ (aura +1 for allies not modeled) |
| Fortissimo Composition | +1 Focus Point, grants the spell | ✓ |
| Animal Skin | expert unarmored; +2 item AC (+3 if Fort legendary, a Greater Juggernaut proxy) while raging and unarmored | ✗ **missing the Dex cap +3** (Foundry has `DexterityModifierCap`) |
| Adrenaline Rush | +2 Bulk while raging | ◐ missing +1 status Athletics for lift/Escape/Force Open |
| **Agile Grace** | text only | ✗ **numeric rule not modeled** (MAP −3/−6 for agile); Foundry has it |
| Strong-blooded / Arctic Elf heritages | resistance ½ level (min 1) as an incoming effect | ✓ (affliction-stage part text-only) |
| Hold-Scarred Orc | `hp.ancestry` +2, grants Diehard | ✓ |
| Rock Dwarf | +2 circumstance vs forced movement saves | ◐ the "+2 to Fort/Reflex DC vs Shove/Trip" part isn't modeled |
| Whisper Elf | keen-eyes flat-check DCs | ◐ Seek bonus is text |

**Summary:** no incorrect numbers were found in modeled effects. Gaps are omissions or partial modeling. The README
lists many of them under *Limitations* / *Text only*.

**Caveat on resistances:** they are modeled only as incoming-damage effects, so there is no `resistances` sheet field.
To *display* "Resistance poison 2", an app must read them from `computeSheet().effects`.

---

## 3. Expected values: hand-verified characters

### Aldric (`sheets/orc-champion-aldric`)

L3 woodland elf champion (justice), artist background, chain mail, Toughness.

| Value | Hand calculation | Result |
|---|---|---|
| Attributes | Str 3, Dex 2, Con 1, Int 1, Wis 1, Cha 1 (from the boost trail) | ✓ |
| HP | 6 + (10 + 1) × 3 + 3 (Toughness) = 42 | ✓ |
| AC | 10 + min(Dex 2, cap 1) + trained (2 + 3) + 4 = 20 | ✓ |
| Spell DC | 10 + 5 + Cha 1 = 16 | ✓ |
| Retributive Strike ally resistance | 2 + level = 5 | ✓ |
| Fort / Will rank | expert | ✓ |

### Grusha (`sheets/orc-barbarian-grusha`)

L1 hold-scarred orc fury barbarian, hide armor, greataxe.

| Value | Hand calculation | Result |
|---|---|---|
| HP | 10 + 2 + 12 + 2 = 26 | ✓ |
| AC | 10 + 2 (hide cap 2) + 3 + 3 = 18 | ✓ |
| Fort | 7 (expert) | ✓ |
| Ref | 5 | ✓ |
| Will | 6 (expert) | ✓ |
| Perception | 6 (expert) | ✓ |
| Class DC | 10 + 3 + 4 = 17 | ✓ |
| Athletics | 7 (Str requirement met, so no check penalty) | ✓ |
| Speed | 25 (Str 2 meets hide's requirement, so −5 → 0) | ✓ |
| Rage damage | 3 (fury: "from 2 to 3", Foundry text) | ✓ |
| Feats held | Diehard (heritage) and Intimidating Glare (warrior) | ✓ |
| Greataxe attack | Str 4 + 3 = +7 | ✓ |
| Damage modifier | +4 | ✓ |

### Pip (`sheets/orc-rogue-pip`)

L1 gutsy halfling thief rogue, leather armor.

| Value | Hand calculation | Result |
|---|---|---|
| Attributes | Str −1, Dex 4, Con 2, Int 2, Wis 1, Cha 1 | ✓ |
| HP | 6 + 8 + 2 = 16 | ✓ |
| AC | 10 + 4 + 3 + 1 = 18 | ✓ (leather: +1, cap 4, check −1, Str 0, matching Foundry) |
| Fort | 5 | ✓ |
| Ref | 9 (expert) | ✓ |
| Will | 6 (expert) | ✓ |
| Perception | 6 | ✓ |
| Class DC | 17 | ✓ |
| Stealth / Thievery | 3 + 4 − 1 (Str −1 < 0, so the check penalty applies) = 6 | ✓ |
| Double Stealth training | frees a training to Medicine | ✓ |
| Rapier | +7 to hit | ✓ |
| Damage | 1d6 + 4 | ✓ |

- **No discrepancies in 3 of 3 characters.**
- Pip's rapier damage is the sheet's `damageStr −1` plus the thief racket's roll effect `+ (Dex − Str)`, which gives
  1d6 + 4. An app showing a static "Strike: +7, 1d6+4" line must therefore use roll summaries or actions, not only sheet
  fields.

---

## 4. Homebrew: format, examples and ergonomics

There are two routes:

1. **Character-embedded `homebrew:` section.** It loads as reserved pack `homebrew`, resolves references through the
   pinned packs, and can add content, fields, actions, effects and situationals.
   - It **cannot** override pinned content or change settings (`homebrew-not-allowed`).
2. **Standalone add-on pack.** It depends on `orc-2e` and can add content, `extendEnums` and `extendChoices`, and can
   `override` or `hide` *content items*.
   - Content types and rules fields cannot be overridden by any pack. Deep changes mean editing or forking the
     `orc-2e` YAML, which counts as a "code-layer" change and matches the user's Q5 answer.

I wrote the examples below by following the schemas and existing `orc-2e` patterns. They were **not validated by
running anything**.

```yaml
homebrew:
  defaultLanguage: en
  content:
    # (a) Feat: become trained in one skill, and +1 circumstance bonus to a second skill you pick.
    - id: feats.streetwise-savant
      type: feat                         # resolves to orc-2e:feat
      fields: { level: 1, category: skill, skills: [skill] }
      prerequisites:
        - { id: int, when: 'attributes.int.mod >= 1' }
      choices:
        - id: trained-skill
          unique: skill-training          # shares the exclusivity group with Skill Training etc.
          from:
            values: { formula: skills.offered }
            where: "!(value in skills.trained) && !(value in skills.chosen) || value in choice.picks"
          effects:
            - { target: skills.chosen, op: grant, value: { formula: pick.value } }
        - id: favored-skill
          from:
            values: { formula: skills.offered }
          effects:
            # every field tagged 'skill' and the picked skill's tag = that skill's modifier
            - target: { fields: { where: "'skill' in item.tags && pick.value in item.tags" } }
              op: add
              value: 1
              stackKey: circumstance-bonus   # highestOnly per orc-2e settings

    # (b) Worn item with an item bonus (the worn type's effectsWhen gates invested items on worn + invested)
    - id: worn.gloves-of-the-cutpurse
      type: worn
      tags: [trait.invested, trait.magical]
      fields: { level: 4, price: 90, bulk: 0.1, usage: gloves }
      effects:
        - { target: skills.thievery.mod, op: add, value: 1, stackKey: item-bonus }
        - { target: skills.deception.mod, op: add, value: 1, stackKey: item-bonus }

    # (c) Heritage: +2 ancestry HP, fire resistance half level (min 1), low-light vision
    - id: heritages.emberkin-human
      type: heritage
      fields: { ancestry: ancestries.human }   # resolves to orc-2e:ancestries.human
      effects:
        - { target: hp.ancestry, op: add, value: 2 }
        - target: { incoming: { fields: [hp.current], tags: [damage.fire] } }
          op: add
          stackKey: resistance
          value: min(-incoming.amount, max(1, floor(level / 2)))
          when: incoming.amount < 0
        - { target: senses, op: grant, value: { tag: sense.low-light-vision } }
  i18n:
    en:
      feats.streetwise-savant.name: Streetwise Savant
      feats.streetwise-savant.description: ...
      worn.gloves-of-the-cutpurse.name: Gloves of the Cutpurse
      heritages.emberkin-human.name: Emberkin
```

### Ergonomics

- **Simple bonuses are pleasant.** A `target`, `op`, `value` and `stackKey` line each.
- **Anything beyond that needs the formula language and knowledge of the pack's internal field and tag vocabulary.**
  Examples: `skills.offered`, `skills.chosen` vs `skills.trained`, the `unique: skill-training` groups, and the
  "resistance is a negative-damage add capped at the damage" idiom.
- **Resistance is unintuitive** to hand-author. A UI or "recipe" layer would help: "resistance X to type Y" expanding
  to this YAML.
- **Non-technical users need a form-based homebrew UI.** OCF's validation errors are typed and keyed, which helps.

### Pack editor (`apps/web-editor`)

- About 3k LOC: React 19 + Vite. A localhost server reads and writes `.yaml` under `packs/`.
- Features:
  - a pack tree
  - item forms generated from the content type's fields
  - schema-generated forms for effects, actions and choices, following `$ref`, unions and `if`/`then`
  - live formula checking
  - a translations table
  - `pnpm validate` after save
  - a preview that computes an example character
  - a git diff view
- It is a dev tool for repo authors, explicitly private and never published. It is useful as a design reference or a
  starting point for our in-app homebrew editor (Apache-2.0), but it is not an end-user homebrew UI.

---

## 5. Session-state support

The character file holds inputs and state. The `orc-2e` rules define:

- **Hit Points:**
  - `hp.current`: an input with `max: hp.max` and `absorbedBy: [hp.temp]`, so damage goes through temp HP first.
  - `hp.temp`
  - Dying, wounded and doomed are modeled. Reaching 0 HP gives the `knocked-out` follow-up, and there are
    `recovery-check` and `lose-dying` actions.
- **Conditions:**
  - Applied content in `applied:`, with a `state.value`, for example
    `{ id: frightened, source: orc-2e:conditions.frightened, state: { value: 2 } }`.
  - All Player Core conditions are present, with numeric effects (status penalties on every check and DC, off-guard
    AC, and so on).
  - Valued conditions keep the higher value on re-apply.
  - `end-turn` lowers frightened.
  - Conditions that include others (unconscious gives blinded + off-guard) grant those.
  - Persistent damage runs as its own action with the DC 15 flat check.
- **Spell slots:** `spellSlots.rank{N}.used`, plus archetype slots. Casting decrements them; `daily-preparations` and
  `prepare-spells` reset them.
- **Focus points:** `focus.points` (computed max 3) and `focus.spent` (input). Refocus is an action.
- **Hero points:** `heroPoints`, an input from 0 to 3 with default 1. Spending one is an option on `check.reroll`.
- **Turns:**
  - `start-turn`, `end-turn` and `turn-boundary` handle MAP reset, actions per turn (quickened, slowed, stunned) and
    durations (`next-start`/`next-end`).
  - Durations are informational. The **app** owns time and rests.
- **Other state:** per-item state such as shield damage, invested, broken and wand used, and per-pick state such as
  daily uses.

**Verdict:** this is fully sufficient for "basic live session tracking", and more.

---

## 6. Effect model vs Foundry rule elements; converter feasibility

### Situational and predicated bonuses

- OCF uses `when:` formulas over sheet state (`rage.active`, `armor.category`, `conditions.x`) and over **situational
  choices**.
  - About 94 `situational.*` flags exist in `orc-2e`, for example `againstPoison`, `againstFear`, `initiative`,
    `offGuardTarget` and `fortune`.
  - The player or app toggles them at roll time, and `computeSheet().situational` lists them.
- Foundry infers context automatically from roll options (`item:trait:poison`, `target:condition:off-guard`). OCF
  needs the app or player to say "this save is against poison". That is a UX burden but simpler semantics.

### Rule-element mapping (rough)

| Foundry rule element | OCF equivalent |
|---|---|
| FlatModifier (selector → tag-queried fields, type → stackKey, predicate → when/situational) | `add` effect |
| ActiveEffectLike | field `add`/`set`/`atLeast`; needs a path→field mapping table |
| GrantItem | `grants` |
| ChoiceSet | `choices` |
| Resistance / Weakness / Immunity | incoming effects / immunities |
| Sense / BaseSpeed / ActorTraits | grant/add on `senses` / `speed.*` / `traits` |
| AdjustDegreeOfSuccess | tallies (`successToCrit`, `critFailToFail`, `degreeShift`) |
| Strike | `standardCopies` |
| ItemAlteration | kept templates |
| DamageDice | roll `add` with dice |
| MultipleAttackPenalty | no clean generic equivalent seen (MAP is the Strike action's `part.map`) |
| RollOption toggles | situational choices or inputs |

### Scale of the work

Remaster-flagged content *outside* the three core books, in Foundry:

| Pack | Text-only | "Easy keys, simple predicates" | Easy keys, complex predicates | Needs hand work (ItemAlteration, AE-Like paths, RollOption logic, etc.) |
|---|---|---|---|---|
| Feats | 2,034 | 355 | 54 | 725 |
| Class features | 123 | 108 | 12 | 232 |
| Heritages | 16 | 59 | 13 | 57 |

Equipment: 2,397 have no rules. Most of these are field-driven stats, which convert mechanically.

**Estimate:**
- A converter could auto-produce:
  - stubs plus text for about 60–65% of feats
  - simple effects for about 12% more
  - leaving about 20–25% for hand authoring
- **New class chassis cannot be auto-converted.** These are Kineticist, Thaumaturge, Magus, Summoner, Inventor,
  Gunslinger, Psychic, Exemplar, Animist, Commander, Guardian and others. Each OCF class is about 1–2k lines of
  hand-built YAML (rules, features and feats).
- **Other converter problems:**
  - Foundry prerequisites are free-text strings and need parsing.
  - IDs must be mapped by name. OCF renames some setting-named rules items, for example "Fey Realm Adept" and the
    languages.
- **Overall difficulty:** moderate for feats, items and heritages; hard for classes. Plan for weeks per major book with
  classes, not days.

---

## 7. Licensing, maintenance and bus factor

### Licenses

- Root `LICENSE`: **Apache-2.0**.
- `packages/engine`, `spec` and `text`: `"license": "Apache-2.0"`.
- There is **no NOTICE file**, so we only keep the LICENSE and copyright headers.
- The engine depends only on `semver` (ISC). It is compatible with an MIT app.
- `packs/LICENSE`: CC0 1.0. This covers original packs.
- `packs/orc/2e`: `"license": "SEE LICENSE IN LICENSE"`. `pack.yaml` has `license: ORC` with `credit` and `notices`.
  - The pack LICENSE (54 lines) carries the ORC Notice, the Attribution, Reserved Material and Expressly Designated
    notices, plus a trademark line.
  - Rules text is paraphrased, and setting proper nouns are removed or renamed.

**Exact orc-2e notices (`pack.yaml`):**

> **ORC Notice:** This product is licensed under the ORC License located at the Library of Congress at TX 9-307-067
> and available online at various locations including paizo.com/orclicense, azoralaw.com/orclicense, and others. All
> warranties are disclaimed as set forth therein.
>
> **Attribution (credit):** This product is based on the following Licensed Material: Pathfinder Player Core © 2023
> Paizo Inc., Designed by Logan Bonner, Jason Bulmahn, Stephen Radney-MacFarland, and Mark Seifter. Authors:
> [PC1 author list]; Pathfinder GM Core © 2023 Paizo Inc., Designed by Logan Bonner and Mark Seifter. Authors:
> [GMC author list]; Pathfinder Player Core 2 © 2024, Paizo Inc.; Authors: [PC2 author list]. If you use our Licensed
> Material in your own published works, please credit us as follows: Open Character Format, orc-2e pack, © 2026 the
> Open Character Format contributors.
>
> **Reserved Material:** Reserved Material elements in this product include all elements designated as Reserved
> Material under the ORC License; the names "Pathfinder" and "Paizo" appear only in the attribution, to identify the
> Licensed Material.
>
> **Expressly Designated Licensed Material:** This product contains no Expressly Designated Licensed Material.
>
> (LICENSE adds:) Pathfinder and Paizo are trademarks of Paizo Inc. This pack is not affiliated with or endorsed by
> Paizo Inc.

The full author lists are in `/tmp/ro_ocf/oc/packs/orc/2e/pack.yaml`.

**Implication for us:**
- Our code can be MIT and can depend on the Apache-2.0 engine.
- The pack data and anything we derive from it stays under ORC, with these notices passed on.
- Apps "must pass on" `credit` and `notices` (README).

### Maintenance

- **Timeline:** the first commit is 2026-10-15, a single 366,642-line import ("let's get this thing started"), so
  earlier development history is hidden.
- **Commits:** 139 in total.
  - 102 by Mitchel Pigsley
  - 1 by Jack Lawson (an engine fix)
  - 29 by dependabot
  - 7 by the release bot
- **Activity is very bursty:** 31 commits on 10-21, 19 on 11-01 and 21 on 11-02. It was quiet from 11-03 to 11-23 and
  after 12-09.
- About 770k lines added in 2 months by one author, together with `AGENTS.md` ("written for people and agents alike"),
  points strongly to heavy AI assistance. This is my inference; no co-author trailers say so.
- **Process maturity is high for its age:**
  - DCO
  - changesets
  - npm provenance
  - upgrade scripts with fixtures
  - issue templates (rules-error, spec-change)
  - a docs site
- **Spec churn:** 0.1.0 (10-16) → 0.4.0 (11-02) → 0.4.1 (12-09). The `orc-2e` pack has upgrade scripts 0.1→0.2→0.3,
  and characters carry `specVersion` and migrate via `upgrade()`.
- **Bus factor: 1.**
  - Stars and forks could not be re-checked; an earlier note said 5★ and 1 fork.
  - One listed adopter: "Realms of Shod". Its relationship to the maintainer is unknown.
- **Mitigation:** vendor (fork) the engine and the `orc-2e` pack at a pinned tag. Everything is Apache/ORC, so we can
  maintain it ourselves if upstream stops, and the conformance suite protects us when we change the engine.

---

## Fit against our requirements

| Requirement | Fit |
|---|---|
| MIT for our code | ✓ The engine is Apache-2.0 and the pack is ORC (data stays ORC) |
| Desktop-first | ✓ The TS engine has no Node APIs, so Tauri/Electron work. Load and perf budgets: verify in the spike |
| Remaster first | ✓ Exactly PC1, PC2 and GM Core. Legacy content is deliberately absent, so legacy "modules" would be our own packs |
| Homebrew that affects math | ✓ Strong: embedded or add-on packs, typed stacking, item overrides. Deep core changes mean editing YAML (acceptable per Q5) |
| Session tracking | ✓ HP/temp/dying, conditions with values, slots, focus, hero points, turns |
| Multiple characters | ✓ One file per character; exports carry rosters |
| Content beyond the 3 books | ✗ None. Needs a converter plus hand work, and new classes are hard |
| Pathbuilder import | ✗ Not provided. Mapping by name, with friction from renamed setting terms |
| Setting deities, companions/familiars | ✗ Deities are Reserved Material and left out (custom deity only). Companions are not modeled |
| Full rules text | ◐ Paraphrased; feat text is short |

---

## Recommended next step (needs user approval: it runs their code)

Run a sandboxed spike, about 1 day, in a throwaway container:

1. `pnpm install --frozen-lockfile` and `pnpm check`. Confirm the 2,526 conformance cases pass.
2. Time `loadRuleset([orc2e])` and `computeSheet` on `orc-valeria` and `orc-tessaly`, plus a level-up, and judge
   whether it is fast enough for interactive session use.
3. Write the three homebrew examples above into a character and confirm the numbers move as expected.
4. Rebuild the user's real character in OCF from their Pathbuilder data, when it is available, to find missing
   content.

If this passes: adopt OCF (vendored), build our MIT UI on top, and start a Foundry→OCF converter for whichever
expansion books the campaign uses.

### Open questions for the user

1. Which books, beyond PC1, PC2 and GM Core, do your campaign and character use? This decides whether OCF's coverage
   gap is small or large.
2. May a sandboxed spike *run* OCF's code and tests? So far everything has been read-only by rule.
3. Are paraphrased, short rules texts OK? Or do you want full official text imported (ORC Remaster text exists in
   Foundry and AoN data)?
4. Do you need Golarion deities, or animal companions and familiars? Neither is in OCF.
