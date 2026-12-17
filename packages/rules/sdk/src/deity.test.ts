import { describe, expect, test } from 'bun:test';

import { DeityData } from './deity';

const DEITY = {
  category: 'deity',
  domains: { primary: [], alternate: [] },
  font: [],
  attributes: [],
  skills: [],
  weapons: [],
  spells: [],
};

describe('DeityData anathema', () => {
  test('is empty for a deity that names none', () => {
    expect(DeityData.parse(DEITY).anathema).toStrictEqual([]);
  });

  test('reads the tags a deity names', () => {
    expect(DeityData.parse({ ...DEITY, anathema: ['lie', 'create-undead'] }).anathema).toStrictEqual([
      'lie',
      'create-undead',
    ]);
  });

  test.each([
    { why: 'an unknown tag', anathema: ['kill'] },
    { why: 'a repeated tag', anathema: ['lie', 'lie'] },
  ])('rejects $why', ({ anathema }) => {
    expect(DeityData.safeParse({ ...DEITY, anathema }).success).toBe(false);
  });
});
