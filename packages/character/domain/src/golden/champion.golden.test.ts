import { describe, expect, test } from 'bun:test';

import { buildGolden } from './golden-build';
import type { GoldenSpec } from './golden-build';
import { GOLDEN_PACKS, officialRegistry } from './golden-registry';
import { goldenSheet } from './golden-sheet';

// Divine Mysteries holds the deities, Iomedae among them.
const registry = await officialRegistry([...GOLDEN_PACKS, 'divine-mysteries']);

/**
 * A level 10 skilled human acolyte champion (Player Core 2) with a +2 striking longsword, +1 resilient full plate
 * (invested, so its runes work) and a steel shield. Exercises Weapon Specialization at expert, Armor Expertise, Sacred
 * Body and a 20 in Strength.
 */
const SEELAH: GoldenSpec = {
  name: 'Seelah',
  level: 10,
  ancestry: 'ancestry:human',
  picks: [
    { slot: 'heritage', value: 'heritage:skilled-human' },
    { slot: 'background', value: 'background:acolyte' },
    { slot: 'class', value: 'class:champion' },
    { slot: 'deity', value: 'Iomedae' },
    { slot: /Cause/, value: 'class-feature:justice' },
    { slot: /^boost:1:ancestry/, value: 'str' },
    { slot: /^boost:1:ancestry/, value: 'cha' },
    { slot: /^boost:1:background/, value: 'wis' },
    { slot: /^boost:1:background/, value: 'str' },
    { slot: /^boost:1:class/, value: 'str' },
    { slot: 'boost:1:free:0', value: 'str' },
    { slot: 'boost:1:free:1', value: 'con' },
    { slot: 'boost:1:free:2', value: 'cha' },
    { slot: 'boost:1:free:3', value: 'wis' },
    { slot: 'boost:5:free:0', value: 'str' },
    { slot: 'boost:5:free:1', value: 'con' },
    { slot: 'boost:5:free:2', value: 'cha' },
    { slot: 'boost:5:free:3', value: 'dex' },
    { slot: 'boost:10:free:0', value: 'str' },
    { slot: 'boost:10:free:1', value: 'con' },
    { slot: 'boost:10:free:2', value: 'cha' },
    { slot: 'boost:10:free:3', value: 'wis' },
    { slot: /Skilled Human/, value: 'skill:diplomacy' },
    { slot: /^skill-training/, value: 'skill:athletics' },
    { slot: /^skill-training/, value: 'skill:medicine' },
    { slot: /^skill-training/, value: 'skill:intimidation' },
    { slot: /^skill-increase:3/, value: 'skill:athletics' },
    { slot: /^skill-increase:5/, value: 'skill:religion' },
    { slot: /^skill-increase:7/, value: 'skill:athletics' },
    { slot: /^skill-increase:9/, value: 'skill:medicine' },
    { value: 'Elven' },
    { value: 'feat:cooperative-nature' },
    { value: 'feat:sense-allies' },
    { value: 'feat:cooperative-soul' },
    { slot: /:57 /, value: 'feat:toughness' },
    { slot: /:59 /, value: 'feat:fleet' },
    { value: 'feat:intimidating-glare' },
    { value: 'feat:battle-medicine' },
    { value: 'feat:titan-wrestler' },
    { value: 'feat:quick-jump' },
    { value: 'feat:combat-climber' },
    { value: 'shields-of-the-spirit' },
    { value: 'feat:desperate-prayer' },
    { value: 'feat:divine-grace' },
    { value: 'feat:defensive-advance' },
    { value: 'feat:reactive-strike' },
    { value: 'feat:quick-shield-block' },
    { value: 'feat:smite' },
  ],
  items: [
    { slug: 'player-core/weapon:longsword', carry: 'held1', runes: { potency: 2, striking: 1 } },
    { slug: 'player-core/armor:full-plate', carry: 'worn', invested: true, runes: { potency: 1, resilient: 1 } },
    { slug: 'player-core/shield:steel-shield', carry: 'held1' },
  ],
};

describe('golden: Seelah, level 10 champion', () => {
  const build = buildGolden(registry, SEELAH);

  test('every pick is placed and no slot is left open or invalid', () => {
    expect(build.unused).toEqual([]);
    expect(build.open).toEqual([]);
    expect(build.invalid).toEqual([]);
  });

  test('has the sheet worked by hand from Player Core and Player Core 2', () => {
    // Attributes: Str from human, acolyte, champion and a free boost: 18, then 19 at 5 and 20 at 10 (+5); Con +3
    // (free, 5, 10); Cha +4 (human, free, 5, 10); Wis +3 (acolyte, free, 10); Dex +1 (5); Int +0.
    // Level 10: trained +12, expert +14, master +16.
    expect(goldenSheet(registry, build)).toEqual({
      ac: 10 + 6 + 1 + 0 + 14, // full plate +6 and potency +1 (item), Dex capped at 0, expert from Armor Expertise at 7
      hp: 8 + (10 + 3) * 10 + 10, // human 8, champion 10 + Con 3 a level, Toughness + level
      perception: 12 + 3, // trained, Wis
      fortitude: 16 + 3 + 1, // master from Sacred Body at 9, Con, resilient +1
      reflex: 14 + 1 + 1, // expert from Reflex Expertise at 9, Dex, resilient
      will: 14 + 3 + 1, // expert, Wis, resilient
      classDc: 10 + 14 + 5, // expert from Champion Expertise at 9, Str
      speed: 25 + 5 - 10 + 5, // human 25, Fleet, full plate -10 but 5 less as Str 20 meets its Str +4
      skills: {
        acrobatics: 1, // no check penalty: Str meets the armour's
        arcana: 0,
        athletics: 16 + 5, // master at 7
        crafting: 0,
        deception: 4,
        diplomacy: 14 + 4, // Skilled Human: expert at 5
        intimidation: 12 + 4,
        medicine: 14 + 3, // expert at 9
        nature: 3,
        occultism: 0,
        performance: 4,
        religion: 14 + 3, // champion and acolyte, expert at 5
        society: 0,
        stealth: 1,
        survival: 3,
        thievery: 1,
        'lore:scribing': 12 + 0, // acolyte
      },
      // Devotion spells: Cha, expert from Champion Expertise at 9.
      spellcasting: { 'champion-focus': { attack: 14 + 4, dc: 10 + 14 + 4 } },
      strikes: {
        // Expert from Weapon Expertise at 5, Str, potency +2; striking: two dice; Weapon Specialization at 7: +2 expert.
        longsword: { attack: 14 + 5 + 2, damage: '2d8+7 slashing' },
        fist: { attack: 14 + 5, damage: '1d4+7 bludgeoning' },
      },
    });
  });
});
