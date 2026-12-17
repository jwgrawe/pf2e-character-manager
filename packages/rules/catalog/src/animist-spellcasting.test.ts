import { describe, expect, test } from 'bun:test';

import { spellcastingInPlay } from '@pioneer/rules/engine';
import type { RankSlots, SpellcastingInPlay } from '@pioneer/rules/engine';
import { inPlay } from '@pioneer/rules/engine/testing';
import { PredicateFacts } from '@pioneer/rules/predicate';
import { ContentEntryFile } from '@pioneer/rules/rule-elements';
import { encodedRule } from '@pioneer/rules/rule-elements/testing';
import { ContentKind, RollOption } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';
import type { RuleJson } from '@pioneer/rules/sdk/testing';

const SPELLCASTING_RULE_KEYS = new Set(['SpellcastingEntry', 'SpellSlots', 'RepertoireCount']);

/** The spellcasting rules of Animist & Apparition Spellcasting, read from the war-of-immortals pack. */
async function spellcastingRules(): Promise<ReadonlyArray<RuleJson>> {
  const file = await import('@pioneer/content/packs/war-of-immortals/class-feature.json');

  const feature = ContentEntryFile.parse(file.default).find(
    (entry) =>
      entry.kind === ContentKind.ClassFeature && entry.slug === 'class-feature:animist-apparition-spellcasting',
  );

  if (feature?.kind !== ContentKind.ClassFeature) {
    throw new Error('Animist & Apparition Spellcasting is not in the war-of-immortals pack');
  }

  return feature.rules.filter((rule) => SPELLCASTING_RULE_KEYS.has(rule.key)).map((rule) => encodedRule(rule));
}

/**
 * Animist Spells per Day (https://2e.aonprd.com/Classes.aspx?ID=64), 1st to 9th rank: [level, cantrips, ranks]. Each
 * cell is prepared+apparition slots; Supreme Incarnation's 10th-rank slot is not here.
 */
const TABLE: ReadonlyArray<readonly [number, string, string]> = [
  [1, '2+2', '1+1'],
  [2, '2+2', '2+1'],
  [3, '2+2', '2+1 1+1'],
  [4, '2+2', '2+1 2+1'],
  [5, '2+2', '2+1 2+1 1+1'],
  [6, '2+2', '2+1 2+1 2+1'],
  [7, '2+3', '2+1 2+1 2+1 1+1'],
  [8, '2+3', '2+1 2+1 2+1 2+1'],
  [9, '2+3', '2+1 2+1 2+1 2+1 1+1'],
  [10, '2+3', '2+2 2+2 2+2 2+1 2+1'],
  [11, '2+3', '2+2 2+2 2+2 2+2 2+1 1+1'],
  [12, '2+3', '2+2 2+2 2+2 2+2 2+1 2+1'],
  [13, '2+3', '2+2 2+2 2+2 2+2 2+2 2+1 1+1'],
  [14, '2+3', '2+2 2+2 2+2 2+2 2+2 2+1 2+1'],
  [15, '2+4', '2+2 2+2 2+2 2+2 2+2 2+2 2+1 1+1'],
  [16, '2+4', '2+2 2+2 2+2 2+2 2+2 2+2 2+1 2+1'],
  [17, '2+4', '2+2 2+2 2+2 2+2 2+2 2+2 2+2 2+1 1+1'],
  [18, '2+4', '2+2 2+2 2+2 2+2 2+2 2+2 2+2 2+1 2+1'],
  [19, '2+4', '2+2 2+2 2+2 2+2 2+2 2+2 2+2 2+2 2+1'],
  [20, '2+4', '2+2 2+2 2+2 2+2 2+2 2+2 2+2 2+2 2+1'],
];

/** Apparitions attuned at a level: two, a third from 7th level and a fourth from 15th. */
const ATTUNED: ReadonlyArray<readonly [number, number]> = [
  [1, 2],
  [6, 2],
  [7, 3],
  [14, 3],
  [15, 4],
  [20, 4],
];

const countsOf = (cells: ReadonlyArray<string>, side: 0 | 1): Array<number> =>
  cells.map((cell) => Number(cell.split('+')[side]));

async function entriesAt(level: number): Promise<ReadonlyMap<string, SpellcastingInPlay>> {
  const elements = await spellcastingRules();
  const rules = elements.map((element, rule) => inPlay(element, 'animist-apparition-spellcasting', { rule }));

  const facts = new PredicateFacts([RollOption.parse(`self:level:${level}`)], CORE_NAMESPACES);

  return new Map(spellcastingInPlay({ rules, facts }).map((entry) => [String(entry.slug), entry]));
}

const ranksOf = (ranks: ReadonlyArray<RankSlots>): Array<number> => ranks.map(({ count }) => count);

describe('Animist & Apparition Spellcasting', () => {
  test.each(TABLE)('level %i slots match the book', async (level, cantrips, ranks) => {
    const entries = await entriesAt(level);
    const cells = ranks.split(' ');
    const cantripCells = cantrips.split('+');

    const animist = entries.get('animist');
    const apparition = entries.get('animist-apparition');

    expect([animist === undefined, apparition === undefined]).toStrictEqual([false, false]);

    expect<number | undefined>(animist?.slots.cantrips).toBe(Number(cantripCells[0]));
    expect(ranksOf(animist?.slots.ranks ?? [])).toStrictEqual(countsOf(cells, 0));

    const apparitionRanks = ranksOf(apparition?.slots.ranks ?? []);

    expect<number | undefined>(apparition?.slots.cantrips).toBe(Number(cantripCells[1]));
    expect(apparitionRanks).toStrictEqual(countsOf(cells, 1));
  });

  test.each(ATTUNED)(
    'level %i repertoire holds one spell per attuned apparition at each rank',
    async (level, attuned) => {
      const entries = await entriesAt(level);
      const apparition = entries.get('animist-apparition');
      const counts = new Map((apparition?.repertoireCounts ?? []).map(({ rank, count }) => [rank, count]));

      const sizes = (apparition?.slots.ranks ?? []).map(({ rank, count }) => count + (counts.get(rank) ?? 0));

      expect(sizes).toStrictEqual(sizes.map(() => attuned));
      expect(sizes.length).toBeGreaterThan(0);
    },
  );
});
