import { describe, expect, test } from 'bun:test';

import { NamespaceKind, RulesMessage } from '@pioneer/rules/core';
import type { JsonObject } from '@pioneer/rules/core/testing';

import { rollOptionIssues } from './roll-option-check';
import { ContentPackBuilder } from './testing';

const mode = {
  key: 'RollOption',
  option: 'option:gloam-mode',
  toggleable: true,
  value: true,
  suboptions: [
    { value: 'mirror', label: 'Mirror Skin' },
    { value: 'sticky', label: 'Sticky Skin' },
  ],
};

/** A +1 to Will saves while the predicate's options all hold. */
function bonusWhen(...options: ReadonlyArray<string>): JsonObject {
  return {
    key: 'FlatModifier',
    selectors: ['save:will'],
    type: 'item',
    value: 1,
    predicate: { nodes: options, roots: options.map((_option, index) => index) },
  };
}

describe('rollOptionIssues (F2: no silent failure for modes and namespaces)', () => {
  test('a suboption the toggle offers, and situational options, are fine', () => {
    const pack = new ContentPackBuilder()
      .withEffect('gloam', 1, [mode, bonusWhen('option:gloam-mode:mirror', 'option:mental')])
      .build();

    expect(rollOptionIssues(pack)).toEqual([]);
  });

  test('a suboption the toggle does not offer is reported, naming the entry, the rule and the offered ones', () => {
    const pack = new ContentPackBuilder()
      .withEffect('gloam', 1, [mode, bonusWhen('option:gloam-mode:mirorr')])
      .build();

    expect(rollOptionIssues(pack)).toMatchObject([
      {
        entry: 'effect:gloam',
        path: ['rules', 1, 'predicate'],
        option: 'option:gloam-mode:mirorr',
        message: {
          key: RulesMessage.RollOptionUnknownSuboption,
          params: { option: 'option:gloam-mode:mirorr', toggle: 'option:gloam-mode', suboptions: 'mirror, sticky' },
        },
      },
    ]);
  });

  test("a toggle in another pack counts: a homebrew item may read an official toggle's suboptions", () => {
    const official = new ContentPackBuilder().withId('official').withEffect('gloam', 1, [mode]).build();
    const homebrew = new ContentPackBuilder().withEffect('charm', 1, [bonusWhen('option:gloam-mode:glassy')]).build();

    expect(rollOptionIssues(homebrew)).toEqual([]);
    expect(rollOptionIssues(homebrew, [official]).map(({ option }) => String(option))).toEqual([
      'option:gloam-mode:glassy',
    ]);
  });

  test('an option in a namespace the pack declares known is reported unless a RollOption or ChoiceSet sets it', () => {
    const pack = new ContentPackBuilder()
      .withNamespace('sanity', NamespaceKind.Known)
      .withEffect('madness', 1, [
        { key: 'RollOption', option: 'sanity:shaken' },
        {
          key: 'ChoiceSet',
          flag: 'phobia',
          rollOption: 'sanity:phobia',
          choices: [{ value: 'spiders', label: 'Spiders' }],
        },
        bonusWhen('sanity:shaken'),
        bonusWhen('sanity:phobia:spiders'),
        bonusWhen('sanity:broken'),
      ])
      .build();

    expect(rollOptionIssues(pack)).toMatchObject([
      { option: 'sanity:broken', message: { key: RulesMessage.RollOptionNeverSet, params: { namespace: 'sanity' } } },
    ]);
  });

  test("a namespace another pack declares too is that pack's to check", () => {
    const core = new ContentPackBuilder().withId('core').withNamespace('feat', NamespaceKind.Known).build();
    const pack = new ContentPackBuilder()
      .withNamespace('feat', NamespaceKind.Known)
      .withEffect('x', 1, [bonusWhen('feat:shield-block')])
      .build();

    expect(rollOptionIssues(pack, [core])).toEqual([]);
  });
});
