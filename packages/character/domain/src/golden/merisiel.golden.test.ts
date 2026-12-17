import { describe, expect, test } from 'bun:test';

import { buildGolden } from './golden-build';
import type { GoldenSpec } from './golden-build';
import { officialRegistry } from './golden-registry';
import { goldenSheet } from './golden-sheet';

const registry = await officialRegistry();

/**
 * Merisiel at level 5, the Foundry iconic (packs/pf2e/iconics/merisiel/merisiel-level-5.json) as the OCF spike rebuilt
 * and hand-checked her: a whisper elf criminal thief rogue with a +1 striking rapier and leather armour. Stealth comes
 * from both her background and her class, so Player Core gives her another skill in its place: Nature.
 */
const MERISIEL: GoldenSpec = {
  name: 'Merisiel',
  level: 5,
  ancestry: 'ancestry:elf',
  picks: [
    { slot: 'heritage', value: 'heritage:whisper-elf' },
    { slot: 'background', value: 'background:criminal' },
    { slot: 'class', value: 'class:rogue' },
    { slot: /^boost:1:ancestry/, value: 'con' },
    { slot: /^boost:1:background/, value: 'dex' },
    { slot: /^boost:1:background/, value: 'wis' },
    { slot: 'boost:1:free:0', value: 'str' },
    { slot: 'boost:1:free:1', value: 'dex' },
    { slot: 'boost:1:free:2', value: 'con' },
    { slot: 'boost:1:free:3', value: 'wis' },
    { slot: 'boost:5:free:0', value: 'str' },
    { slot: 'boost:5:free:1', value: 'dex' },
    { slot: 'boost:5:free:2', value: 'con' },
    { slot: 'boost:5:free:3', value: 'wis' },
    { value: 'thief' },
    { slot: /^skill-training/, value: 'skill:acrobatics' },
    { slot: /^skill-training/, value: 'skill:athletics' },
    { slot: /^skill-training/, value: 'skill:crafting' },
    { slot: /^skill-training/, value: 'skill:deception' },
    { slot: /^skill-training/, value: 'skill:intimidation' },
    { slot: /^skill-training/, value: 'skill:medicine' },
    { slot: /^skill-training/, value: 'skill:society' },
    { slot: /^skill-training/, value: 'skill:survival' },
    { slot: /^skill-training/, value: 'skill:nature' },
    { slot: /^skill-increase:2/, value: 'skill:acrobatics' },
    { slot: /^skill-increase:3/, value: 'skill:stealth' },
    { slot: /^skill-increase:4/, value: 'skill:thievery' },
    { slot: /^skill-increase:5/, value: 'skill:deception' },
    { value: 'Gnomish' },
    { value: 'feat:forlorn' },
    { value: 'feat:ageless-patience' },
    { value: 'feat:trap-finder' },
    { value: 'feat:quick-draw' },
    { value: 'feat:scouts-warning' },
    { value: 'feat:fleet' },
    { value: 'feat:cat-fall' },
    { value: 'feat:streetwise' },
    { value: 'feat:wary-disarmament' },
    { value: 'feat:nimble-crawl' },
    { value: 'feat:terrain-stalker' },
    { value: 'rubble' },
  ],
  items: [
    { slug: 'player-core/weapon:rapier', carry: 'held1', runes: { potency: 1, striking: 1 } },
    { slug: 'player-core/weapon:shortbow', carry: 'worn', runes: { potency: 1 } },
    { slug: 'player-core/weapon:dagger', carry: 'worn', quantity: 9 },
    { slug: 'player-core/armor:leather-armor', carry: 'worn' },
    { slug: 'gm-core/equipment:bracelet-of-dashing', carry: 'worn', invested: true },
    { slug: 'gm-core/equipment:doubling-rings', carry: 'worn', invested: true },
  ],
};

describe('golden: Merisiel, level 5 rogue', () => {
  const build = buildGolden(registry, MERISIEL);

  test('every pick is placed and no slot is left open or invalid', () => {
    expect(build.unused).toEqual([]);
    expect(build.open).toEqual([]);
    expect(build.invalid).toEqual([]);
  });

  test('has the sheet worked by hand from Player Core', () => {
    // Attributes: Dex from elf, criminal, rogue (thief) and a free boost: 18 (+4), and 19 at 5 (+4); Str +2; Con: elf
    // free boost, elf flaw, free boost, boost at 5: +2; Int +1 (elf); Wis +3; Cha +0.
    // Level 5: trained +7, expert +9.
    expect(goldenSheet(registry, build)).toEqual({
      ac: 10 + 1 + 4 + 7, // leather +1 item, Dex +4 under its cap of 4, trained in light armour
      hp: 6 + (8 + 2) * 5, // elf 6, rogue 8 + Con 2 a level
      perception: 9 + 3, // expert, Wis
      fortitude: 7 + 2, // trained, Con
      reflex: 9 + 4, // expert, Dex
      will: 9 + 3, // expert, Wis
      classDc: 10 + 7 + 4, // trained, Dex
      speed: 30 + 5, // elf 30, Fleet
      skills: {
        acrobatics: 9 + 4 + 1, // expert at 2, bracelet of dashing +1 item
        arcana: 1,
        athletics: 7 + 2,
        crafting: 7 + 1,
        deception: 9 + 0, // expert at 5
        diplomacy: 0,
        intimidation: 7 + 0,
        medicine: 7 + 3,
        nature: 7 + 3, // in place of the Stealth both criminal and rogue give
        occultism: 1,
        performance: 0,
        religion: 3,
        society: 7 + 1,
        stealth: 9 + 4, // expert at 3
        survival: 7 + 3,
        thievery: 9 + 4, // thief's racket, expert at 4
        'lore:underworld': 7 + 1, // criminal
      },
      spellcasting: {},
      // Only held weapons Strike: the shortbow and daggers are worn.
      strikes: {
        // Rogue Weapon Expertise at 5: expert. Finesse: Dex to attack; Thief: Dex instead of Str to damage. Sneak
        // Attack's precision dice need an off-guard target, which the sheet does not assume.
        rapier: { attack: 9 + 4 + 1, damage: '2d6+4 piercing' },
        fist: { attack: 9 + 4, damage: '1d4+4 bludgeoning' },
      },
    });
  });
});
