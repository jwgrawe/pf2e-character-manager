import type { CriticalDuration } from '@pioneer/rules/rule-elements';
import { Feet } from '@pioneer/rules/sdk';
import type { Level, Origin, Size } from '@pioneer/rules/sdk';
import { message } from '@pioneer/shared/kernel';
import type { MessageDescriptor, ValueOf } from '@pioneer/shared/kernel';

import { SIZE_ORDER } from './companion-tiers';
import { EngineMessage } from './messages';
import type { PositioningInPlay } from './positioning-in-play';

const NONE = Feet.parse(0);

/** Whether the master counts the companion as flanking from where the player chose to place it. */
export interface FlankingCheck {
  readonly counts: boolean;
  /** The furthest the override reaches; undefined when no override is in play. */
  readonly reach: Feet | undefined;
  /** The override that gave it. */
  readonly origin: Origin | undefined;
}

/**
 * Whether the companion counts as in its own space or an empty space within the furthest override's reach, when flanking
 * is determined. `distance` is how far the chosen space is from the companion's own (0 for its own space). The player
 * chooses the space for each attack, so nothing is remembered between checks.
 */
export function flankingCheck(positioning: PositioningInPlay, distance: Feet): FlankingCheck {
  const [best] = positioning.flanking.toSorted((left, right) => right.feet - left.feet);

  return best === undefined
    ? { counts: false, reach: undefined, origin: undefined }
    : { counts: distance <= best.feet, reach: best.feet, origin: best.origin };
}

/** What a creature the companion threatens may do about the master's actions. */
export interface ReactionCheck {
  readonly blocked: boolean;
  /** Why it cannot react, for the creature's controller; absent when it can. */
  readonly reason: MessageDescriptor | undefined;
  readonly origin: Origin | undefined;
}

/** The creature reacting, as far as a reaction block reads it. */
export interface Reactor {
  /** Whether the companion threatens it. */
  readonly threatenedByCompanion: boolean;
  readonly level: Level;
  /** The level of the master, whose actions trigger the reaction. */
  readonly masterLevel: Level;
}

/**
 * Whether `reactor` cannot use reactions triggered by the master's actions: a block holds for a creature the companion
 * threatens, unless the block says a higher-level creature is free of it and the reactor outlevels the master.
 */
export function reactionCheck(positioning: PositioningInPlay, reactor: Reactor): ReactionCheck {
  const holding = positioning.reactionBlocks.find(
    (block) => reactor.threatenedByCompanion && !(block.unlessLevelHigher && reactor.level > reactor.masterLevel),
  );

  return holding === undefined
    ? { blocked: false, reason: undefined, origin: undefined }
    : { blocked: true, reason: message(EngineMessage.PositioningReactionBlocked), origin: holding.origin };
}

/** What a creature latched onto suffers, and for how long. */
export interface LatchOutcome {
  /** The Speed penalty on every Speed of the latched creature; none when it is not smaller than the latcher. */
  readonly speedPenalty: Feet;
  /** Whether it cannot Fly while latched. */
  readonly losesFly: boolean;
  readonly duration: CriticalDuration;
  readonly origin: Origin;
}

/**
 * What latching onto a creature of size `target` does, for a latcher of size `latcher`: a smaller target takes the
 * latch's Speed penalty and cannot Fly; a creature as large or larger is held but loses nothing. With several latches
 * the heaviest penalty counts. Undefined when nothing in play lets the companion latch.
 */
export function latchOutcome(
  positioning: PositioningInPlay,
  { latcher, target }: { readonly latcher: Size; readonly target: Size },
): LatchOutcome | undefined {
  const smaller = SIZE_ORDER.indexOf(target) < SIZE_ORDER.indexOf(latcher);

  const [heaviest] = positioning.latches.toSorted((left, right) => right.speedPenalty - left.speedPenalty);

  return heaviest === undefined
    ? undefined
    : {
        speedPenalty: smaller ? heaviest.speedPenalty : NONE,
        losesFly: smaller,
        duration: heaviest.duration,
        origin: heaviest.origin,
      };
}

/** Which positioning effect a line states. */
export const PositioningEffect = { Flanking: 'flanking', ReactionBlock: 'reaction-block', Latch: 'latch' } as const;

export type PositioningEffect = ValueOf<typeof PositioningEffect>;

/** One positioning effect in play, as words for the sheet, and the rule it comes from. */
export interface PositioningLine {
  readonly effect: PositioningEffect;
  readonly text: MessageDescriptor;
  readonly origin: Origin;
}

/** Every positioning effect in play as a line, in the order flanking, reaction blocks, latches. */
export function positioningLines(positioning: PositioningInPlay): ReadonlyArray<PositioningLine> {
  return [
    ...positioning.flanking.map(({ feet, origin }): PositioningLine => ({
      effect: PositioningEffect.Flanking,
      text: message(EngineMessage.PositioningFlanking, { feet }),
      origin,
    })),
    ...positioning.reactionBlocks.map(({ unlessLevelHigher, origin }): PositioningLine => ({
      effect: PositioningEffect.ReactionBlock,
      text: message(
        unlessLevelHigher ? EngineMessage.PositioningReactionBlockUnlessHigher : EngineMessage.PositioningReactionBlock,
      ),
      origin,
    })),
    ...positioning.latches.map(({ speedPenalty, origin }): PositioningLine => ({
      effect: PositioningEffect.Latch,
      text: message(EngineMessage.PositioningLatch, { feet: speedPenalty }),
      origin,
    })),
  ];
}
