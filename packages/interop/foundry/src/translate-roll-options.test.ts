import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId } from '@pioneer/rules/sdk';

import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

function translated(raw: Fields, item = 'Bands of Imprisonment'): RuleTranslation {
  return translateRules(ENTRY, [raw], { lang: { PF2E: { Label: 'Divine Spark' } }, values: { item } });
}

/** The rules of a translation that left nothing behind, widened so toEqual takes partial expected literals. */
function rulesOf(raw: Fields): ReadonlyArray<unknown> {
  const { rules, untranslated } = translated(raw);

  expect(untranslated).toEqual([]);

  // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
  return rules;
}

/** A toggleable RollOption, unless the fields say otherwise. */
function toggle(fields: Fields): Fields {
  return { key: RuleElementKey.RollOption, toggleable: true, ...fields };
}

/** A RollOption as the translation writes it: the fields, under their key. */
function rollOption(fields: Fields): Fields {
  return { key: RuleElementKey.RollOption, ...fields };
}

describe('RollOption from Foundry', () => {
  test('a bare option is under the option namespace, and a label is the toggle display label', () => {
    const rules = rulesOf(toggle({ label: 'PF2E.Label', option: 'marked-for-death' }));

    expect(rules).toEqual([
      rollOption({ display: { label: 'Divine Spark' }, option: 'option:marked-for-death', toggleable: true }),
    ]);
  });

  test('an option in a namespace stays, with its starting state and predicate', () => {
    const rules = rulesOf(
      toggle({
        option: 'target:condition:off-guard',
        predicate: ['bracers-of-devotion:blessed-shield'],
        value: true,
      }),
    );

    expect(rules).toEqual([
      rollOption({
        option: 'target:condition:off-guard',
        predicate: ['bracers-of-devotion:blessed-shield'],
        toggleable: true,
        value: true,
      }),
    ]);
  });

  test('a domain is a selector, so a skill is by its statistic', () => {
    const rules = rulesOf(toggle({ domain: 'performance', option: 'playing' }));

    expect(rules).toEqual([rollOption({ domain: 'skill:performance', option: 'option:playing', toggleable: true })]);
  });

  test('suboptions keep their values, a label naming the item is its name, and placement fields are dropped', () => {
    const rules = rulesOf(
      toggle({
        domain: 'damage',
        option: 'spark-dancer',
        phase: 'beforeDerived',
        placement: 'spellcasting',
        suboptions: [
          { label: 'PF2E.Label', value: 'fire' },
          { label: '{item|name}', value: 'electricity', predicate: ['self:effect:spark'] },
        ],
      }),
    );

    expect(rules).toEqual([
      rollOption({
        domain: 'damage',
        option: 'option:spark-dancer',
        suboptions: [
          { label: 'Divine Spark', value: 'fire' },
          { label: 'Bands of Imprisonment', value: 'electricity', predicate: ['self:effect:spark'] },
        ],
        toggleable: true,
      }),
    ]);
  });

  test('a mergeable toggle keeps its mergeable flag for the engine to pool its suboptions', () => {
    const rules = rulesOf(
      toggle({
        label: 'PF2E.Label',
        mergeable: true,
        option: 'spellshape',
        placement: 'spellcasting',
        suboptions: [{ label: '{item|name}', value: 'bloodline-conduit' }],
      }),
    );

    expect(rules).toEqual([
      rollOption({
        display: { label: 'Divine Spark' },
        mergeable: true,
        option: 'option:spellshape',
        suboptions: [{ label: 'Bands of Imprisonment', value: 'bloodline-conduit' }],
        toggleable: true,
      }),
    ]);
  });

  test.each([
    ['disabledIf', { disabledIf: [{ not: 'amp-spell' }], disabledValue: false }],
    ['a toggleable that is no flag', { toggleable: 'totm' }],
    ['a mergeable that is no flag', { mergeable: 'yes' }],
    ['alwaysActive', { alwaysActive: true }],
    ['count', { count: true }],
    ['requiresEquipped', { requiresEquipped: false }],
    ['an option read from an actor flag', { option: 'draconic-benefactor:{actor|flags.system.dragon}' }],
  ])('%s has no Pioneer meaning yet, so the element is kept for the backlog', (_case, extra) => {
    const raw = toggle({ option: 'finisher', ...extra });

    expect(translated(raw).untranslated).toEqual([{ entry: ENTRY, key: RuleElementKey.RollOption, raw }]);
  });

  test('a predicate reading <option>:<suboption> of a toggle of the entry is under the option namespace', () => {
    const parent = toggle({ option: 'divine-spark', suboptions: [{ label: 'PF2E.Label', value: 'bands' }] });

    const { rules, untranslated } = translateRules(
      ENTRY,
      [parent, { key: RuleElementKey.FlatModifier, predicate: ['divine-spark:bands'], selector: 'ac', value: 1 }],
      { lang: { PF2E: { Label: 'Bands' } }, values: { item: 'Divine Spark' } },
    );

    expect(untranslated).toEqual([]);
    // SAFETY: the translation of a modifier has the fields the test reads.
    const [, modifier] = rules as ReadonlyArray<{ readonly predicate?: unknown }>;

    expect(modifier?.predicate).toEqual(['option:divine-spark:bands']);
  });
});
