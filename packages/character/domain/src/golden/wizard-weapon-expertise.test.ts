/**
 * E17: Wizard Weapon Expertise (Core Rulebook, 11th level): "You gain expert proficiency in the club, crossbow, dagger,
 * heavy crossbow, staff, and unarmed attacks." The Core Rulebook wizard starts trained in those five weapons only, so a
 * spear stays untrained. The Player Core wizard is trained in every simple weapon and its 11th-level Weapon Expertise
 * raises them all, the spear included.
 */
import { describe, expect, test } from 'bun:test';

import { buildGolden } from './golden-build';
import type { GoldenSpec } from './golden-build';
import { GOLDEN_PACKS, officialRegistry } from './golden-registry';
import { goldenSheet } from './golden-sheet';

const registry = await officialRegistry([...GOLDEN_PACKS, 'core-rulebook']);

/** The two wizards by content id, as both books' class is `class:wizard`. */
const LEGACY_WIZARD = '64d2cb8b-ba2e-5655-91de-a3aec37b7474';
const WIZARD = 'f3352dd2-db8b-54cf-a9b8-9e6220dc65b2';

const spec = (level: number, wizard: string): GoldenSpec => ({
  name: 'Ezren',
  level,
  legacyContent: wizard === LEGACY_WIZARD,
  ancestry: 'ancestry:human',
  picks: [
    { slot: 'heritage', value: 'heritage:versatile-human' },
    { slot: 'background', value: 'background:scholar' },
    { slot: 'class', value: wizard },
    { slot: /^boost:1:ancestry/, value: 'int' },
    { slot: /^boost:1:ancestry/, value: 'dex' },
    { slot: /^boost:1:background/, value: 'int' },
    { slot: /^boost:1:background/, value: 'wis' },
    { slot: 'boost:1:free:0', value: 'int' },
    { slot: 'boost:1:free:1', value: 'dex' },
    { slot: 'boost:1:free:2', value: 'con' },
    { slot: 'boost:1:free:3', value: 'wis' },
  ],
  items: [
    { slug: 'player-core/weapon:staff', carry: 'held1' },
    { slug: 'player-core/weapon:spear', carry: 'held1' },
  ],
});

/** Staff, fist and spear attack modifiers. Str +0, Dex +2 (the fist is finesse); no boosts are placed at 5 or 10. */
function attacks(level: number, wizard: string): ReadonlyArray<number | undefined> {
  const { strikes } = goldenSheet(registry, buildGolden(registry, spec(level, wizard)));

  return [strikes['staff']?.attack, strikes['fist']?.attack, strikes['spear']?.attack];
}

describe('E17: Wizard Weapon Expertise', () => {
  test('a Core Rulebook wizard is trained in the staff at 10th level and expert at 11th; the spear stays untrained', () => {
    expect(attacks(10, LEGACY_WIZARD)).toEqual([10 + 2, 10 + 2 + 2, 0]);
    expect(attacks(11, LEGACY_WIZARD)).toEqual([11 + 4, 11 + 4 + 2, 0]);
  });

  test("a Player Core wizard's Weapon Expertise raises every simple weapon, the spear included", () => {
    expect(attacks(10, WIZARD)).toEqual([10 + 2, 10 + 2 + 2, 10 + 2]);
    expect(attacks(11, WIZARD)).toEqual([11 + 4, 11 + 4 + 2, 11 + 4]);
  });
});
