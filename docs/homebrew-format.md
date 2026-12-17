# Homebrew source format

Homebrew is written as a small directory of YAML (or JSON) files and compiled to the content pack format the engine loads (`content/packs/<pack>/`). The compiler generates ids, slugs, sources and rich text, expands shorthand rules and checks everything. It lives in `packages/interop/homebrew` ([ADR 0008](decisions/0008-homebrew-source-format.md)).

The owner's campaign homebrew ([HB-1 to HB-5](homebrew-test-cases.md)) is the worked example: [`content/homebrew-examples/our-campaign/`](../content/homebrew-examples/our-campaign/). Its tests are in `packages/interop/homebrew/src/homebrew-test-cases.test.ts`.

## Compiling

```sh
bun packages/interop/homebrew/src/cli.ts content/homebrew-examples/our-campaign [<output-directory>]
```

- The CLI loads the core rules and every official pack the sources name.
- It compiles and checks the pack, and prints each problem as `file › entry › path: message`.
- It exits 1 if there are problems, and writes nothing in that case.
- With an output directory, it writes `pack.json` and one `<kind>.json` per kind.
- **The output is build output: never commit it.** Commit the sources.

In code, `compileHomebrew(source, base)` from `@pioneer/interop/homebrew` does the same:
- It returns `{ ok: true, files, contents, pack }` or `{ ok: false, problems }`.
- `base` is a `ContentRegistry` holding the packs references may name.
- `readHomebrewSource` and `officialContent` (in `@pioneer/interop/homebrew/node`) read a directory and load official packs.

## Layout

```
our-campaign/
  pack.yaml        # the manifest
  feat.yaml        # entries of one kind per file: feat, spell, equipment, deity, effect, ...
  spell.yaml
```

- **File name:** gives the kind of its entries. Singular or plural works (`feat.yaml`, `feats.yaml`). Any content kind is allowed (`ancestry`, `heritage`, `background`, `class-feature`, `action`, `condition`, ...).
- **Other names:** a file with another name (e.g. `misc.yaml`) needs `kind:` on each entry.
- **File contents:** a list of entries, or an object with `entries:`.
- **Formats:** `.yaml`, `.yml` and `.json` are read.

### `pack.yaml`

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Pack id, lowercase words joined by hyphens. Also feeds every entry id, so don't change it once characters use the pack. |
| `title` | yes | Display name. |
| `publisher` | no | Defaults to `Homebrew`. |
| `author` | no | User id (UUID) of the author. Defaults to the local user. |
| `license` | no | Always `homebrew` (the default). It is the licence metadata every pack carries. |
| `namespaces` | no | Extra roll option namespaces, as `name: known` or `name: situational`. Rarely needed; modes need none (below). |

Unknown fields are errors.

## Entries

```yaml
- name: Frostbreath Lineage      # required
  level: 5
  traits: [gnome]
  description: |
    You add [[spell:breathe-frost]] to your spellbook.
  rules:
    - key: ListSpells
      entry: wizard
      spells: ["@ref spell:breathe-frost"]
  data:
    category: ancestry
```

- **`name`:** required.
- **`slug`:** defaults to the name, lowercased, with accents dropped and words hyphenated: `Gloam (Pet Slime)` becomes `gloam-pet-slime`.
  - The stored slug is `<kind>:<slug>`, and the id is derived from the pack id and that slug.
  - Renaming an entry changes its id. Give a `slug:` to keep the id stable across renames.
