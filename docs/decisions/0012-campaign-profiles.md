# 0012: Campaign profiles, optional rules and the character's free text

- **Status:** Accepted, 2026-12-17. Saving amended by [ADR 0017](0017-app-shell-autosave.md): profiles save as they change, and content changes on a profile with characters wait for **Check and apply…** (the impact check).

## Context

Until now, a library had one list of enabled books (`library.json` v1), and each character chose its homebrew packs (`character.packs`). A group plays one campaign with one set of books, homebrew and optional rules, and a player may be in more than one campaign. The owner asked for:

- **campaign profiles.** Each profile is the content it allows and its optional rules. Every character belongs to exactly one profile.
- **the GM Core optional rules,** switched on per profile: Free Archetype, Automatic Bonus Progression (ABP), Proficiency without Level (PWoL), Gradual Ability Boosts, Dual Class and Ancestry Paragon.
- **a check before a profile with characters changes,** showing what the change would do to each character.
- **a levelling timeline** for levels 1 to 20.
- **free text everywhere.** This covers note sections, notes on picks and items, and custom entries. It also covers labelled manual adjustments that are real modifiers.

Pioneer (ADR 0005) already defines every one of these optional rules as a variant-rule content entry in `core-rules`. Each entry carries its rule elements and structure: extra slots, choice slots, an apex boost, a second class or gradual boosts. The domain applies them when a character's content source names them (`CharacterContentSource.variantRules`). Pioneer also has **custom effects** on a character (`customEffects`): named, typed modifier lines that the engine applies with the stacking rules.

## Decision

### Where profiles live

1. **Profiles live in `library.json`**, version 2:
   - `{ version: 2, profiles: [...], defaultProfile }`;
   - each profile is `{ id, name, books, legacyContent, homebrew, rules, locked, notes }`;
   - the zod schema is in `apps/desktop/src/engine/profile.ts`;
   - ids are unique, and the default profile must exist.

   A v1 file is upgraded on read, and the library is written back:
   - v1's book list becomes the **Default** profile.
   - Every homebrew pack the existing characters named (`character.packs`) is added to that profile, so nothing a character used is lost.

   A file from a newer version is refused, not overwritten.
2. **A character names its profile in its own file.** The character file gets a top-level `manager` member, which is ours and versioned on its own (`schemaVersion: 1`). It holds:
   - the profile id;
   - note sections;
   - entry notes;
   - custom entries.

   The member is split off before Pioneer's reader sees the file, and joined back on save.
   - A file without the member (v0) is upgraded on read into the default profile. Pioneer's own imported `notes`, `appearance` and `personality` text is copied into note sections.
   - A newer `schemaVersion` is refused.
   - An invalid member is refused, and each problem is named by its path.
   - A file naming a profile the library lacks is reported, and the character is worked out under the default profile until it is moved. An **imported** file from another library goes to the profile chosen (or the default one) with a warning.
3. **The profile is authoritative.** A character is worked out with:
   - the core rules;
   - the profile's books and homebrew;
   - the optional rules switched on, as Pioneer variant rules.

   On save, `character.packs` is written as the profile's homebrew, so other Pioneer tools still see which homebrew the file needs. The per-character homebrew picker is gone, and books are no longer chosen in Settings.
4. **Content the profile doesn't allow is flagged, never dropped.** The packs a character's file names are still loaded, so its numbers still come out. Picks from them read **invalid** on the build page, with the reason ("From Player Core 2, which the profile "X" doesn't allow"). They are listed in the sheet's issues, and options from such packs are offered as unavailable with the same note. Legacy (OGL) content is allowed only with `legacyContent`, which switches on Pioneer's `variant-rule:legacy-content`.

### Optional rules and the impact check

