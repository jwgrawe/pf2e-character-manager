import { describe, expect, test } from 'bun:test';

import { buildGolden } from './golden-build';
import type { GoldenSpec } from './golden-build';
import { officialRegistry } from './golden-registry';
import { goldenSheet } from './golden-sheet';

const registry = await officialRegistry();

/**
 * A level 1 rock dwarf warrior fighter with Dwarven Weapon Familiarity, so the advanced dwarven war axe counts as a
 * martial weapon for her (a build `MartialProficiency`), wearing scale mail with a wooden shield.
 */
const BRAKKA: GoldenSpec = {
  name: 'Brakka',
  level: 1,
  ancestry: 'ancestry:dwarf',
  picks: [
    { slot: 'heritage', value: 'heritage:rock-dwarf' },
    { slot: 'background', value: 'background:warrior' },
    { slot: 'class', value: 'class:fighter' },
    { slot: /^boost:1:ancestry/, value: 'str' },
    { slot: /^boost:1:background/, value: 'str' },
    { slot: /^boost:1:background/, value: 'dex' },
    { slot: /^boost:1:class/, value: 'str' },
    { slot: 'boost:1:free:0', value: 'str' },
    { slot: 'boost:1:free:1', value: 'dex' },
    { slot: 'boost:1:free:2', value: 'con' },
    { slot: 'boost:1:free:3', value: 'wis' },
    { slot: /Fighter/, value: 'skill:athletics' },
    { slot: /^skill-training/, value: 'skill:medicine' },
    { slot: /^skill-training/, value: 'skill:survival' },
    { slot: /^skill-training/, value: 'skill:crafting' },
    { value: 'feat:dwarven-weapon-familiarity' },
    { value: 'feat:sudden-charge' },
  ],
  items: [
    { slug: 'player-core/weapon:dwarven-war-axe', carry: 'held1' },
    { slug: 'player-core/armor:scale-mail', carry: 'worn' },
    { slug: 'player-core/shield:wooden-shield', carry: 'held1' },
  ],
};

describe('golden: Brakka, level 1 dwarf fighter', () => {
  const build = buildGolden(registry, BRAKKA);

  test('every pick is placed and no slot is left open or invalid', () => {
    expect(build.unused).toEqual([]);
    expect(build.open).toEqual([]);
    expect(build.invalid).toEqual([]);
  });

  test('has the sheet worked by hand from Player Core', () => {
    // Attributes: Str from dwarf (free), warrior, fighter and a free boost: 18 (+4); Dex +2; Con +2 (dwarf, free);
    // Wis +2 (dwarf, free); Int +0; Cha -1 (dwarf flaw). Level 1: trained +3, expert +5.
    expect(goldenSheet(registry, build)).toEqual({
      ac: 10 + 3 + 2 + 3, // scale mail +3 item, Dex +2 at its cap, trained in medium armour
      hp: 10 + (10 + 2), // dwarf 10, fighter 10 + Con 2
      perception: 5 + 2, // expert, Wis
      fortitude: 5 + 2, // expert, Con
      reflex: 5 + 2, // expert, Dex
      will: 3 + 2, // trained, Wis
      classDc: 10 + 3 + 4, // trained, Str
      speed: 20, // dwarf 20; scale mail's -5 goes as Str 18 meets its Str +2
      skills: {
        acrobatics: 2,
        arcana: 0,
        athletics: 3 + 4, // fighter's skill; no check penalty with Str met
        crafting: 3 + 0,
        deception: -1,
        diplomacy: -1,
        intimidation: 3 - 1, // warrior
        medicine: 3 + 2,
        nature: 2,
        occultism: 0,
        performance: -1,
        religion: 2,
        society: 0,
        stealth: 2,
        survival: 3 + 2,
        thievery: 2,
        'lore:warfare': 3 + 0, // warrior
      },
      spellcasting: {},
      strikes: {
        // An advanced dwarf weapon is martial for her, and a fighter is expert in martial weapons. One-handed: d8.
        'dwarven-war-axe': { attack: 5 + 4, damage: '1d8+4 slashing' },
        fist: { attack: 5 + 4, damage: '1d4+4 bludgeoning' }, // expert in unarmed attacks
      },
    });
  });
});
