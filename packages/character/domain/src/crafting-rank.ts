import { Proficiency } from '@pioneer/rules/sdk';
import * as z from 'zod';

import data from './crafting-rank.json';
import { EarnRank, TaskLevel } from './earn-income-fields';
import { RANKS } from './skill-raises';

/** One step of the table: from this item level up, the rank in Crafting an item needs. */
const CraftingRankStepSchema = z.strictObject({ fromLevel: TaskLevel, rank: EarnRank });

/**
 * The rank in Crafting an item's level needs, as data like the Earn Income table (ADR-0064). The steps run by level,
 * the first from level 0, and each asks for a higher rank than the one before.
 */
const CraftingRankTableSchema = z
  .strictObject({ steps: z.array(CraftingRankStepSchema).min(1).readonly() })
  .check((context) => {
    const { steps } = context.value;

    if (steps[0]?.fromLevel !== 0) {
      context.issues.push({ code: 'custom', message: 'The first step starts at level 0', input: steps });
    }

    for (const [index, step] of steps.entries()) {
      const before = steps[index - 1];

      if (
        before !== undefined &&
        (step.fromLevel <= before.fromLevel || RANKS.indexOf(step.rank) <= RANKS.indexOf(before.rank))
      ) {
        context.issues.push({ code: 'custom', message: 'Steps rise in level and in rank', input: steps });
      }
    }
  });

export type CraftingRankTable = z.infer<typeof CraftingRankTableSchema>;

/** Player Core's Craft rules: master for an item of level 9 or higher, legendary for level 17 or higher. */
export const CORE_CRAFTING_RANKS: CraftingRankTable = CraftingRankTableSchema.parse(data);

/** The lowest rank in Crafting that can craft an item of `level`. */
export function rankForLevel(table: CraftingRankTable, level: TaskLevel): EarnRank {
  const step = table.steps.findLast(({ fromLevel }) => fromLevel <= level);

  return step?.rank ?? Proficiency.Trained;
}

/** Whether `rank` is high enough to craft an item of `level`. */
export function rankMeetsLevel(table: CraftingRankTable, rank: EarnRank, level: TaskLevel): boolean {
  return RANKS.indexOf(rank) >= RANKS.indexOf(rankForLevel(table, level));
}