- **Defaults:** `rarity: common`, `traits: []` and `rules: []`.
- **Sources:** set to homebrew by the author.
- **Kind-specific fields:** `level`, `data` and the like are as in the pack format (see the official packs for each kind's `data`). The compiler reports every field the content schema refuses, by path.
- **Duplicate slugs:** two entries with one slug are an error.

### References: `@ref`

- **Where:** anywhere inside `rules` or `data`.
- **What it does:** a string `"@ref <reference>"` is replaced by the id of the entry it names.
- **Forms:**
  - `@ref player-core/spell:electric-arc` names an entry of another pack (`<pack>/<kind>:<slug>`);
  - `@ref spell:breathe-frost` names an entry of this pack.
- **Errors:** a reference that names nothing is reported. The CLI loads any official pack a reference names.

### Copies: `clone` and `set`

```yaml
- name: Breathe Frost
  clone: player-core/spell:breathe-fire
  rarity: uncommon
  traits: [cold, concentrate, manipulate]
  set:
    data.area.size: 20
    data.damage.0.damageType: cold
```

- **`clone`:** copies an entry (its level, traits, `data`, rules and description), except its identity: id, pack, slug, sources and licence.
- **Overrides:** fields given beside `clone` replace the copy's.
- **`set`:** edits single paths of the copy. Path segments are dotted; numbers index lists. A path the copy lacks is an error, so typos don't add new fields.

### Descriptions

A description is text in a small Markdown subset, converted to the rich text the app renders:

- **Blocks:**
  - paragraphs, separated by blank lines;
  - headings `#`, `##` and `###`;
  - `---` for a rule;
  - lists of `- `, `* ` or `1. ` lines (every line of the block).
- **Emphasis:** `**strong**`, `*em*` and `_em_`.
- **Links:** `[[player-core/spell:electric-arc]]` or `[[spell:breathe-frost|label]]` link to an entry. Unresolved links are errors.
- **Action glyphs:** `[one-action]`, `[two-actions]`, `[three-actions]`, `[reaction]` and `[free-action]`.

Rich text already in the pack format (a list of nodes) is taken as is.

## Rules

Each rule is either a rule element, written with its `key` exactly as the pack format has it, or one of the shorthands below. Everywhere, `when:` is the rule's predicate.

- **Writing predicates:** as Foundry does, a list of statements. A statement is an option, `{ or: [...] }`, `{ and: [...] }`, `{ not: ... }` or `{ gte: [option, n] }`.
- **Storage:** the compiler converts every `predicate`/`when` (including nested ones, such as suboptions') to the table form packs store.

### `bonus`: a flat modifier

```yaml
- bonus: 1
  type: status            # required: status, circumstance, item or untyped
  to: [skill-check, perception]
  when: [action:trait:downtime]
  label: Blessing of the Quiet Harvest (downtime)
```

- **What it is:** a `FlatModifier` on the selector or selectors in `to`.
- **`type`:** required, so the author decides how it stacks (HB-4: status, like *bless*).
- **Unconditional or conditional:**
  - A bonus whose `when` reads only facts of the character applies or not.
  - One whose `when` reads situational options (an action's traits, an effect's traits, `inflicts:`...) is shown as a conditional line on the sheet, and is not added to the total until it is claimed for a roll.

### `proficiency`: a rank

```yaml
- proficiency: skill:deception
  rank: trained           # default
  when: [option:gloam-mode:mirror]
```

- **What it is:** a `Proficiency` rule element. It raises the rank while its predicate holds and never lowers it.
- **Where it works:** on items and effects as well as in the build (E3). An invested item's proficiency applies while invested; an effect's while the effect is on.

### `mode`: a daily mode, or any choice the player switches in play

```yaml
- mode: gloam-mode
  label: "Gloam: daily mode"
  choices:
    mirror: Mirror Skin
    sticky: Sticky Skin
```

- **What it is:** a toggle (`RollOption`, toggleable) setting `option:gloam-mode`, with one suboption per choice. `choices` may be a map (value: label) or a list.
- **Default:** it is on by default (`on: false` to start off), and the first choice is in force until the player picks another on the sheet.
- **Reading a choice:** predicates read the choice as `option:gloam-mode:mirror`.
- **Choices not in force (F2):** while the mode is on, the choices not in force read **false**, not unknown.
  - Rules of the other mode are therefore inactive, not shown as conditional.
  - No namespace declaration is needed.
  - While the mode is off, its choices read unknown, as for any situational option.
- **Typos:** a predicate naming a choice the mode lacks (`option:gloam-mode:mirorr`) is an error.

### Rule elements worth knowing

- **`ListSpells` (F1):** adds spells to a caster's list, so they can be prepared or cast in that caster's slots.
  - Name the spellcasting entry (`entry: wizard`) or every entry of a tradition (`tradition: arcane`); exactly one of the two.
  - Spells are `@ref`s (up to 16).
  - Uncommon, rare or other-tradition spells become selectable as if on the list. For a wizard, this is the spellbook.
  - It is read from the build (feats, features, ancestries, heritages, backgrounds, classes, archetypes and deities). On an item or effect it is an error, because it would do nothing.
- **`SpellcastingEntry` + `InnateSpells`:** innate spells (HB-1).
- **`Weakness`, `Resistance`, `GrantItem`, `ChoiceSet`, `RollOption`, `AdjustModifier`, ...:** as in the official packs.

## Validation

Nothing is dropped silently. The compiler reports, with file, entry and path:

- **Manifest and entries:**
  - unknown manifest fields;
  - a pack id that is not a slug;
  - files whose name is no kind, when an entry gives none;
  - duplicate slugs.
- **References and copies:**
  - `@ref`, `clone` and `[[...]]` references that name nothing;
  - `set` paths the copy lacks.
- **Shorthands:**
  - unknown shorthand fields;
  - a missing `type` or `to` on a bonus;
  - a rule with neither a `key` nor exactly one shorthand.
- **Rules and predicates:**
  - predicates that are not predicates;
  - every refusal of the content schemas, e.g. an unknown rule element key, a bad selector, or ListSpells naming both an entry and a tradition;
  - `ListSpells` on a kind the build doesn't read.
- **Roll options:**
  - a predicate reading a suboption its toggle lacks;
  - an option in a namespace the pack itself declares known that nothing in the pack sets;
  - a namespace the pack declares that the loaded packs declare differently.

An entry whose references or shorthands already failed is not also run through the content schema, so one mistake gives one message.
