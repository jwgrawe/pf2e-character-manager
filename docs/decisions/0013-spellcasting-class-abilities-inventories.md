# 0013: Spellcasting by source, class abilities and inventories by place

- **Status:** Accepted, 2026-12-17.

## Context

Phase 5 part 2 adds the parts of the sheet the owner asked for after part 1 ([ux-direction.md](../ux-direction.md)):

- **spellcasting** for every kind of caster, organised by source (class, archetype, innate, focus, rituals), with spell details, spellbooks, and casting in play that records which prepared spell was cast;
- **class abilities** as generic, content-driven building blocks: an actions list, toggles, counters, companions;
- **several inventories**: on the person (with containers) and named storage locations that are not carried.

The engine (Pioneer, ADR 0005) already had most of the rules: spellcasting entries with slots, pools, repertoires, signature spells, focus and innate spells, rituals, staves and wands; the content-driven action list (`characterActions`); containers and Bulk; giving items to another character (ADR-0064's party stash). Three things were missing from the character document: which prepared spell was cast, a spellbook, and places other than the person.

## Decision

### Character document (Pioneer schema 30 → 33)

Each step is additive, an identity upgrade (the new member defaults to empty), and has its own commit and tests. `rewrite-references.ts` rewrites the new content references for Pioneer file interop.

1. **Storage locations (31).** `storage: [{ id, name, inventory }]`, at most 20, each with its own items and coins (`storage-locations.ts`). Edits: `addStorageLocation`, `renameStorageLocation`, `removeStorageLocation` (only when empty), `relocateItem` (all of a line, or `quantity` of it split off under `splitId`) and `relocateCoins`. An item arrives in another place stowed, loose and not invested; its contents move with a container; a key item (one the build gives) stays on the person; a container with contents is not split. Only `inventory` (the person) is read for Bulk, investiture and item rules, so stored things count for nothing. The service refuses each problem with a message key (`character.validation.storage.*`).
2. **Prepared casts (32).** `play.expended: SlotKey[]`: the prepared slots cast today. `castPrepared { slot }` spends the slot's rank (or pool) count and records the slot; `uncastPrepared` takes it back. A refund, Rest or daily preparations trims `expended` to what the counts still allow (the earliest casts stay). The play service checks the slot holds a prepared, non-cantrip spell, and refuses a second cast or a cast with no slot left (`character.validation.preparedCast*`). Slot counts stay the single source of truth, so the existing pips and spends keep working.
3. **Spellbooks (33).** `build.spellbooks: { [entry]: ContentId[] }`, optional per prepared entry. With a book, an entry's own prepared slots offer only its spells, plus the spells `ListSpells` adds for the entry (HB-2) and a deity's; a pool's slots are unchanged. Without one, the entry prepares from its whole list, as Pioneer's ADR-0044 always did, so older characters read unchanged and clerics and druids need nothing. `startSpellbook` writes in the spells prepared now; `learnSpell` starts a book if there is none; `forgetSpell` leaves a prepared pick in place, flagged `notInSpellbook`. The service refuses an entry that does not prepare, an unknown spell, and one of another tradition that nothing lists.

### Desktop app

4. **One block per spellcasting source** (`play-view.ts`, `Spellcasting.tsx`), used by the sheet (read-only, with details and the spellbook) and by play (with Cast). A block's source is read from the entry's origin path: a dedication or archetype feat anywhere on it makes it the archetype's; a class or class feature, the class's. Rituals and each held staff get blocks of their own. Each block shows its attribute and its `spell-attack:<slug>` and `spell-dc:<slug>` statistics with breakdowns.
5. **Cast pays with what casts the spell:** a prepared slot (`castPrepared`), a spontaneous rank slot (`spendSlot`), a Focus Point, an innate daily use, or a staff's charges (`castStaff`). Scrolls and wands stay items.
6. **Spell details** extend the existing `detail` call with the spell's stat-block facts (`spell-detail.ts`).
7. **The spellbook dialog** is offered for arcane prepared entries, or an entry that already keeps a book (`keepsBook`). The content has no flag for which casters keep a book; this is the one place the app assumes it (backlog S2).
8. **Actions & abilities** read the engine's `characterActions` on demand (`abilities` engine call), not on every sheet, so play edits stay fast. Nothing is special-cased per class: costs, traits, modes, availability and reasons, frequencies, uses and skill rolls all come from the content.
9. **Companions and familiars** are custom entry kinds (`companion`, `familiar`) in the app's `manager` member, which goes to **version 2** (a version 1 member reads unchanged; a version 1 app refuses a version 2 member rather than misreading it). Their stat blocks wait on the engine (backlog S1).
10. **The inventory card switches between places.** Bulk is shown for the person only; each place shows what it holds is worth.

## Consequences

- Prepared casters can see and undo exactly which spell they cast; the log names it.
- A wizard who keeps a book gets the book's restriction; one who doesn't loses nothing.
- Stored items are out of every rule until moved back, which is the rule; moving costs no tracked action.
- The Free Archetype "0 available" in the old `18-timeline.png` was the screenshot taken while the slot's options were still loading (the engine offers 15 dedications in 45–80 ms); the e2e now waits for them.

## Alternatives considered

- **Mark expended spells by decrementing a per-spell counter** instead of recording slot keys: loses which copy of a twice-prepared spell was cast and duplicates the slot counts.
- **Spellbooks required for wizards**: would break every existing wizard file and HB-2's "prepare it like any other spell"; optional books keep old files valid.
- **Storage as separate characters** (Pioneer's party stash): a stash is shared and has its own file; a character's own house or ship belongs in the character.
