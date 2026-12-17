import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId } from '@pioneer/rules/sdk';

import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');
const OFF_GUARD = 'Compendium.pf2e.conditionitems.Item.Off-Guard';

function translated(raw: Fields): RuleTranslation {
  return translateRules(ENTRY, [raw], { lang: {}, values: { item: 'Gang Up' } });
}

describe('EphemeralEffect from Foundry', () => {
  test('a condition on the target for a strike is the target-condition roll option in that domain', () => {
    const { rules, untranslated } = translated({
      key: 'EphemeralEffect',
      predicate: ['target:adjacent'],
      selectors: ['strike-attack-roll', 'strike-damage'],
      uuid: OFF_GUARD,
    });

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    expect(rules as ReadonlyArray<unknown>).toEqual([
      {
        key: RuleElementKey.RollOption,
        domain: 'strike-attack-roll',
        option: 'target:condition:off-guard',
        predicate: ['target:adjacent'],
      },
    ]);
  });

  test('strike and spell attacks together are the attack-roll domain', () => {
    const { rules } = translated({
      key: 'EphemeralEffect',
      selectors: ['strike-attack-roll', 'spell-attack-roll', 'strike-damage', 'attack-spell-damage'],
      uuid: OFF_GUARD,
    });

    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    expect(rules as ReadonlyArray<unknown>).toEqual([
      { key: RuleElementKey.RollOption, domain: 'attack-roll', option: 'target:condition:off-guard' },
    ]);
  });

  test('a bare attack selector is its own domain, and a multi-word condition is a hyphenated slug', () => {
    const { rules } = translated({
      key: 'EphemeralEffect',
      selectors: 'attack',
      uuid: 'Compendium.pf2e.conditionitems.Item.Persistent Damage',
    });

    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    expect(rules as ReadonlyArray<unknown>).toEqual([
      { key: RuleElementKey.RollOption, domain: 'attack', option: 'target:condition:persistent-damage' },
    ]);
  });

  test.each([
    ['an effect item', { uuid: 'Compendium.pf2e.equipment-effects.Item.Effect: Bismuth Armor', selectors: 'attack' }],
    ['one on the origin', { uuid: OFF_GUARD, selectors: 'strike-attack-roll', affects: 'origin' }],
    ['selectors of two weapons', { uuid: OFF_GUARD, selectors: ['bite-attack-roll', 'kusarigama-attack-roll'] }],
    ['no selectors', { uuid: OFF_GUARD }],
    [
      'a roll that is not damage beside the attack',
      { uuid: OFF_GUARD, selectors: ['strike-attack-roll', 'skill-check'] },
    ],
    [
      'two attacks that are not strike and spell',
      { uuid: OFF_GUARD, selectors: ['strike-attack-roll', 'bite-attack-roll'] },
    ],
  ])('%s is kept for the backlog', (_case, extra) => {
    const raw = { key: 'EphemeralEffect', ...extra };

    expect(translated(raw).untranslated).toEqual([{ entry: ENTRY, key: 'EphemeralEffect', raw }]);
  });
});
