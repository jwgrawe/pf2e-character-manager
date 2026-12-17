# UX direction

Owner feedback from 2026-12-17, after the first builder screenshots. It is the design brief for the next UI iterations.

## Principles

- **General first.** The app is a general PF2e tool. A specific campaign setting (for example Vendrith) must not shape its features or wording. Setting-specific needs are met with general mechanisms: profiles, optional rules, homebrew and free text.
- **Free text everywhere.** Players can always add their own text descriptions and comments. This covers almost any homebrew mechanic or quirk the engine cannot model.
  - Notes on the character.
  - Notes on any feat, item, spell or feature.
  - Custom text-only entries, such as a "feature", "item" or "note" with no mechanics.
  - Optionally, a manual numeric adjustment with a label, which shows in breakdowns as "Manual: <label>".
- **Very strange or quirky mechanics are low priority.** Free text covers them.

## Two separate modes: Build and Play

Building a character (creation or levelling) and playing it (current state at the table) are different tasks. They get separate, clearly distinguished views.

- **Build mode**
  - A **levelling timeline**: levels 1–20 down the side or top. Each level lists its choices (feats, skill increases, boosts, class features) with their status: done, open, or needs re-selection.
  - Click any level to edit it.
  - Creation is the same timeline starting at level 1, plus the ancestry/heritage/background/class steps.
- **Play mode** puts everything currently relevant in reach without scrolling:
  - HP and temp HP, conditions, AC, saves, Perception;
  - Strikes, spells and slots, focus and hero points, active modes and toggles;
  - resources, and the notes that matter in play.

## Sheet layout

- **Header hierarchy.** The row of attributes, HP, AC, saves and so on is too uniform. Give defensive numbers (HP, AC, saves) and Perception more weight than attribute modifiers; group them visually; use size, weight and colour deliberately.
- **Use the screen.** Avoid columns of uneven cards that leave empty space and force scrolling.
  - Use a responsive grid with dense packing.
  - Use tabs or collapsible sections for long lists (spells, inventory, feats).
  - Keep the most-used play information above the fold at 1280×800 and larger.
- **Dark mode:** supported, **on by default**, switchable in Settings (plus "follow system").

## Campaign profiles

A **campaign profile** is a reusable configuration. Every character belongs to exactly one profile; a profile can have many characters. A profile contains:

- enabled books (official content);
- enabled homebrew packs;
- optional and variant rules (general ones first: Free Archetype, Automatic Bonus Progression, Proficiency Without Level, gradual attribute boosts, dual class, ancestry paragon, plus generic house-rule toggles);
- rarity overrides and hidden content;
- free-text house-rule notes.

Profiles can be created, duplicated (copy and tweak), renamed and deleted (only when they have no characters). New characters pick a profile first.

**Changing a profile that has characters** runs an impact check:

1. Re-derive every character in the profile under the new configuration.
2. Show a per-character report of what changes: numbers that differ, choices that become invalid or need re-selection, newly available slots (for example Free Archetype).
3. The user confirms or cancels.

If a change cannot be checked safely, the fallback is to lock those settings while characters exist, and offer "duplicate profile" instead.

## Content management UX

- Books, homebrew and rules are managed per profile, in one place, with clear grouping: Remaster books; legacy books (off by default); homebrew packs; optional rules.
- Show what each book adds (counts), and warn when a character uses content from a book being disabled.

## Spellcasting

> **Status (Phase 5 part 2, [ADR 0013](decisions/0013-spellcasting-class-abilities-inventories.md)):** built as described below: one block per source on the sheet and in play, spell details with breakdowns, optional spellbooks for arcane prepared casters, casting that records which prepared spell was cast, staves' charges. Scrolls and wands stay items.

Spells are central and complex. The UI must cover every way a character can have and use spells, including several sources at once (multiclass archetypes, innate spells from ancestry, items).

**Organise by spellcasting source.** Each class, archetype dedication, ancestry or innate grant, and focus pool is its own block with its own tradition, attack/DC, and the relevant actions. This mirrors the engine's spellcasting entries.

**Use the rulebook's terms for each state:**

| State | Meaning | Applies to |
|---|---|---|
| **Spellbook / Learned** | Spells the character knows and can prepare from | Prepared casters with a spellbook or familiar (wizard, witch, magus), and others such as clerics and druids, who prepare from their whole tradition's list |
| **Repertoire** | Spells known for spontaneous casting, including **signature spells** | Spontaneous casters (sorcerer, bard, oracle, psychic, summoner) |
| **Prepared** | Spells placed in today's slots during daily preparations | Prepared casters |
| **Slots** | Slots per rank, used up when cast | All slot casters |
| **Focus spells / Focus Points** | The focus pool (max 3), Refocus | Any class or archetype with focus spells, e.g. wizard school spells, cleric domain spells, bard compositions |
| **Innate** | At will, or a number of uses per day | Ancestry, heritage, feats, items, homebrew (HB-1) |
| **Cantrips** | Unlimited; heighten automatically | All casters |
| **Rituals** | Learned rituals | Any |

Spells carried *as items* stay **items**, with casting from them where the rules allow. Examples: scrolls, wands, staves (charges), and a spare spellbook kept at home. They are not mixed into the spellcasting blocks.

**Build vs Play:**
- **Build mode** manages learned spells, repertoire and signature spells, and spell-granting feats.
- **Daily preparations** (Play) fills prepared slots and resets uses.
- **Play** shows what can be cast right now. Casting uses a slot, a Focus Point, a per-day use or a staff charge, and shows the attack/DC and heightened effect.

## Class abilities and resources

> **Status:** the actions list, toggles and counters are built and content driven ([ADR 0013](decisions/0013-spellcasting-class-abilities-inventories.md)). Companions, familiars and eidolons are named entries with notes for now; linked mini-sheets wait on the engine (backlog).

Every class's features need a usable interface, not just spellcasting. Generic building blocks, driven by data where possible:

- **An actions list** of everything the character can do, with action costs (◆/◆◆/◆◆◆/reaction/free), traits and requirements. It can be filtered: encounter, exploration, downtime, skill actions.
- **Stances and modes as toggles** that change the sheet: rage, panache, stances, hunt prey, the slime's daily mode.
- **Class resources as counters**: Focus Points, hero points, panache, overflow, versatile vials, charges, uses per day, and so on, using the same generic resource mechanism as Play mode.
- **Companions, familiars and eidolons** as linked mini-sheets.
- **Class-specific choices** in Build mode: doctrine, bloodline, racket, innovation, implements, and so on.

## Inventories

> **Status:** built ([ADR 0013](decisions/0013-spellcasting-class-abilities-inventories.md)): on person with containers, named storage locations with their own coins, moving items (or part of a stack) and coins. The action cost of moving an item is not tracked.

Characters can have **several inventories (locations)**:

- **On person** (carried, counts towards Bulk), including containers such as a backpack or bag of holding.
- **Storage locations** such as a house, a ship, a bank vault or a party stash. These don't count towards Bulk.

Moving items between locations takes one action. Currency can also be split by location. Invested and worn status applies only to items on person.
