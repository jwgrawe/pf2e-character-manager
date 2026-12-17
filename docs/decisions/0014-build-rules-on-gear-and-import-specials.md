# 0014: Build rules on gear, rank roll options, the Speed floor and specials in the Pathbuilder import

- **Status:** Accepted, 2026-12-17.

## Context

The engine backlog (E8–E18, [engine-backlog.md](../engine-backlog.md)) had several rules that the content carried but the engine never applied, and imports that left choices open though the export named their answers:

- A feat's or class feature's `ItemAlteration`, `DamageDice` and notes never reached the character's weapons or granted Strikes (the fist): only equipped items' own rules did. Sneak Attack, Powerful Fist and Slinger's Precision had nothing to act on.
- Statistics were derived without the rank roll options (`skill:<x>:rank:<n>`), and an untrained skill had no rank at all, so a rule predicated on "untrained in this skill" (Untrained Improvisation) never fired.
- Item alterations could change numbers but not a die size.
- A Speed the character lacks (fly, swim) is 0, and armour's Speed penalty took it negative.
- Pathbuilder exports name a cleric's domain ("Domain: Sun"), font ("Healing Font"), sanctification ("Holy") and a champion's cause ("Justice Cause") only among their specials, and the deity only in its own field, which the import kept beside the build rather than in the deity slot.

## Decision

1. **The build's rules reach gear and Strikes.** Equipped-weapon inputs and granted Strikes are worked out with the build's rules (`buildRules`) before the equipped items' own, so a build `ItemAlteration` alters a weapon and a build `DamageDice` or note sits on the Strike. Conditional dice (Sneak Attack's off-guard target) stay conditional: listed with the Strike and claimed per Strike.
2. **Rank roll options for every statistic.** The facts statistics read include each rank's roll options, and every skill the character has no rank in counts as untrained for them. Predicates on ranks now behave the same for skills, saves and Perception.
3. **Die size is an item property.** `damage-dice-faces` is a numeric weapon property for `ItemAlteration` (`upgrade`, `override`…); a number that names no die size keeps the weapon's die. That case is not yet reported as a validation issue (backlog E18 follow-up).
4. **The Speed floor.** A Speed the character doesn't have (base 0) stays 0 whatever modifies it; one it has can't be lowered below 5 feet (`speed-floor.ts`). The breakdown keeps every penalty and shows the floor.
5. **Specials answer the import's open choices.** After feats, skills and languages, `placeSpecials` answers each open choice on a class feature or feat (never a feat slot, never a variant rule's choice) whose options carry exactly one name the specials give. The domain, cause and font patterns apply only to choices flagged for them. The deity goes in the deity slot when the character has one, and is always kept beside the build as before.

Content edits for these rules are surgical and recorded in each commit (Sneak Attack, Sneak Attacker, Untrained Improvisation, Ancestral Longevity, Powerful Fist, the Scout's terrain Lore, the champion's Cause, the Core Rulebook wizard's weapons), with the matching entries dropped from the import backlog.

## Consequences

- Feats and features that alter or add to Strikes work without special code; the gunslinger golden gained Slinger's Precision as its text says.
- Rank predicates on skills now fire; a Lore the character lacks still has no selector, so Untrained Improvisation does not reach untrained Lores.
- The Pathbuilder accuracy harness reconstructs Pathbuilder's skill totals from ranks, which leave Untrained Improvisation out; it now adds the feat's bonus to Pathbuilder's side too.
- An import can now pick a choice from a special's name. A choice is answered only when exactly one option matches, so an ambiguous special (a domain the deity lacks, "Neither" for a sanctification) leaves it open for the player, and the report still lists what didn't match.
