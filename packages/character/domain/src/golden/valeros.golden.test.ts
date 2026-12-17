import { describe, expect, test } from 'bun:test';

import { buildGolden } from './golden-build';
import type { GoldenSpec } from './golden-build';
import { officialRegistry } from './golden-registry';
import { goldenSheet } from './golden-sheet';

const registry = await officialRegistry();

/**
 * Valeros at level 5, the Foundry iconic (packs/pf2e/iconics/valeros/valeros-level-5.json) as the OCF spike rebuilt and
 * hand-checked him: a skilled human farmhand fighter with Weapon Mastery in swords, a +1 striking longsword, half plate
 * and a steel shield.
 */
const VALEROS: GoldenSpec = {
  name: 'Valeros',
  level: 5,
  ancestry: 'ancestry:human',
  picks: [
    { slot: 'heritage', value: 'heritage:skilled-human' },
    { slot: 'background', value: 'background:farmhand' },
    { slot: 'class', value: 'class:fighter' },
    { slot: 'boost:1:ancestry:0', value: 'str' },
    { slot: 'boost:1:ancestry:1', value: 'dex' },
    { slot: /^boost:1:background:0/, value: 'con' },
    { slot: /^boost:1:background:1/, value: 'str' },
    { slot: /^boost:1:class/, value: 'str' },
    { slot: 'boost:1:free:0', value: 'str' },
    { slot: 'boost:1:free:1', value: 'dex' },
    { slot: 'boost:1:free:2', value: 'con' },
    { slot: 'boost:1:free:3', value: 'int' },
    { slot: 'boost:5:free:0', value: 'str' },
    { slot: 'boost:5:free:1', value: 'con' },
    { slot: 'boost:5:free:2', value: 'wis' },
    { slot: 'boost:5:free:3', value: 'cha' },
    { value: 'Dwarven' },
    { value: 'Elven' },
    { slot: /Skilled Human/, value: 'skill:intimidation' },
    { slot: /Fighter/, value: 'skill:acrobatics' },
    { slot: /^skill-training/, value: 'skill:crafting' },
    { slot: /^skill-training/, value: 'skill:diplomacy' },
    { slot: /^skill-training/, value: 'skill:occultism' },
    { slot: /^skill-training/, value: 'skill:lore:warfare' },
    { slot: /^skill-increase:3/, value: 'skill:athletics' },
    { slot: /^skill-increase:5/, value: 'skill:crafting' },
    { value: 'feat:double-slice' },
    { value: 'feat:aggressive-block' },
    { value: 'feat:powerful-shove' },
    { slot: /:63 /, value: 'feat:combat-climber' },
    { slot: /:65 /, value: 'feat:powerful-leap' },
    { slot: /:53 /, value: 'feat:toughness' },
    { value: 'feat:natural-ambition' },
    { value: 'feat:reactive-shield' },
    { value: 'feat:haughty-obstinacy' },
    { slot: /Weapon Mastery/, value: 'sword' },
  ],
  items: [
    { slug: 'player-core/weapon:longsword', carry: 'held1', runes: { potency: 1, striking: 1 } },
    { slug: 'player-core/weapon:shortbow', carry: 'worn' },
    { slug: 'player-core/armor:half-plate', carry: 'worn' },
    { slug: 'player-core/shield:steel-shield', carry: 'held1' },
    { slug: 'gm-core/equipment:doubling-rings', carry: 'worn', invested: true },
    { slug: 'gm-core/equipment:pendant-of-the-occult', carry: 'worn', invested: true },
  ],
};

describe('golden: Valeros, level 5 fighter', () => {
  const build = buildGolden(registry, VALEROS);

  test('every pick is placed and no slot is left open or invalid', () => {
    expect(build.unused).toEqual([]);
    expect(build.open).toEqual([]);
    expect(build.invalid).toEqual([]);
  });

  test('has the sheet worked by hand from Player Core', () => {
    // Attributes: Str 4 boosts at 1 (18, +4), a fifth at 5 (19, still +4); Dex +2; Con +3 (three boosts); Int +1;
    // Wis +1; Cha +1. Level 5: trained +7, expert +9, master +11.
    expect(goldenSheet(registry, build)).toEqual({
      ac: 10 + 5 + 1 + 7, // half plate +5 item, Dex capped at +1, trained in heavy armour
      hp: 8 + (10 + 3) * 5 + 5, // human 8, fighter 10 + Con 3 a level, Toughness + level
      perception: 9 + 1, // expert (fighter), Wis
      fortitude: 9 + 3, // expert, Con
      reflex: 9 + 2, // expert, Dex
      will: 9 + 1, // expert from Bravery at 3, Wis
      classDc: 10 + 7 + 4, // trained, Str
      speed: 25 - 10 + 5, // human 25, half plate -10, Str 18 meets its Str +3 so 5 feet less
      skills: {
        acrobatics: 7 + 2, // fighter's skill; half plate's check penalty gone as Str meets it
        arcana: 1,
        athletics: 9 + 4, // farmhand, expert at 3
        crafting: 9 + 1, // trained, expert at 5
        deception: 1,
        diplomacy: 7 + 1,
        intimidation: 9 + 1, // Skilled Human: trained, expert at 5
        medicine: 1,
        nature: 1,
        occultism: 7 + 1 + 1, // pendant of the occult +1 item
        performance: 1,
        religion: 1,
        society: 1,
        stealth: 2,
        survival: 1,
        thievery: 2,
        'lore:farming': 7 + 1, // farmhand
        'lore:warfare': 7 + 1,
      },
      spellcasting: {},
      // Only held weapons Strike: the shortbow is worn.
      strikes: {
        // Weapon Mastery (sword): master; +1 potency; Str. Striking: two dice; no Weapon Specialization until 7.
        longsword: { attack: 11 + 4 + 1, damage: '2d8+4 slashing' },
        fist: { attack: 9 + 4, damage: '1d4+4 bludgeoning' }, // expert in unarmed attacks, Str
      },
    });
  });
});