5. **All six optional rules are supported.** They go through Pioneer's variant rules. `src/engine/optional-rules.test.ts` asserts each one's numbers or slots on a level-5 Hobgoblin Barbarian (seed 1234):
   - **PWoL:** AC 22 → 17, saves −5, untrained Stealth 2 → 0;
   - **ABP:** a +2 potency rune is replaced by the level's +1 potency, strike dice double at 5th (2d6 / 2d4), AC +1, and the skill-potency slots fall at 3, 6, 13, 15, 17 and 20;
   - **Free Archetype:** an archetype feat slot at every even level, offering dedications;
   - **Ancestry Paragon:** ancestry feats at 1, 2, 4, …, 20;
   - **Gradual Ability Boosts:** one free boost at 2, 3, 4, 5, 7, … instead of four at 5, 10, 15, 20;
   - **Dual Class:** a second-class slot. A Fighter second class makes Reflex 9 → 11. Moving back to a standard profile keeps the pick, as a hidden slot.

   `OptionalRuleInfo.supported` exists so that a rule found to be incomplete can be shown disabled, labelled "Not supported yet", and listed in the engine backlog. None is disabled today.
6. **The impact check.** Before a profile with characters is saved with different books, homebrew, legacy setting or rules, the engine worker works out every character in it under the proposed profile (`profileImpact`; `moveImpact` does the same for moving one character). For each character it reports:
   - the headline numbers before → after: Hit Points, AC, saves, Perception, Class DC, Speed, spell attack and DC, skills, Strike attacks and attributes;
   - the picks that would need re-selection;
   - the choices gained and lost, by level;
   - the new problems.

   The user confirms or cancels. Renaming a profile or changing its notes needs no check. A **locked** profile refuses every change until it is unlocked; the store enforces this, not only the UI. A profile with characters can be deleted only after they are moved to another profile, which the delete dialog does.

### Free text and the timeline

7. **Manual adjustments are Pioneer custom effects.** Each one is a custom effect with one line, `{ target, value, type }`:
   - the type is circumstance, status, item or untyped;
   - the label is the effect's name;
   - the note is its reason.

   The engine applies them as typed modifiers, so the stacking rules hold: a +1 circumstance adjustment is suppressed by a +2 circumstance bonus. They show in breakdowns as "Manual: <label>". Switching one off is Pioneer's toggle, and removing one is Pioneer's remove (kept in the file, marked removed).
   - **Targets** are the character's own statistics (HP maximum, AC, saves, Perception, Speed, Class DC, skills, spellcasting, Strike attack and damage) or a domain group (all saves, skill checks, attack rolls, Strike damage, speeds). An adjustment to anything else is refused.
   - An adjustment already in a file whose target the character doesn't have is listed with the problem and in the sheet's issues, never ignored.
   - Note sections, entry notes (`slot:<key>`, `item:<line>`, `entry:<id>`, `custom:<id>`) and custom entries (a kind, name, text, traits and an optional action cost) are text only and change no number.
8. **The timeline is the build page's level list.** Each level summarises the slots the build page already has, rather than duplicating the level-up flow:
   - a chip per kind (boosts, the feats by type, skill increases, class choices, spells, languages), each filled, open, invalid or planned;
   - the class features gained at that level, from the class's level-gated grants;
   - the character's current level, marked.

   Clicking a level edits it.

## Consequences

- **Characters in a library are grouped by profile.** New, random and imported characters go to the profile shown, or the default one.
- **A changed profile cannot surprise a table.** The cost of the check is the engine's full derivation per character: in Chromium's worker, 8 characters (levels 1 to 20) take about 1.2–1.3 s and 20 take about 2.8–3.3 s; in bun, 4 characters take about 0.5 s warm. That is acceptable for an occasional, confirmed action. If it becomes slow, a later change can run the check per character with progress, or skip unchanged characters.
- **Strict Pioneer readers reject our files.** A character file now has a top-level member, `manager`, that Pioneer's strict envelope doesn't know, and the app strips it before reading. Pioneer's own tools would refuse our files as they stand. The other choices were Pioneer's `notes` field, which is a single rich text with no room for structured data, or a sidecar file per character, which can get separated from the character file. Keeping everything about a character in one file matters more.
- **One version history covers everything.** Free text and adjustments are saved at once, through the same atomic save and history as every other edit. On the build page, a note on a pick is disabled while there are unsaved build edits, because saving the note would save them too. (Superseded by [ADR 0017](0017-app-shell-autosave.md): there are no unsaved build edits any more, and a profile's content changes wait for **Check and apply…** instead of a Save button.)
- **Untested combinations:** Dual Class with two spellcasting classes, and ABP together with PWoL. Each rule is tested on its own; combinations are left to use.
