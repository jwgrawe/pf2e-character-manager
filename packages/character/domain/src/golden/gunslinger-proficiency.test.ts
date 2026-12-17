import { describe, expect, test } from 'bun:test';

import { buildGolden } from './golden-build';
import type { GoldenSpec } from './golden-build';
import { officialRegistry } from './golden-registry';
import { goldenSheet } from './golden-sheet';

const registry = await officialRegistry();

/** A level 1 gunslinger (Guns & Gears) with Dexterity 18 holding a flintlock pistol and an arquebus. */
const GUNSLINGER: GoldenSpec = {
  name: 'Gunslinger',
  level: 1,
  ancestry: 'ancestry:human',
  picks: [
    { slot: 'heritage', value: 'heritage:versatile-human' },
    { slot: 'background', value: 'background:warrior' },
    { slot: 'class', value: 'class:gunslinger' },
    { slot: /^boost:1:ancestry/, value: 'dex' },
    { slot: /^boost:1:ancestry/, value: 'wis' },
    { slot: /^boost:1:background/, value: 'str' },
    { slot: /^boost:1:background/, value: 'dex' },
    { slot: /^boost:1:class/, value: 'dex' },
    { slot: 'boost:1:free:0', value: 'dex' },
    { slot: 'boost:1:free:1', value: 'con' },
    { slot: 'boost:1:free:2', value: 'wis' },
    { slot: 'boost:1:free:3', value: 'str' },
  ],
  items: [
    { slug: 'guns-and-gears/weapon:flintlock-pistol', carry: 'held1' },
    { slug: 'guns-and-gears/weapon:arquebus', carry: 'held2' },
  ],
};

describe("a gunslinger's firearms (E7)", () => {
  test('are attacked with at expert, from the class’s MartialProficiency elements, not at trained', () => {
    const { strikes } = goldenSheet(registry, buildGolden(registry, GUNSLINGER));

    // Expert +5 at level 1 and Dex +4; Strength adds nothing to a ranged weapon's damage. The fist stays trained.
    // Slinger's Precision, a class feature, adds 1d4 precision to a firearm that isn't repeating (E18: the build's
    // rules reach its Strikes).
    expect(strikes).toEqual({
      'flintlock-pistol': { attack: 5 + 4, damage: '1d4 piercing, 1d4 piercing precision' },
      arquebus: { attack: 5 + 4, damage: '1d8 piercing, 1d4 piercing precision' },
      fist: { attack: 3 + 4, damage: '1d4+2 bludgeoning' },
    });
  });
});
