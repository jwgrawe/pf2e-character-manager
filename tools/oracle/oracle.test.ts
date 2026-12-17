import { describe, expect, test } from 'bun:test';

import { officialRegistry } from '@pioneer/character/domain/testing';

import { characterFiles, compareCharacter } from './oracle';
import type { CharacterComparison } from './oracle';
import { TRIAGE } from './triage';
import { translate } from './translate';

const registry = await officialRegistry();

describe('the OCF oracle', () => {
  const names = characterFiles();
  let comparisons: ReadonlyArray<CharacterComparison> = [];

  test('runs OCF’s seventeen orc-2e examples and the six golden characters', () => {
    expect(names.filter((name) => name.startsWith('ocf-examples/'))).toHaveLength(17);
    expect(names.filter((name) => name.startsWith('golden/'))).toHaveLength(6);

    comparisons = names.map((name) => compareCharacter(registry, name));

    expect(comparisons.every((comparison) => comparison.compared >= 25)).toBe(true);
  }, 180_000);

  test('every difference between the engines is triaged', () => {
    const untriaged = comparisons.flatMap(({ character, differences }) =>
      differences
        .filter((difference) => difference.triage === undefined)
        .map(({ key, ocf, pioneer }) => `${character}/${key}: OCF ${String(ocf)}, ours ${String(pioneer)}`),
    );

    expect(untriaged).toEqual([]);
  });

  test('every triaged difference still differs, so a fix takes its entry out', () => {
    const differing = new Set(
      comparisons.flatMap(({ character, differences }) => differences.map(({ key }) => `${character}/${key}`)),
    );

    expect(Object.keys(TRIAGE).filter((key) => !differing.has(key))).toEqual([]);
  });

  test('the golden characters agree with OCF but for what is triaged as OCF’s', () => {
    const golden = comparisons.filter(({ character }) => character.startsWith('golden/'));

    expect(golden.flatMap(({ differences }) => differences.filter(({ triage }) => triage?.verdict !== 'ocf'))).toEqual(
      [],
    );
  });
});

describe('translating an OCF character', () => {
  test('maps ids by their last segment, boosts to their slots and runes to grades', () => {
    const { spec, untranslated } = translate(registry, {
      id: 'example',
      values: { 'orc-2e:level': 3, 'orc-2e:skills.athletics.increases': 1 },
      features: [
        {
          id: 'ancestry',
          item: 'orc-2e:ancestries.dwarf',
          choices: {
            heritage: [{ option: 'orc-2e:heritages.rock-dwarf' }],
            boosts: [{ option: 'standard', choices: { free: [{ option: 'orc-2e:boosts.str' }] } }],
          },
        },
        { id: 'class', item: 'orc-2e:classes.fighter', choices: { 'class-skill': [{ option: 'skill.athletics' }] } },
      ],
      inventory: [
        {
          id: 'axe',
          item: 'orc-2e:weapons.dwarven-waraxe',
          equipped: true,
          templates: ['orc-2e:runes.weapon-potency-1', 'orc-2e:runes.striking'],
        },
      ],
      choices: { 'general-feat-3': [{ option: 'orc-2e:feats.general.toughness' }] },
    });

    expect(untranslated).toEqual([]);
    expect(spec).toEqual({
      name: 'example',
      level: 3,
      ancestry: 'ancestry:dwarf',
      picks: [
        { slot: /^boost:1:ancestry/u, value: 'str' },
        { slot: 'heritage', value: 'heritage:rock-dwarf' },
        { slot: 'class', value: 'class:fighter' },
        { slot: /fighter/iu, value: 'skill:athletics' },
        { slot: /^skill-increase/u, value: 'skill:athletics' },
        { value: 'toughness' },
      ],
      items: [{ slug: 'player-core/weapon:dwarven-war-axe', carry: 'held1', runes: { potency: 1, striking: 1 } }],
    });
  });

  test('reports what it cannot carry over', () => {
    const { untranslated } = translate(registry, {
      id: 'example',
      inventory: [{ id: 'thing', item: 'orc-2e:weapons.no-such-weapon', templates: ['orc-2e:runes.no-such-rune'] }],
      choices: { 'mystery-choice': [{ option: 'orc-2e:consumables.elixir-of-life-minor' }] },
    });

    expect(untranslated).toEqual([
      'mystery-choice: orc-2e:consumables.elixir-of-life-minor',
      'item: orc-2e:weapons.no-such-weapon',
    ]);
  });
});
