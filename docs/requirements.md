# Requirements

Requirements and decisions agreed with the project owner, December 2026. Where an item says "later", it is in scope but not for the first usable version.

## Must have

1. **Character building** for Pathfinder 2e Remastered, levels 1–20, with correct calculations:
   - attribute modifiers, including the Remaster partial-boost rule above +4;
   - proficiencies;
   - typed bonus/penalty stacking;
   - HP, AC, saves, Perception, skills, class DC and spell DC;
   - Strikes and Bulk.
2. **Several characters**, each saved as a plain file in a user-chosen folder.
3. **Homebrew** that changes the calculated numbers:
   - feats, items, spells, ancestries, heritages, backgrounds and deities/blessings;
   - created in the app;
   - stored as content packs that can be exported and imported as files.

   [Homebrew test cases](homebrew-test-cases.md) are acceptance criteria.
4. **Official content:** Remaster first, "as much as reasonably possible" (the owner's campaign uses books beyond Player Core 1/2 and GM Core).
5. **Basic live tracking:** HP and temp HP, conditions with their numeric effects, spell slots, focus points, hero points, and daily preparations.
6. **Breakdowns:** every number explains its sources; situational bonuses are shown as conditional lines, not silently added.
7. **Desktop app, offline, no account, no server.** Windows is the primary target.
8. **Free.** Licensed MIT for code (see [CONTENT-LICENSES.md](../CONTENT-LICENSES.md) for content).

## Should have

- **Free-text notes and custom entries everywhere** (character, feats, items, spells, features), plus labelled manual adjustments. See [ux-direction.md](ux-direction.md). *(Owner: high priority; covers most odd homebrew.)*
- **Separate Build and Play modes**, a levelling timeline, a denser sheet layout, and dark mode on by default. See [ux-direction.md](ux-direction.md).

- **Campaign profiles** (one profile has many characters; each character has exactly one profile). A profile holds enabled books and homebrew packs, optional and variant rules (general ones first), rarity overrides and hidden content, and house-rule notes. Profiles can be duplicated. Changing a profile that has characters runs an impact check with warnings; the fallback is locking. See [ux-direction.md](ux-direction.md).
- **Keep it general.** Setting-specific needs (e.g. [Vendrith](campaign-vendrith.md)) are met with general mechanisms only. The owner's Vendrith campaign uses **no optional house rules**, but the app should offer optional-rule toggles in general.
- **Homebrew that extends existing choices.** For example a new Magus hybrid study or a deity option, and patches to official entries.
- **Extra tracked resources in play state.** For example Stamina, or per-day item uses.

- Pre-Remaster ("legacy") content as an optional module, enabled per character, if it is not a large effort.
- Golarion deities, animal companions and familiars, if not a large effort.
- macOS and Linux builds where cheap.

## Later / optional

- Variant rules (Free Archetype, Automatic Bonus Progression, Proficiency Without Level, gradual boosts, dual class). The owner's table uses none now. The engine must make them *possible*, but adding them at code level is acceptable; no UI needed.
- Pathbuilder JSON import (low priority; the owner's current character is level 3 and easy to rebuild).
- Markdown export of a character sheet (e.g. for Obsidian). Low priority.
- A browser-hosted version of the same UI.

## Out of scope

- Sync between devices, accounts, or a hosted backend.
- Dice rolling beyond what is trivial.
- Obsidian integration beyond an optional export.
- Monster/NPC building and full creature stat blocks.

## Decisions taken

| # | Decision | Outcome |
|---|---|---|
| 1 | Track | Build our own app. Wanderer's Guide self-hosting was tested and works, but is heavy and GPL. Not used as a stopgap. |
| 2 | Public or private | Private for now; MIT-licensed so it can be published later. |
| 3 | Platform | Desktop, Windows first (Tauri 2). |
| 4 | Content policy | Remaster only by default; legacy as an optional module later. |
| 5 | Variant rules | None needed now; must be technically possible. |
| 6 | Play mode | Builder, sheet and basic live tracking; no dice. |
| 7 | Homebrew depth | Structured effects that change the numbers. |
| 8 | Interop | Pathbuilder import is nice-to-have, low priority. |
| 9 | Sync | None; files on disk. |
| 10 | Who builds | Claude (AI coding agent), possibly with parallel sub-agents; no fixed deadline. |
