import { describe, expect, test } from 'bun:test';

import { Proficiency } from '@pioneer/rules/sdk';

import { CORE_CRAFTING_RANKS, rankForLevel, rankMeetsLevel } from './crafting-rank';
import { TaskLevel } from './earn-income-fields';

describe('the rank in Crafting an item level needs', () => {
  test.each([
    [0, Proficiency.Trained],
    [8, Proficiency.Trained],
    [9, Proficiency.Master],
    [16, Proficiency.Master],
    [17, Proficiency.Legendary],
    [20, Proficiency.Legendary],
  ])('level %i needs %s', (level, rank) => {
    expect(rankForLevel(CORE_CRAFTING_RANKS, TaskLevel.parse(level))).toBe(rank);
  });

  test('an expert is short of a level 9 item, a master is not', () => {
    expect(rankMeetsLevel(CORE_CRAFTING_RANKS, Proficiency.Expert, TaskLevel.parse(9))).toBe(false);
    expect(rankMeetsLevel(CORE_CRAFTING_RANKS, Proficiency.Master, TaskLevel.parse(9))).toBe(true);
  });

  test('a master is short of a level 17 item, a legend is not', () => {
    expect(rankMeetsLevel(CORE_CRAFTING_RANKS, Proficiency.Master, TaskLevel.parse(17))).toBe(false);
    expect(rankMeetsLevel(CORE_CRAFTING_RANKS, Proficiency.Legendary, TaskLevel.parse(17))).toBe(true);
  });

  test('a trained character can craft an item of level 0', () => {
    expect(rankMeetsLevel(CORE_CRAFTING_RANKS, Proficiency.Trained, TaskLevel.parse(0))).toBe(true);
  });
});
