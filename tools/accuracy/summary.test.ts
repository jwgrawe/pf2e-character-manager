import { describe, expect, test } from 'bun:test';

import { family, renderSummary, summarize } from './summary';
import type { ImportedRow, ShardResult } from './summary';

function row(file: string, overrides: Partial<ImportedRow> = {}): ImportedRow {
  return {
    file,
    class: 'Fighter',
    level: 5,
    compared: 50,
    differences: [],
    unmatched: [],
    skillGaps: 0,
    spellGaps: 0,
    unplacedBoosts: 0,
    modifierDifferences: 0,
    failedStatistics: [],
    strikes: [],
    ...overrides,
  };
}

const ROWS: ReadonlyArray<ShardResult> = [
  row('a.json'),
  row('b.json', {
    differences: [
      { selector: 'ac', kind: 'total', pathbuilder: '22', pioneer: '21' },
      { selector: 'skill:athletics', kind: 'rank', pathbuilder: 'expert', pioneer: 'trained' },
      { selector: 'skill:stealth', kind: 'total', pathbuilder: '9', pioneer: '7' },
    ],
    failedStatistics: ['class-dc'],
    strikes: [
      { weapon: 'Longsword', pathbuilder: { attack: 9, damage: '1d8+4' }, pioneer: { attack: 9, damage: '1d8+2' } },
      { weapon: 'Bow', pathbuilder: { attack: 7, damage: '1d6' }, pioneer: undefined },
    ],
  }),
  { file: 'broken.json', error: 'feats: expected an array' },
];

describe('family', () => {
  test('groups skills, saves, spell slots and spell DCs, and any other selector by its first part', () => {
    expect(family('skill:lore:warfare', 'total')).toBe('skill total');
    expect(family('save:will', 'rank')).toBe('save rank');
    expect(family('spell-slots:wizard:3', 'total')).toBe('spell-slots total');
    expect(family('spell-dc:wizard', 'total')).toBe('spell-dc total');
    expect(family('attack:martial', 'rank')).toBe('attack rank');
    expect(family('ac', 'total')).toBe('ac total');
  });
});

describe('summarize', () => {
  const summary = summarize(ROWS);

  test('counts characters, values compared and differing, and the exact ones', () => {
    expect(summary).toMatchObject({ characters: 3, imported: 2, compared: 100, differing: 3, exact: 1 });
    expect(summary.errors.map(({ file }) => file)).toEqual(['broken.json']);
    expect(summary.failedStatistics).toBe(1);
  });

  test('sorts differences by family, most first, and counts the characters a headline statistic is off for', () => {
    expect(summary.byFamily).toEqual([
      ['ac total', 1],
      ['skill rank', 1],
      ['skill total', 1],
    ]);
    expect(summary.charactersMismatched).toContainEqual(['ac', 1]);
    expect(summary.charactersMismatched).toContainEqual(['hp:max', 0]);
  });

  test('compares Strikes matched by name only', () => {
    expect(summary.strikes).toEqual({ weapons: 2, matched: 1, attackAgree: 1, damageAgree: 0 });
  });
});

describe('renderSummary', () => {
  test('gives the agreement as a percentage and lists import errors', () => {
    const text = renderSummary(summarize(ROWS));

    expect(text).toContain('Values compared: 100, differing 3, agreement 97.0%');
    expect(text).toContain('| ac | 1 |');
    expect(text).toContain('attack agrees 1/1 (100.0%), damage agrees 0/1 (0.0%)');
    expect(text).toContain('- import error: broken.json: feats: expected an array');
  });
});
