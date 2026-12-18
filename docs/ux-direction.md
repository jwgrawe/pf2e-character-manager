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

## Owner feedback, round 2 (2026-12-18, from the screenshot tour of 0.1.15)

The owner reviewed 26 screenshots of nightly 0.1.15. This section is the brief for the next UI iteration. Where it conflicts with the sections above, this section wins.

**Status (Phase 6 part 1, [ADR 0017](decisions/0017-app-shell-autosave.md)):** the general principles' autosave, help text and badge centring, all of "Navigation and shell", and the Play-mode skills list are done; rules text on click is done for items, conditions, the shop and the spellbook (see [roadmap.md](roadmap.md), Phase 6). Build mode is Phase 6 part 2.

### General principles (whole app)

- **Pathbuilder is the main UI reference.** Study its screens for layout ideas: level sections, feat and spell pickers, the way choices are listed. Use the ideas; copy no code, art or text (it is proprietary).
- **Save automatically.** Players should never have to click Save. Every change (build, play, notes, profiles) is written at once, and undo and history make it safe. Remove Save/Discard buttons.
- **Explain everything.** Nearly every feature and thing should have descriptive text nearby or on demand: game content shows its rules text, and app features (profiles, optional rules, manual adjustments, modes and so on) get short help text we write ourselves.
- **Pickers are a core component.** Choosing anything (a feat, spell, skill, item, deity…) opens a well-designed picker:
  - It offers only what the character may take: the rules, level, prerequisites and the profile's books.
  - It is searchable and filterable.
  - It shows the selected option's full details beside the list.
  - It is fast.
- **Related information stays close together**, and the arrangement must not shift with the content. Avoid wide gaps between a label and its value, as in the Play-mode skills list, which is also far too wide.
- **Consistent rows and columns.** Prefer lists laid out in fixed rows and columns over horizontal runs of chips or items that may or may not wrap.
- **Chips and badges:** text inside chips and badges is often not vertically centred, for example "DEFAULT" on the character cards. Fix it everywhere.

### Navigation and shell

- **Top bar.** "Homebrew" is unclear and should go: homebrew settings belong inside the campaign profile editor. Rename "Profiles" to **"Campaign profiles"**. (The profile editor exists, see screenshots 16–17; it should become the obvious place for books, homebrew, optional rules and house rules.)
- **Build vs Play.** When a character is open, it must be obvious whether you are in Build or Play mode, and switching must be one click. This may deserve two large, highly visible mode buttons at the top of the app.
- **Campaign profile shown with the character.** In both Build and Play mode, show the character's campaign profile near its name.
- **Open at start-up.** A per-character option to open that character automatically when the app starts. Only one character can have it.
- **"Random character…"** is rarely useful to players. Move it out of the main toolbar into a secondary menu; keep it for testing.

### Build mode

- **Header strip.** The strip of attributes, HP, AC and saves still looks too uniform. Redesign it with sub-sections and grouping. In Build mode the **attributes should stand out most**. The strip can be smaller than in Play mode.
- **Level timeline (main view).**
  - A **vertical** timeline of what each level gives, with the **newest level at the top**, growing upwards as levels are added, so the current choices never need scrolling.
  - Each level is a **wide, major section**, spanning the full width or close to it.
  - Each section lists every change and choice in a standard, tidy layout, sorted into categories: class features, feats by type, skill increases, boosts, spells and so on.
  - Use expandable parts for bulky detail, such as spell slot changes.
  - Clicking a choice opens its picker.
  - With this view, a "Level up to N" button is not needed; adding the next level is part of the timeline.
- **Creation steps bar.** The horizontal "Ancestry – Heritage – Background – …" bar takes too much space. Keep it as a compact checklist and use the space for content, especially at level 1, where there is the most to choose.
- **Remaining choices.** A gentle notice at the top when **required** choices are open (feats, skill training, boosts, spells and so on), but not for optional things such as gear or details.

**Status (2026-12-18):** done in Phase 6 part 2, with the owner's four decisions below; see [ADR 0018](decisions/0018-build-mode-timeline-and-picker.md) and the Phase 6 part 2 table in [roadmap.md](roadmap.md).

### Play mode

- **Skills** take far too much horizontal space, with a huge gap between name and value. Make the list compact, with values right next to names.

### Owner decisions (2026-12-18, on the research brief's open questions)

The open questions are in `docs/research/03-pathbuilder-ui-patterns.md` §8.

1. **Modes:** the top level is **Build | Play**. Sheet and Notes are tabs inside Play, and a notes icon in the character header opens Notes from either mode.
2. **Plan ahead: yes.** Future levels can hold planned picks. They are checked again when the level is reached and are clearly marked as not yet active.
3. **Ineligible options** in pickers are shown in a collapsed "Not eligible" group, and each says why.
4. **"Pick anyway" overrides are always allowed**, in every profile. An override is always visibly flagged on the character and can carry a note.
