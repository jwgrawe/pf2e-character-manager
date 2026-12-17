import { Truth } from '@pioneer/rules/predicate';
import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { CriticalDuration } from '@pioneer/rules/rule-elements';
import type { Feet, Origin } from '@pioneer/rules/sdk';

import type { ModifierInputs } from './rule-in-play';
import { truthOf } from './rule-value';

/** The master counts a companion as flanking from its own space or an empty one within `feet`, chosen per attack. */
export interface FlankingOverride {
  readonly feet: Feet;
  readonly origin: Origin;
}

/** Creatures the companion threatens can't react to the master's actions, unless `unlessLevelHigher` and they outlevel it. */
export interface ReactionBlock {
  readonly unlessLevelHigher: boolean;
  readonly origin: Origin;
}

/** The companion can latch onto a creature the master damaged; a smaller one has its Speeds cut by `speedPenalty` and can't Fly. */
export interface Latch {
  readonly speedPenalty: Feet;
  readonly duration: CriticalDuration;
  readonly origin: Origin;
}

/** What the rules in play change about position and reactions, and the rule each comes from. */
export interface PositioningInPlay {
  readonly flanking: ReadonlyArray<FlankingOverride>;
  readonly reactionBlocks: ReadonlyArray<ReactionBlock>;
  readonly latches: ReadonlyArray<Latch>;
}

/**
 * The `FlankingOverride`, `ReactionBlock` and `Latch` elements whose predicate holds, in the order found. Like
 * `HitEffect`, they are only read: the engine applies nothing to a creature. One whose predicate fails or depends on
 * the situation is left out.
 */
export function positioningInPlay({ rules, facts }: ModifierInputs): PositioningInPlay {
  const flanking: Array<FlankingOverride> = [];
  const reactionBlocks: Array<ReactionBlock> = [];
  const latches: Array<Latch> = [];

  for (const { element, origin } of rules.filter(
    ({ element: each }) => truthOf(each.predicate, facts) === Truth.True,
  )) {
    if (element.key === RuleElementKey.FlankingOverride) {
      flanking.push({ feet: element.feet, origin });
    } else if (element.key === RuleElementKey.ReactionBlock) {
      reactionBlocks.push({ unlessLevelHigher: element.unlessLevelHigher, origin });
    } else if (element.key === RuleElementKey.Latch) {
      latches.push({ speedPenalty: element.speedPenalty, duration: element.duration, origin });
    }
  }

  return { flanking, reactionBlocks, latches };
}
