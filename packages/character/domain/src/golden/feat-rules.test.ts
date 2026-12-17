/**
 * Feats, class features and a background whose rules the Foundry import left in its backlog, now written by hand (engine backlog E8,
 * E9, E10 and E16), each checked by its numbers on a built character:
 * - E16 Sneak Attack: 1d6 precision on an agile, finesse or ranged Strike against an off-guard target, 2d6 at 5th
 *   level, 3d6 at 11th and 4d6 at 17th; Sneak Attacker gives a non-rogue 1d4, 1d6 from 6th level.
 * - E8 Powerful Fist: the monk's fist deals 1d6.
 * - E9 Untrained Improvisation: untrained skills add the level − 2, the level − 1 from 5th, the full level from 7th.
 * - E10 Ancestral Longevity: one skill the character picks is trained.
 * - E11 Scout: the background trains a Lore of the terrain picked (Forest Lore, Cavern Lore).
 * - E12 Champion: Cause is a choice of the seven causes, whose reaction it grants; a champion needs a deity.
 */
import { deriveStrikes } from '@pioneer/rules/engine';
import { Selector } from '@pioneer/rules/sdk';
import { describe, expect, test } from 'bun:test';

import { characterStatisticInputs, characterStatistics, characterStrikeRules } from '../character-statistics';
import { characterGrants } from '../class-build';
import { characterSlots } from '../character-slot-status';
import { slotCandidates } from '../slot-candidates';
import { buildGolden } from './golden-build';
import type { GoldenBuild, GoldenPick, GoldenSpec } from './golden-build';
import { officialRegistry } from './golden-registry';
import { goldenSheet } from './golden-sheet';

const registry = await officialRegistry();

/** A human farmhand of `className` at `level` with the first boosts placed (a key attribute choice to Str) and `picks` on top. */
function human(level: number, className: string, picks: ReadonlyArray<GoldenPick>, items: GoldenSpec['items'] = []): GoldenBuild {
  return buildGolden(registry, {
    name: 'Test',
    level,
    ancestry: 'ancestry:human',
    picks: [
      { slot: 'heritage', value: 'heritage:versatile-human' },
      { slot: 'background', value: 'background:farmhand' },
      { slot: 'class', value: className },
      { slot: 'boost:1:ancestry:0', value: 'str' },
      { slot: 'boost:1:ancestry:1', value: 'dex' },
      { slot: /^boost:1:background:0/, value: 'con' },
      { slot: /^boost:1:background:1/, value: 'wis' },
      { slot: /^boost:1:class/, value: 'str' },
      { slot: 'boost:1:free:0', value: 'str' },
      { slot: 'boost:1:free:1', value: 'dex' },
      { slot: 'boost:1:free:2', value: 'con' },
      { slot: 'boost:1:free:3', value: 'wis' },
      ...picks,
    ],
    items,
  });
}

/** The extra dice a Strike deals when its roll claims every situation it depends on (the target is off-guard). */
function claimedExtra(build: GoldenBuild, slug: string): ReadonlyArray<{ count: number; die: string; category: string | undefined }> {
  const { document, content: slots } = build;
  const context = { registry, slots, variants: [] };
  const inputs = characterStatisticInputs(registry, document, context);
  const stats = characterStatistics(document, { ...context, inputs });
  const rules = characterStrikeRules({ ...context, inputs }, document);
  const strike = deriveStrikes(inputs.weapons ?? [], stats, rules).find((each) => String(each.weapon.slug) === slug);
  const selector = Selector.parse(`strike:${slug}`);
  const claimed =
    rules === undefined ? undefined : { ...rules, situations: new Map([[selector, new Set(strike?.conditional ?? [])]]) };
  const after = deriveStrikes(inputs.weapons ?? [], stats, claimed).find((each) => String(each.weapon.slug) === slug);

  return (after?.damage?.extra ?? []).map(({ count, die, category }) => ({ count: Number(count), die: String(die), category }));
}

const RAPIER = [{ slug: 'player-core/weapon:rapier', carry: 'held1' as const }];
const LONGSWORD = [{ slug: 'player-core/weapon:longsword', carry: 'held1' as const }];

describe('E16: Sneak Attack', () => {
  test.each([
    [1, 1],
    [4, 1],
    [5, 2],
    [10, 2],
    [11, 3],
    [16, 3],
    [17, 4],
    [20, 4],
  ])('a level %i rogue deals %id6 precision with a rapier against an off-guard target', (level, dice) => {
    const build = human(level, 'class:rogue', [{ value: 'thief' }], RAPIER);

    expect(claimedExtra(build, 'rapier')).toEqual([{ count: dice, die: 'd6', category: 'precision' }]);
  });

  test('the dice wait on an off-guard target: the sheet alone shows none', () => {
    const build = human(5, 'class:rogue', [{ value: 'thief' }], RAPIER);

    expect(goldenSheet(registry, build).strikes['rapier']?.damage).toBe('1d6+3 piercing');
  });

  test('a longsword (not agile or finesse) gets none', () => {
    const build = human(5, 'class:rogue', [{ value: 'thief' }], LONGSWORD);

    expect(claimedExtra(build, 'longsword')).toEqual([]);
  });

  test.each([
    [4, 'd4'],
    [6, 'd6'],
  ])('a level %i fighter with Sneak Attacker deals 1%s precision', (level, die) => {
    const build = human(level, 'class:fighter', [{ value: 'feat:rogue-dedication' }, { value: 'feat:sneak-attacker' }], RAPIER);

    expect(build.unused.map(({ value }) => value)).not.toContain('feat:sneak-attacker');
    expect(claimedExtra(build, 'rapier')).toEqual([{ count: 1, die, category: 'precision' }]);
  });
});

