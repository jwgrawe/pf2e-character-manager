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
