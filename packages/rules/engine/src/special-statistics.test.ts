import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { MagicTradition, RollOption, Slug } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';
import type { RuleJson } from '@pioneer/rules/sdk/testing';

import { itemCasting, specialStatistics } from './special-statistics';
import { inPlay } from './testing';

const facts = new PredicateFacts([RollOption.parse('self:effect:rage')], CORE_NAMESPACES);

function given(placed: ReadonlyArray<RuleJson>): ReadonlyArray<string> {
  const rules = placed.map((element, rule) => inPlay(element, 'impulses', { rule }));

  return specialStatistics({ rules, facts }).map(({ selector }) => selector);
}

const SCROLL_CASTING = {
  key: 'SpecialStatistic',
  slug: 'scroll-thaumaturgy',
  extends: 'class-dc',
  itemCasting: { predicate: { nodes: ['item:category:scroll'], roots: [0] } },
};

const TRADITIONAL = { ...SCROLL_CASTING, slug: 'facility', itemCasting: { tradition: 'occult' } };

const ARCANE_SPELL = { traditions: [MagicTradition.Arcane] };
const OCCULT_SPELL = { traditions: [MagicTradition.Occult] };

function castThrough(
  element: RuleJson,
  cast: { traditions: Array<MagicTradition>; item: Array<string> },
): string | undefined {
  const rules = [inPlay(element, 'casting')];

  return itemCasting({ rules, facts }, { ...cast, spell: ['trait:air'] })?.check;
}

const ARCANE = Slug.parse('arcane');
const INNATE = Slug.parse('innate');

const SECOND = { ...SCROLL_CASTING, itemCasting: { predicate: { nodes: ['item:category:wand'], roots: [0] } } };
const LATER = { ...SCROLL_CASTING, slug: 'later' };

describe('specialStatistics', () => {
  test('a slug counts once, as its first element, and of two statistics that take a spell the later one casts it', () => {
    const rules = [inPlay(SCROLL_CASTING, 'one', { rule: 0 }), inPlay(SECOND, 'two', { rule: 1 })];

    expect(itemCasting({ rules, facts }, { traditions: [], item: ['category:wand'], spell: [] })).toBeUndefined();

    const both = [...rules, inPlay(LATER, 'three', { rule: 2 })];

    expect(
      String(itemCasting({ rules: both, facts }, { traditions: [], item: ['category:scroll'], spell: [] })?.check),
    ).toBe('later-attack-roll');
  });

  test('an element whose own predicate fails casts nothing', () => {
    const failing = { ...SCROLL_CASTING, predicate: { nodes: ['self:effect:calm'], roots: [0] } };

    expect(
      itemCasting({ rules: [inPlay(failing, 'one')], facts }, { traditions: [], item: ['category:scroll'], spell: [] }),
    ).toBeUndefined();
  });

  test.each([
    {
      name: 'a scroll through a statistic that takes scrolls',
      element: SCROLL_CASTING,
      spell: ARCANE_SPELL,
      item: 'category:scroll',
      expected: 'scroll-thaumaturgy-attack-roll',
    },
    {
      name: 'a wand through a statistic that takes scrolls',
      element: SCROLL_CASTING,
      spell: ARCANE_SPELL,
      item: 'category:wand',
      expected: undefined,
    },
    {
      name: 'an occult spell through an occult statistic',
      element: TRADITIONAL,
      spell: OCCULT_SPELL,
      item: 'category:wand',
      expected: 'facility-attack-roll',
    },
    {
      name: 'an arcane spell through an occult statistic',
      element: TRADITIONAL,
      spell: ARCANE_SPELL,
      item: 'category:wand',
      expected: undefined,
    },
  ])('$name', ({ element, spell, item, expected }) => {
    expect(castThrough(element, { ...spell, item: [item] })).toBe(expected);
  });

  test('class-spell is the best of the spellcasting entries, and gives nothing without one', () => {
    const rules = [
      inPlay({ key: 'SpecialStatistic', slug: 'deviant', type: 'attack-roll', extends: 'class-spell' }, 'deviants'),
    ];

    const [check, dc] = specialStatistics({ rules, facts }, [ARCANE, INNATE]);

    expect(check).toMatchObject({
      selector: 'deviant-attack-roll',
      base: 'max(@stat.spell-attack.arcane, @stat.spell-attack.innate)',
    });
    expect(dc).toMatchObject({ selector: 'deviant-dc', base: 'max(@stat.spell-dc.arcane, @stat.spell-dc.innate)' });
    expect(specialStatistics({ rules, facts }, [])).toEqual([]);
  });

  test('an attack roll is the class DC less 10, and its DC is the class DC', () => {
    const [check, dc] = specialStatistics({
      rules: [
        inPlay({ key: 'SpecialStatistic', slug: 'impulse', type: 'attack-roll', extends: 'class-dc' }, 'impulses'),
      ],
      facts,
    });

    expect(check).toMatchObject({ selector: 'impulse-attack-roll', base: '@stat.class-dc - 10', kind: 'check' });
    expect(check?.domains.map(String)).toEqual(['check', 'attack-roll']);
    expect(dc).toMatchObject({ selector: 'impulse-dc', base: '@stat.class-dc', kind: 'dc' });
  });

  test('a check is rolled as `<slug>-check`, named by its label', () => {
    const [check, dc] = specialStatistics({
      rules: [
        inPlay(
          { key: 'SpecialStatistic', slug: 'grip', type: 'check', extends: 'class-dc', display: { label: 'Grip' } },
          'grip',
        ),
      ],
      facts,
    });

    expect(check).toMatchObject({ selector: 'grip-check', name: 'Grip', domains: ['check'] });
    expect(String(dc?.name)).toBe('Grip DC');
  });

  test('an element whose predicate fails gives nothing, and a slug is given once', () => {
    const element = { key: 'SpecialStatistic', slug: 'impulse', extends: 'class-dc' };

    expect(given([{ ...element, predicate: { nodes: ['self:effect:calm'], roots: [0] } }])).toEqual([]);
    expect(given([element, element])).toEqual(['impulse-attack-roll', 'impulse-dc']);
  });
});