describe('E8: Powerful Fist', () => {
  test("a monk's fist deals 1d6; a fighter's stays 1d4", () => {
    const monk = goldenSheet(registry, human(1, 'class:monk', []));
    const fighter = goldenSheet(registry, human(1, 'class:fighter', []));

    expect(monk.strikes['fist']?.damage).toMatch(/^1d6[+-]?\d* bludgeoning$/u);
    expect(fighter.strikes['fist']?.damage).toMatch(/^1d4[+-]?\d* bludgeoning$/u);
  });
});

describe('E9: Untrained Improvisation', () => {
  /** Occultism (untrained) and Athletics (trained by the farmhand) with and without the feat. */
  function gain(level: number): readonly [number, number] {
    const without = goldenSheet(registry, human(level, 'class:fighter', []));
    const withFeat = goldenSheet(registry, human(level, 'class:fighter', [{ value: 'feat:untrained-improvisation' }]));

    return [
      (withFeat.skills['occultism'] ?? Number.NaN) - (without.skills['occultism'] ?? Number.NaN),
      (withFeat.skills['athletics'] ?? Number.NaN) - (without.skills['athletics'] ?? Number.NaN),
    ];
  }

  test.each([
    [3, 3 - 2],
    [4, 4 - 2],
    [5, 5 - 1],
    [6, 6 - 1],
    [7, 7],
    [12, 12],
  ])('at level %i an untrained skill gains %i; a trained one nothing', (level, bonus) => {
    expect(gain(level)).toEqual([bonus, 0]);
  });
});

describe('E10: Ancestral Longevity', () => {
  /** An arctic elf fighter, with `picks` on top. */
  function elf(picks: ReadonlyArray<GoldenPick>): GoldenBuild {
    return buildGolden(registry, {
      name: 'Test',
      level: 1,
      ancestry: 'ancestry:elf',
      picks: [
        { slot: 'heritage', value: 'heritage:arctic-elf' },
        { slot: 'background', value: 'background:farmhand' },
        { slot: 'class', value: 'class:fighter' },
        { slot: /^boost:1:class/, value: 'str' },
        ...picks,
      ],
    });
  }

  test('the skill picked is trained', () => {
    // Its prerequisite ("at least 100 years old") can't be checked; the build holds it as an import would.
    const build = elf([{ value: 'feat:ancestral-longevity' }, { slot: /Ancestral Longevity/u, value: 'occultism' }]);

    expect(build.unused).toEqual([]);
    expect(build.invalid).toEqual([]);
    // Trained at 1st level: level + 2 over untrained.
    expect((goldenSheet(registry, build).skills['occultism'] ?? 0) - (goldenSheet(registry, elf([])).skills['occultism'] ?? 0)).toBe(3);
  });
});

describe('E11: Scout terrain Lore', () => {
  test.each([['lore:forest'], ['lore:cavern']])('the scout picks %s and is trained in it', (lore) => {
    const build = human(1, 'class:rogue', [{ slot: /Scout/u, value: lore }]);
    const scout = buildGolden(registry, {
      name: 'Test',
      level: 1,
      ancestry: 'ancestry:human',
      picks: [
        { slot: 'heritage', value: 'heritage:versatile-human' },
        { slot: 'background', value: 'background:scout' },
        { slot: 'class', value: 'class:rogue' },
        { slot: /Scout/u, value: lore },
      ],
    });

    expect(build.unused.map(({ value }) => value)).toContain(lore);
    expect(scout.unused).toEqual([]);
    // Trained at 1st level (+3) and Int +0.
    expect(goldenSheet(registry, scout).skills[lore]).toBe(3);
    expect(goldenSheet(registry, scout).skills['survival']).toBe(3);
  });
});

describe('E12: Champion cause and deity', () => {
  const champion = (picks: ReadonlyArray<GoldenPick>): GoldenBuild => human(1, 'class:champion', picks);
  // The grant lookup's slugs have no kind: `retributive-strike`.
  const granted = (build: GoldenBuild): ReadonlyArray<string> =>
    characterGrants(build.document, build.content).items.map(({ entry }) => String(entry.slug));

  test('Cause offers the seven causes', () => {
    const build = champion([]);
    const cause = characterSlots(build.document, build.content).find(({ key }) => build.open.includes(`${key} (Cause)`));
    const offered = cause === undefined ? [] : slotCandidates(build.document, build.content, cause);

    expect(offered.map((value) => String(build.content.lookup.entry(value as never)?.slug)).toSorted()).toEqual([
      'desecration',
      'grandeur',
      'iniquity',
      'justice',
      'liberation',
      'obedience',
      'redemption',
    ]);
  });

  test.each([
    ['class-feature:justice', 'retributive-strike'],
    ['class-feature:iniquity', 'destructive-vengeance'],
  ])('%s grants %s', (cause, reaction) => {
    const build = champion([{ slot: /Cause/u, value: cause }]);

    expect(build.unused).toEqual([]);
    expect(granted(build)).toContain(reaction);
  });

  test('the deity slot is open until a deity is picked', () => {
    expect(champion([]).open).toContain('deity (root)');
    expect(human(1, 'class:fighter', []).open).not.toContain('deity (root)');
  });
});
