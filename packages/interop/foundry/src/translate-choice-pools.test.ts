import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId, ContentKind } from '@pioneer/rules/sdk';

import { choicePoolsOf } from './translate-choice-pools';
import type { PoolSource } from './translate-choice-pools';
import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

const LANG = { PF2E: { Air: 'Air', Earth: 'Earth', Prompt: 'Pick one.', Agile: 'Agile', Line: 'Line' } };

const ELEMENTS = 'flags.system.kineticist.elements';
const GATE_CHOICE = { key: RuleElementKey.ChoiceSet, choices: ELEMENTS, flag: 'element', prompt: 'PF2E.Prompt' };

function adds(path: string, value: Fields): Fields {
  return { key: 'ActiveEffectLike', mode: 'add', path, value };
}

const AIR_GATE: PoolSource = {
  kind: ContentKind.ClassFeature,
  slug: 'class-feature:air-gate',
  rules: [adds(ELEMENTS, { label: 'PF2E.Air', value: 'air' })],
};

const EARTH_GATE: PoolSource = {
  kind: ContentKind.ClassFeature,
  slug: 'class-feature:earth-gate',
  rules: [adds(ELEMENTS, { label: 'PF2E.Earth', value: 'earth' })],
};

const KINETIC_GATE: PoolSource = {
  kind: ContentKind.ClassFeature,
  slug: 'class-feature:kinetic-gate',
  rules: [{ key: 'ActiveEffectLike', mode: 'override', path: ELEMENTS, priority: 19, value: [] }, GATE_CHOICE],
};

function translated(raws: ReadonlyArray<unknown>, sources: ReadonlyArray<PoolSource>): RuleTranslation {
  return translateRules(ENTRY, raws, { lang: LANG, values: { item: 'Gate Junction' }, pools: choicePoolsOf(sources) });
}

describe('a ChoiceSet that reads an actor flag other items fill', () => {
  const sources = [AIR_GATE, EARTH_GATE, KINETIC_GATE];

  test('lists each option an item adds, offered while the item that adds it is on the character', () => {
    const { rules, untranslated } = translated([GATE_CHOICE], sources);

    expect(untranslated).toEqual([]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    expect(rules as ReadonlyArray<unknown>).toEqual([
      {
        key: RuleElementKey.ChoiceSet,
        flag: 'element',
        prompt: 'Pick one.',
        choices: [
          { value: 'air', label: 'Air', predicate: ['feature:air-gate'] },
          { value: 'earth', label: 'Earth', predicate: ['feature:earth-gate'] },
        ],
      },
    ]);
  });

  test('the elements that fill the flag are dropped as pooled, the reset too', () => {
    const adding = translated(AIR_GATE.rules, sources);
    const resetting = translated(KINETIC_GATE.rules.slice(0, 1), sources);

    expect(adding.rules).toEqual([]);
    expect(adding.untranslated).toEqual([]);
    expect(adding.dropped).toEqual([{ entry: ENTRY, key: 'ActiveEffectLike', reason: 'pooled' }]);
    expect(resetting.dropped).toEqual([{ entry: ENTRY, key: 'ActiveEffectLike', reason: 'pooled' }]);
  });

  test('two items that add the same option offer it while either is on the character', () => {
    const twin: PoolSource = { ...AIR_GATE, slug: 'class-feature:air-twin' };
    const { rules } = translated([GATE_CHOICE], [AIR_GATE, twin, KINETIC_GATE]);

    expect(rules[0]).toMatchObject({
      choices: [{ value: 'air', predicate: [{ or: ['feature:air-gate', 'feature:air-twin'] }] }],
    });
  });

  test('a pick with a colon is a slug, and so is the roll option that reads it', () => {
    const power: PoolSource = {
      kind: ContentKind.ClassFeature,
      slug: 'class-feature:dragon-deviant',
      rules: [
        adds('flags.system.deviantAbilities.awakenedChoices.lesser', {
          label: 'PF2E.Agile',
          predicate: [{ not: 'awakening:blasting-beams:agile' }, 'feat:blasting-beams'],
          value: 'blasting-beams:agile',
        }),
      ],
    };

    const choice = {
      key: RuleElementKey.ChoiceSet,
      choices: 'flags.system.deviantAbilities.awakenedChoices.lesser',
      flag: 'awakenedPower',
      prompt: 'PF2E.Prompt',
      rollOption: 'awakening',
    };

    const reader = { key: 'FlatModifier', selector: 'ac', value: 1, predicate: ['awakening:blasting-beams:agile'] };

    const others = {
      key: 'FlatModifier',
      selector: 'ac',
      value: 1,
      predicate: ['awakening:foo', 'awakening:a:b:c', 'other:a:b'],
    };

    const { rules, untranslated } = translated([choice, reader, others], [power, { ...power, rules: [choice] }]);

    expect(untranslated).toEqual([]);
    expect(rules[0]).toMatchObject({
      rollOption: 'awakening',
      choices: [
        {
          value: 'blasting-beams-agile',
          label: 'Agile',
          predicate: ['feature:dragon-deviant', { not: 'awakening:blasting-beams-agile' }, 'feat:blasting-beams'],
        },
      ],
    });

    expect(rules[1]).toMatchObject({ predicate: ['awakening:blasting-beams-agile'] });
    // A roll option that is not a pick of the namespace (one part, three parts, another namespace) stays as it is.
    expect(rules[2]).toMatchObject({ predicate: ['awakening:foo', 'awakening:a:b:c', 'other:a:b'] });
  });

  test('items that disagree on an option, or an item of a kind that sets no roll option, leave the ChoiceSet in the backlog', () => {
    const odd: PoolSource = {
      ...AIR_GATE,
      slug: 'class-feature:air-odd',
      rules: [adds(ELEMENTS, { label: 'PF2E.Earth', value: 'air' })],
    };

    const action: PoolSource = { ...AIR_GATE, kind: ContentKind.Action, slug: 'action:air-strike' };

    for (const disputed of [
      [AIR_GATE, odd],
      [AIR_GATE, action],
    ]) {
      const { rules, untranslated, dropped } = translated(
        [GATE_CHOICE, ...AIR_GATE.rules],
        [...disputed, KINETIC_GATE],
      );

      expect(rules).toEqual([]);
      expect(untranslated).toHaveLength(2);
      expect(dropped).toEqual([]);
    }
  });

  test('a ChoiceSet that does not translate stays in the backlog as Foundry wrote it', () => {
    const many = Array.from({ length: 65 }, (_unused, index) => ({
      ...AIR_GATE,
      slug: `class-feature:gate-${index}`,
      rules: [adds(ELEMENTS, { label: 'PF2E.Air', value: `gate-${index}` })],
    }));

    const { rules, untranslated } = translated([GATE_CHOICE], [...many, KINETIC_GATE]);

    expect(rules).toEqual([]);
    expect(untranslated).toEqual([{ entry: ENTRY, key: RuleElementKey.ChoiceSet, raw: GATE_CHOICE }]);
  });

  test('a flag nothing fills is left as it is', () => {
    const { rules, untranslated } = translated([GATE_CHOICE], []);

    expect(rules).toEqual([]);
    expect(untranslated).toHaveLength(1);
  });
});
