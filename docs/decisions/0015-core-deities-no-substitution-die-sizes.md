# 0015: Core deities in Player Core, no substitution in the Pathbuilder import, and die sizes as validation issues

- **Status:** Accepted, 2026-12-17. Decision 1's listing (each core deity twice) is amended by [ADR 0016](0016-prerequisite-pass-remaster-casters-deity-listing.md): one entry per deity.

## Context

- A champion or cleric in the Default profile (Player Core, Player Core 2, GM Core) had a deity slot with nothing to pick. Foundry files every deity under Lost Omens Divine Mysteries, but the twenty core deities (Abadar to Zon-Kuthon) are printed in Player Core, pages 35–39, as well.
- The Pathbuilder import put a witch's hex on a *different* patron of the same tradition when the export's patron was not loaded. Its placement took any option that would hold the spell. The caster pairing did the same for spellcasting: an archetype caster whose entry was missing took the next free entry of the same tradition and preparation, so "Witch Dedication" could be filed as the bard's entry.
- An `ItemAlteration` on `damage-dice-faces` that names no die size (`upgrade` 7, or `add` 3 on a d4) kept the weapon's die and said nothing (backlog E18 follow-up).
- Witch lessons, Cantrip Expansion, patrons from books past Player Core and the oracle and animist dedications' spellcasting had no rules (backlog E22, E23).

## Decision

1. **The core twenty are Player Core content too.** `content/packs/player-core/deity.json` holds them as entries of their own: the same text, data and rules as the Divine Mysteries entries, with Player Core ids and Player Core first among the sources. Divine Mysteries keeps its copies, so a character that picked one there still resolves. With both books on, each core deity is listed twice, each labelled by its book, as other entries shared by two Remaster books already are.
2. **An empty deity slot explains itself.** When a character needs a deity and no allowed pack offers one, the slot says so, with what fixes it (add Player Core or Divine Mysteries, or a homebrew pack with a deity, in Profiles), and the same line is among the profile's issues on the build and sheet. A homebrew deity fills the slot (HB-4).
3. **The import never substitutes.** An import answers a choice only with the option the export names, or with one that is itself identified by what the export lists: a patron whose own hex (or a feature it grants) is the export's hex. A choice it can't answer that way stays open, and the spells it would have held are reported as unplaced. Casters pair with entries by name first; a caster no entry is named for takes only an entry no other caster is named for; a named caster whose entry is missing gets none. The typo tolerance of content lookup (one edit away, unique, long names) stays: it is not a different thing of the same kind, and the report shows both names.
4. **An impossible die size is a validation issue.** The `ItemAlteration` schema rejects a named mode (`upgrade`, `downgrade`, `override`) with a number that is no die size (4, 6, 8, 10, 12), so a homebrew pack fails to compile with the file, entry and path. A result that is no die size at run time (`add`, `multiply`, or a formula) keeps the weapon's die, and the engine returns the problem with its source; the sheet lists it as an issue naming the source, the weapon and the value.
5. **Content hand fixes, recorded in the commits:** lesson choices on Basic, Greater and Major Lesson; two cantrips per class for Cantrip Expansion; the patron rules (spellcasting entry, hex) on nine patrons from Divine Mysteries, Howl of the Wild and Rival Academies and the hex on seven of their lessons; the oracle and animist dedications' spellcasting entry and slots; `prerequisitePredicate` on 38 feats whose prerequisites are attributes alone, so the Player Core 2 dedications can be picked.
6. **A character's file is named against its profile's books.** The first save after a pick from a book outside the default profile named only the default books and the packs the previous save named, so it was refused. It now names against the profile's books too.

## Consequences

- A Default-profile champion or cleric can pick a deity; a profile without deities tells the player why the slot is empty instead of offering nothing.
- An import may leave more choices open than before (the Pathbuilder harness compares fewer values for witches whose patron isn't loaded), but nothing it fills is a guess.
- Homebrew authors see an impossible die size when the pack compiles; an official or computed one shows on the sheet.
- Feats past Player Core whose prerequisite is another feat ("Oracle Dedication") still have no predicate, so the builder lists them as unknown and doesn't offer them (backlog E24).
