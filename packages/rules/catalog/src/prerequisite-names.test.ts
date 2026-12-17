import { describe, expect, test } from 'bun:test';

import { ContentKind, RollOption } from '@pioneer/rules/sdk';

import { prerequisiteNames } from './prerequisite-names';
import type { NamedEntry } from './prerequisite-names';
import { entry, skill } from './testing/prerequisite-entries';

const named = (kind: ContentKind, option: string): NamedEntry => ({ kind, option: RollOption.parse(option) });

describe('prerequisite names', () => {
  test('index named kinds, and the class features a dedication offers, but other class features not by name, variants by their name without brackets, and ranked statistics', () => {
    const names = prerequisiteNames([
      entry('Shield Block', 'feat', { category: 'general' }),
      entry('Shield Block', 'class-feature', {}),
      entry('Leaf Order', 'class-feature', { tags: ['druid-order'] }),
      entry('Counterspell (Prepared)', 'feat', { category: 'class' }),
      skill('Athletics', 'skill:athletics'),
      skill('Perception', 'perception'),
      skill('Fortitude', 'save:fortitude'),
    ]);

    expect(names.entries.get('shield block')).toStrictEqual([named(ContentKind.Feat, 'feat:shield-block')]);
    expect(names.entries.get('leaf order')).toStrictEqual([named(ContentKind.ClassFeature, 'feature:leaf-order')]);
    expect(names.entries.get('leaf order muse')).toBeUndefined();
    expect(names.entries.get('shield block')).not.toContainEqual(
      named(ContentKind.ClassFeature, 'feature:shield-block'),
    );
    expect(names.variants.get('counterspell')).toStrictEqual([named(ContentKind.Feat, 'feat:counterspell-prepared')]);
    expect(names.statistics).toStrictEqual(
      new Map([
        ['athletics', 'skill:athletics'],
        ['perception', 'perception'],
      ]),
    );
  });

  test('index class features by name, a picked one with its kind too, and an action by what grants it (E24)', () => {
    const action = entry('Spellstrike', 'action', { cost: 'two', category: 'offensive' });
    const names = prerequisiteNames([
      entry('Rogue', 'class', { keyAttribute: ['dex'], hitPoints: 8, additionalSkills: 7 }),
      entry('Ruffian', 'class-feature', { tags: ['rogue-racket'] }),
      entry('Spirit Instinct', 'class-feature', { tags: ['barbarian-instinct'] }),
      action,
      entry('Spellstriker', 'feat', { category: 'class' }, [{ key: 'GrantItem', item: action.id }]),
      entry('Effect: Borrowed Strike', 'effect', { category: 'feat', duration: { type: 'unlimited' } }, [{ key: 'GrantItem', item: action.id }]),
    ]);

    expect(names.features.get('ruffian')).toStrictEqual([RollOption.parse('feature:ruffian')]);
    expect(names.features.get('ruffian racket')).toStrictEqual([RollOption.parse('feature:ruffian')]);
    expect(names.features.get('spirit instinct')).toStrictEqual([RollOption.parse('feature:spirit-instinct')]);
    expect(names.features.get('spirit instinct instinct')).toBeUndefined();
    expect(names.features.get('spellstrike')).toStrictEqual([RollOption.parse('feat:spellstriker')]);
    expect(names.entries.get('ruffian')).toBeUndefined();
  });
});
