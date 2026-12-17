# Homebrew test cases

Real homebrew from the owner's current campaign. The engine and the homebrew editor must express each of these, and each becomes an automated test once the engine exists. The exact names and numbers below are placeholders where the owner has not supplied them.

The cases are written as homebrew sources in [`content/homebrew-examples/our-campaign/`](../content/homebrew-examples/our-campaign/) ([format](homebrew-format.md)). They are tested end to end in `packages/interop/homebrew/src/homebrew-test-cases.test.ts`.

## HB-1: Ancestry feat granting a spell as a cantrip

- An ancestry feat lets the character cast a specific existing spell **as a cantrip**.
- The cantrip is innate and auto-heightens to half the character's level, rounded up, like other cantrips.
- **Expected:** the spell appears in an innate spellcasting section, castable at will, and uses the right tradition and spell attack/DC.

## HB-2: Ancestry feat adding a modified spell, cast through Wizard slots

- A homebrew spell that is a slightly modified variant of an existing spell (clone and edit).
- An ancestry feat adds it to the character's Wizard spellbook, so it can be prepared and cast with normal **Wizard spell slots**.
- **Expected:**
  - the homebrew spell can be created by copying an official spell;
  - after taking the feat, it is available to prepare in arcane prepared slots;
  - it uses the Wizard's spell attack and DC.

## HB-3: "Pet slime" invested item with daily modes

An invested magic item that is narratively a pet slime. It needs no creature stat block.

- **Always:** weakness to fire 1 (a drawback), while invested.
- **Daily preparations:** the player sets one of two modes for the day:
  - **Mode A:** a flat item bonus to Will saves **against mental effects** (situational), and **trained in Deception**.
  - **Mode B:** a flat item bonus to saves **against being grabbed or restrained** (situational).
- **Expected:**
  - investing it counts against the investiture limit and applies the weakness;
  - switching modes changes the sheet (Deception rank appears or disappears);
  - the situational bonuses appear as conditional lines on the relevant saves;
  - uninvesting removes everything.

The bonus size is to be supplied by the owner; use +1 in tests.

## HB-4: Blessing from a homebrew deity: +1 to downtime checks

- A homebrew deity exists as content (name, and optionally edicts/anathema).
- Its blessing grants **+1 to all checks made as part of downtime activities**.
- **Expected:** the bonus is shown as a conditional/situational modifier (for example "+1 for downtime activity checks") on skills. It is not silently added to every skill total. The owner chose a **status** bonus, like the *bless* spell, so it does not stack with other status bonuses. The bonus type must still be selectable by homebrew authors.

## HB-5: Narrative blessing: "last words"

- A blessing from another entity that lets the character speak some last words if they die.
- It is purely narrative.
- **Expected:** it is shown on the sheet as a feature with text and no mechanical effect, and the content validator does not complain about it.
