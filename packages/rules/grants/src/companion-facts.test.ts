import { describe, expect, test } from 'bun:test';

import { CompanionKind, CompanionTier } from '@pioneer/rules/sdk';
import { predicateTable } from '@pioneer/rules/sdk/testing';

import { resolveGrants } from './resolve-grants';
import { entry, grantOf, inputsOf, picked } from './testing/builders';

const FAMILIAR_OPTION = 'self:companion:familiar';

/** The character's `self:companion:` options with `companions` live. */
function companionOptionsOf(companions: ReadonlyArray<CompanionKind> | undefined): ReadonlyArray<string> {
  const inputs = { ...inputsOf({ entries: [], roots: [] }), companions };

  return resolveGrants(inputs)
    .rollOptions.map(String)
    .filter((option: string) => option.startsWith('self:companion:'));
}

/** The `:tier:` options the character has with `companions` live and `tiers` reached. */
function tierOptionsOf(
  companions: ReadonlyArray<CompanionKind>,
  tiers: ReadonlySet<CompanionTier>,
): ReadonlyArray<string> {
  const inputs = { ...inputsOf({ entries: [], roots: [] }), companions, companionTiers: tiers };

  return resolveGrants(inputs)
    .rollOptions.map(String)
    .filter((option: string) => option.includes(':tier:'));
}

describe('the companion facts', () => {
  test('are the kind of each live companion', () => {
    expect(companionOptionsOf([CompanionKind.Familiar])).toEqual([FAMILIAR_OPTION]);
  });

  test('are none without a companion', () => {
    expect(companionOptionsOf([])).toEqual([]);
    expect(companionOptionsOf(undefined)).toEqual([]);
  });

  test('include each tier a live animal companion has reached', () => {
    const tiers = new Set([CompanionTier.Mature, CompanionTier.Nimble]);

    expect(tierOptionsOf([CompanionKind.AnimalCompanion], tiers).toSorted()).toEqual([
      'self:companion:animal-companion:tier:mature',
      'self:companion:animal-companion:tier:nimble',
    ]);
    expect(tierOptionsOf([CompanionKind.Familiar], tiers)).toEqual([]);
    expect(tierOptionsOf([], tiers)).toEqual([]);
  });

  test('are what a grant predicate reads', () => {
    const feature = entry('familiar-feat', [{ ...grantOf('trained'), predicate: predicateTable([FAMILIAR_OPTION]) }]);
    const trained = entry('trained');

    const items = (companions: ReadonlyArray<CompanionKind> | undefined): ReadonlyArray<string> =>
      resolveGrants({
        ...inputsOf({ entries: [feature, trained], roots: [picked('familiar-feat')] }),
        companions,
      }).items.map(({ entry: each }) => each.slug);

    expect(items([CompanionKind.Familiar])).toContain('trained');
    expect(items([])).not.toContain('trained');
  });
});
