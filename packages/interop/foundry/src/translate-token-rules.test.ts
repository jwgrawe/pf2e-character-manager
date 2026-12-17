import { describe, expect, test } from 'bun:test';

import { ContentId } from '@pioneer/rules/sdk';

import { translateRules } from './translate-rules';
import { DroppedReason } from './translate-token-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

const TOKEN_LIGHT = {
  key: 'TokenLight',
  predicate: ['active-lantern'],
  value: { bright: 30, dim: 60, color: '#975335', animation: { type: 'torch', speed: 1, intensity: 4 } },
};

describe('rule elements that only change a Foundry token', () => {
  test.each([
    ['TokenLight', TOKEN_LIGHT],
    ['TokenEffectIcon', { key: 'TokenEffectIcon', predicate: ['lit-torch'] }],
    ['TokenMark', { key: 'TokenMark', tag: 'marked-for-death' }],
  ])('%s is dropped on purpose, not kept for the backlog', (key, raw) => {
    const { rules, untranslated, dropped } = translateRules(ENTRY, [raw], { lang: {}, values: { item: 'Lantern' } });

    expect(rules).toEqual([]);
    expect(untranslated).toEqual([]);
    expect(dropped).toEqual([{ entry: ENTRY, key, reason: DroppedReason.TokenOnly }]);
  });

  test('the Hit Points a condition costs by its value are covered by its maximum Hit Points modifier', () => {
    const drained = {
      key: 'LoseHitPoints',
      reevaluateOnUpdate: true,
      value: 'max(1,@actor.level) * @item.badge.value',
    };

    const { rules, untranslated, dropped } = translateRules(ENTRY, [drained], {
      lang: {},
      values: { item: 'Drained' },
    });

    expect(rules).toEqual([]);
    expect(untranslated).toEqual([]);
    expect(dropped).toEqual([{ entry: ENTRY, key: 'LoseHitPoints', reason: DroppedReason.Covered }]);
  });

  test('a fixed or level-based LoseHitPoints is translated, its formula in Pioneer spelling', () => {
    const mutagen = { key: 'LoseHitPoints', recoverable: false, value: '2*@actor.level' };

    const { rules, untranslated, dropped } = translateRules(ENTRY, [mutagen], {
      lang: {},
      values: { item: 'Mutagen' },
    });

    expect(untranslated).toEqual([]);
    expect(dropped).toEqual([]);
    // SAFETY: widening only, so toEqual takes the partial expected literal.
    expect(rules as ReadonlyArray<unknown>).toEqual([
      { key: 'LoseHitPoints', recoverable: false, value: '2 * @level' },
    ]);
  });

  test('the other elements of the entry are translated as they were', () => {
    const modifier = { key: 'FlatModifier', selector: 'ac', value: 1 };
    const unknown = { key: 'Nonsense' };

    const { rules, untranslated, dropped } = translateRules(ENTRY, [TOKEN_LIGHT, modifier, unknown], {
      lang: {},
      values: { item: 'Lantern' },
    });

    expect(rules).toHaveLength(1);
    expect(untranslated).toEqual([{ entry: ENTRY, key: 'Nonsense', raw: unknown }]);
    expect(dropped).toHaveLength(1);
  });
});

describe('an item that names itself', () => {
  const RENAME = {
    itemId: '{item|id}',
    key: 'ItemAlteration',
    mode: 'override',
    property: 'name',
    value: 'PF2E.NPCAbility.Nemesis.AdditionalDamage.Name',
  };

  test('an unconditional rename to a lang key is dropped as restated', () => {
    const { rules, untranslated, dropped } = translateRules(ENTRY, [RENAME], {
      lang: {},
      values: { item: 'Additional Damage' },
    });

    expect(rules).toEqual([]);
    expect(untranslated).toEqual([]);
    expect(dropped).toEqual([{ entry: ENTRY, key: 'ItemAlteration', reason: DroppedReason.Restated }]);
  });

  test.each([
    ['a text that is not a lang key', { value: 'Additional Damage' }],
    ['a mode that adds', { mode: 'add' }],
    ['a description', { property: 'description' }],
    ['another item', { itemId: '{item|flags.system.rulesSelections.item}' }],
  ])('%s stays for the backlog', (_name, change) => {
    const { untranslated, dropped } = translateRules(ENTRY, [{ ...RENAME, ...change }], {
      lang: {},
      values: { item: 'Additional Damage' },
    });

    expect(dropped).toEqual([]);
    expect(untranslated).toHaveLength(1);
  });

  test('an empty predicate does not stop the drop', () => {
    const { dropped } = translateRules(ENTRY, [{ ...RENAME, predicate: [] }], {
      lang: {},
      values: { item: 'Additional Damage' },
    });

    expect(dropped).toHaveLength(1);
  });

  test('a rename that depends on the character stays for the backlog', () => {
    const { untranslated, dropped } = translateRules(ENTRY, [{ ...RENAME, predicate: ['item:tag:mindshifted'] }], {
      lang: {},
      values: { item: 'Cranial Detonation' },
    });

    expect(dropped).toEqual([]);
    expect(untranslated).toHaveLength(1);
  });
});
