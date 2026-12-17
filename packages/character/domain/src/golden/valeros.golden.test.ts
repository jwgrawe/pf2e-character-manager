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

/**
 * Valeros taken on to level 12 with the same gear: master in swords from Weapon Mastery, so Weapon Specialization adds
 * 3 to his longsword's damage and 2 to his fist's (expert).
 */
const VALEROS_12: GoldenSpec = {
  ...VALEROS,
  level: 12,
  picks: [
    ...VALEROS.picks,
    { slot: 'boost:10:free:0', value: 'str' },
    { slot: 'boost:10:free:1', value: 'con' },
    { slot: 'boost:10:free:2', value: 'dex' },
    { slot: 'boost:10:free:3', value: 'wis' },
    { slot: /Natural Ambition/, value: 'feat:sudden-charge' },
    { slot: /:39 /, value: 'feat:intimidating-strike' },
    { slot: /:41 /, value: 'feat:agile-grace' },
    { slot: /:43 /, value: 'feat:dazing-blow' },
    { slot: /:55 /, value: 'feat:fleet' },
    { slot: /:57 /, value: 'feat:diehard' },
    { slot: /:67 /, value: 'feat:intimidating-glare' },
    { slot: /:69 /, value: 'feat:quick-jump' },
    { slot: /:71 /, value: 'feat:titan-wrestler' },
    { slot: /:73 /, value: 'feat:quick-coercion' },
    { value: 'feat:cooperative-soul' },
    { slot: /^skill-increase:7/, value: 'skill:athletics' },
    { slot: /^skill-increase:9/, value: 'skill:acrobatics' },
    { slot: /^skill-increase:11/, value: 'skill:intimidation' },
  ],
};

describe('golden: Valeros, level 12 fighter', () => {
  const build = buildGolden(registry, VALEROS_12);

  test('every pick is placed and no slot is left open or invalid', () => {
    expect(build.unused).toEqual([]);
    expect(build.open).toEqual([]);
    expect(build.invalid).toEqual([]);
  });

  test('has the sheet worked by hand from Player Core', () => {
    // Attributes: Str 18 at 1, 19 at 5, 20 at 10 (+5); Con +4 (background, free, 5, 10); Dex +3 (human, free, 10);
    // Int +1; Wis +2 (5, 10); Cha +1 (5). Level 12: trained +14, expert +16, master +18.
    expect(goldenSheet(registry, build)).toEqual({
      ac: 10 + 5 + 1 + 16, // half plate +5, Dex capped at +1, expert from Armor Expertise at 11
      hp: 8 + (10 + 4) * 12 + 12, // human 8, fighter 10 + Con 4 a level, Toughness + level
      perception: 18 + 2, // master from Battlefield Surveyor at 7, Wis
      fortitude: 18 + 4, // master from Juggernaut at 9, Con
      reflex: 16 + 3, // expert, Dex
      will: 16 + 2, // expert from Bravery, Wis
      classDc: 10 + 16 + 5, // expert from Fighter Expertise at 11, Str
      speed: 25 + 5 - 10 + 5, // human 25, Fleet, half plate -10 but 5 less as Str meets its Str +3
      skills: {
        acrobatics: 16 + 3, // expert at 9
        arcana: 1,
        athletics: 18 + 5, // master at 7
        crafting: 16 + 1, // expert at 5
        deception: 1,
        diplomacy: 14 + 1,
        intimidation: 18 + 1, // Skilled Human's expert at 5, master at 11
        medicine: 2,
        nature: 2,
        occultism: 14 + 1 + 1, // pendant of the occult +1 item
        performance: 1,
        religion: 2,
        society: 1,
        stealth: 3,
        survival: 2,
        thievery: 3,
        'lore:farming': 14 + 1,
        'lore:warfare': 14 + 1,
      },
      spellcasting: {},
      strikes: {
        // Master in swords, Str, potency +1; striking: two dice; Weapon Specialization: +3 at master, +2 at expert.
        longsword: { attack: 18 + 5 + 1, damage: '2d8+8 slashing' },
        fist: { attack: 16 + 5, damage: '1d4+7 bludgeoning' },
      },
    });
  });
});
