import { describe, expect, test } from 'bun:test';

import { buildGolden } from './golden-build';
import type { GoldenSpec } from './golden-build';
import { officialRegistry } from './golden-registry';
import { goldenSheet } from './golden-sheet';

const registry = await officialRegistry();

/** A level 5 versatile human scholar wizard of the school of battle magic, with Toughness and Fleet and a staff. */
const EZREN: GoldenSpec = {
  name: 'Ezren',
  level: 5,
  ancestry: 'ancestry:human',
  picks: [
    { slot: 'heritage', value: 'heritage:versatile-human' },
    { slot: 'background', value: 'background:scholar' },
    { slot: 'class', value: 'class:wizard' },
    { slot: /^boost:1:ancestry/, value: 'int' },
    { slot: /^boost:1:ancestry/, value: 'dex' },
    { slot: /^boost:1:background/, value: 'int' },
    { slot: /^boost:1:background/, value: 'wis' },
    { slot: 'boost:1:free:0', value: 'int' },
    { slot: 'boost:1:free:1', value: 'dex' },
    { slot: 'boost:1:free:2', value: 'con' },
    { slot: 'boost:1:free:3', value: 'wis' },
    { slot: 'boost:5:free:0', value: 'int' },
    { slot: 'boost:5:free:1', value: 'dex' },
    { slot: 'boost:5:free:2', value: 'con' },
    { slot: 'boost:5:free:3', value: 'wis' },
    { slot: /Scholar/, value: 'occultism' },
    { slot: /^skill-training/, value: 'skill:crafting' },
    { slot: /^skill-training/, value: 'skill:diplomacy' },
    { slot: /^skill-training/, value: 'skill:medicine' },
    { slot: /^skill-training/, value: 'skill:nature' },
    { slot: /^skill-training/, value: 'skill:religion' },
    { slot: /^skill-training/, value: 'skill:society' },
    { slot: /^skill-increase:3/, value: 'skill:arcana' },
    { slot: /^skill-increase:5/, value: 'skill:occultism' },
    { value: 'Draconic' },
    { value: 'Dwarven' },
    { value: 'Elven' },
    { value: 'Gnomish' },
    { value: 'Jotun' },
    { value: 'feat:cooperative-nature' },
    { value: 'feat:sense-allies' },
    { slot: /Versatile Human/, value: 'feat:fleet' },
    { value: 'feat:conceal-spell' },
    { value: 'feat:energy-ablation' },
    { slot: /:45 /, value: 'feat:toughness' },
    { value: 'feat:recognize-spell' },
    { value: 'feat:trick-magic-item' },
    { value: 'school-of-battle-magic' },
    { value: 'staff-nexus' },
  ],
  items: [{ slug: 'player-core/weapon:staff', carry: 'held1' }],
};

describe('golden: Ezren, level 5 wizard', () => {
  const build = buildGolden(registry, EZREN);

  test('every pick is placed; only the spells to prepare are left open', () => {
    expect(build.unused).toEqual([]);
    expect(build.open.filter((slot) => !slot.startsWith('prepared:'))).toEqual([]);
    expect(build.invalid).toEqual([]);
  });

  test('has the sheet worked by hand from Player Core', () => {
    // Attributes: Int from human, scholar, wizard and a free boost: 18 (+4), 19 at 5 (+4); Dex +3 (human, free, 5);
    // Wis +3 (scholar, free, 5); Con +2 (free, 5); Str +0; Cha +0. Level 5: trained +7, expert +9.
    expect(goldenSheet(registry, build)).toEqual({
      ac: 10 + 3 + 7, // no armour: Dex, trained in unarmored defense
      hp: 8 + (6 + 2) * 5 + 5, // human 8, wizard 6 + Con 2 a level, Toughness + level
      perception: 7 + 3, // trained, Wis
      fortitude: 7 + 2, // trained, Con
      reflex: 9 + 3, // Reflex Expertise at 5, Dex
      will: 9 + 3, // expert, Wis
      classDc: 10 + 7 + 4, // trained, Int
      speed: 25 + 5, // human 25, Fleet
      skills: {
        acrobatics: 3,
        arcana: 9 + 4, // wizard, expert at 3
        athletics: 0,
        crafting: 7 + 4,
        deception: 0,
        diplomacy: 7 + 0,
        intimidation: 0,
        medicine: 7 + 3,
        nature: 7 + 3,
        occultism: 9 + 4, // scholar, expert at 5
        performance: 0,
        religion: 7 + 3,
        society: 7 + 4,
        stealth: 3,
        survival: 3,
        thievery: 3,
        'lore:academia': 7 + 4, // scholar
      },
      // Trained in spellcasting until Expert Spellcaster at 7: attack 7 + Int 4, DC 10 + 11. Battle magic's focus
      // spells are cast the same way.
      spellcasting: {
        wizard: { attack: 7 + 4, dc: 10 + 7 + 4 },
        'wizard-focus': { attack: 7 + 4, dc: 10 + 7 + 4 },
      },
      strikes: {
        staff: { attack: 7 + 0, damage: '1d4 bludgeoning' }, // trained in simple weapons, Str 0; one-handed d4
        fist: { attack: 7 + 3, damage: '1d4 bludgeoning' }, // finesse: Dex to attack; Str 0 to damage
      },
    });
  });
});
