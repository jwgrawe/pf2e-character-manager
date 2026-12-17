import type { RandomSource } from '@pioneer/rules/dice';
import type { RecoveryInPlay } from '@pioneer/rules/engine';
import { BadgeReevaluation, EffectBadgeType, EffectExpiry, HitPoints } from '@pioneer/rules/sdk';
import { message } from '@pioneer/shared/kernel';

import { spellsCountedDown } from './active-spells';
import { ConditionDurationKind } from './conditions';
import type { ActiveCondition } from './conditions';
import { rollBadge } from './effect-badges';
import { endEffects } from './effect-ending';
import { EffectRounds } from './effects';
import type { ActiveEffect, EffectContent } from './effects';
import { applyPlayCommand, currentHitPoints, PlayCommandField } from './play-state';
import type { PlayLimits, PlayState } from './play-state';
import {
  conditionEnded,
  effectExpired,
  healedEvent,
  spellEnded,
  TurnEventKind,
  TurnMessage,
  turnStarted,
} from './turn-events';
import type { TurnEvent } from './turn-events';
import { usesAtTurnStart } from './use-countdowns';

const ONE_ROUND = EffectRounds.parse(1);

/** What a turn boundary reads besides the play state: the limits and effect content, and the recovery the effective set gives. */
export interface TurnInputs {
  readonly limits: PlayLimits;
  /** The character's fast healing and regeneration (`vitalsInPlay`); empty when it has none. */
  readonly recovery: ReadonlyArray<RecoveryInPlay>;
  /** The temporary Hit Points the character's effects give again at each turn start (`vitalsInPlay`); none when absent. */
  readonly renewedTempHp?: HitPoints | undefined;
}

/** The play state a turn boundary leaves, and what happened, in order. */
export interface TurnOutcome {
  readonly play: PlayState;
  readonly events: ReadonlyArray<TurnEvent>;
}

/** `outcome` moved on to `play`, with the `events` that led there. */
function then({ events }: TurnOutcome, play: PlayState, more: ReadonlyArray<TurnEvent>): TurnOutcome {
  return { play, events: [...events, ...more] };
}

/**
 * Each recovery heals its amount, as any healing does: Hit Points back above 0 end dying. A dead character is not
 * healed.
 */
function healing(outcome: TurnOutcome, { recovery, limits }: TurnInputs): TurnOutcome {
  let current = outcome;

  for (const { type, amount } of current.play.dead ? [] : recovery) {
    const { play } = current;
    const before = currentHitPoints(play.hp, limits.hitPoints);
    const healed = applyPlayCommand(play, { field: PlayCommandField.Heal, amount }, limits);
    const gained = HitPoints.parse(currentHitPoints(healed.hp, limits.hitPoints) - before);
    current = then(current, healed, gained > 0 ? [healedEvent(type, gained)] : []);
  }

  return current;
}

/** The temporary Hit Points the character has, raised at a turn start to `amount`. */
function tempHitPointsEvent(amount: HitPoints): TurnEvent {
  return { kind: TurnEventKind.TempHitPoints, amount, message: message(TurnMessage.TempHitPoints, { amount }) };
}

/** Temporary Hit Points do not stack: a turn start raises them to what the effects give, and never lowers them. */
function tempHitPointsRenewed(outcome: TurnOutcome, { renewedTempHp }: TurnInputs): TurnOutcome {
  const { play } = outcome;

  if (play.dead || renewedTempHp === undefined || renewedTempHp <= play.hp.temp) {
    return outcome;
  }

  return then(outcome, { ...play, hp: { ...play.hp, temp: renewedTempHp } }, [tempHitPointsEvent(renewedTempHp)]);
}

/**
 * `effect` one round on, or nothing when it ends here. A timed effect ends when its rounds run out at a turn start,
 * which is how it ends unless its content says otherwise; one with no clock ends at a turn start only if its expiry
 * says so (a turn effect), and an encounter or unlimited effect never does.
 */
function countedDown(effect: ActiveEffect): ActiveEffect | undefined {
  const { remaining, expiry } = effect;

  if (remaining === undefined) {
    return expiry === EffectExpiry.TurnStart ? undefined : effect;
  }

  if (remaining > ONE_ROUND) {
    return { ...effect, remaining: EffectRounds.parse(remaining - ONE_ROUND) };
  }

  // Last round: a turn-start effect is over; a turn-end effect runs to the end of this turn, so it stays for End turn.
  return (effect.expiry ?? EffectExpiry.TurnStart) === EffectExpiry.TurnStart ? undefined : effect;
}

/** Every timed effect counts down a round, including those from other creatures; those whose rounds ran out at a turn start are removed. */
function countdown(outcome: TurnOutcome): TurnOutcome {
  const { play } = outcome;

  const kept = play.effects.flatMap((effect) => {
    const next = countedDown(effect);

    return next === undefined ? [] : [next];
  });

  const gone = play.effects.filter(({ id }) => !kept.some((each) => each.id === id));

  return then(
    outcome,
    {
      ...endEffects(
        play,
        gone.map(({ id }) => id),
      ),
      effects: kept,
    },
    gone.map(({ effect, id }) => effectExpired(effect, id)),
  );
}

/** Every active spell counts down a round; those whose rounds ran out are removed. */
function spellsCounting(outcome: TurnOutcome): TurnOutcome {
  const { play } = outcome;
  const { kept, ended } = spellsCountedDown(play.activeSpells);

  return then(
    outcome,
    { ...play, activeSpells: [...kept] },
    ended.map(({ spell, id }) => spellEnded(spell, id)),
  );
}

/** Whether a condition ends at the start of the turn. */
function endsAtTurnStart({ duration }: ActiveCondition): boolean {
  return duration.kind === ConditionDurationKind.UntilStartOfTurn;
}

/** Conditions that end at the start of the turn are removed. */
function conditionsEnding(outcome: TurnOutcome): TurnOutcome {
  const { play } = outcome;

  const ended = play.conditions
    .filter((each) => endsAtTurnStart(each))
    .map(({ condition, id }) => conditionEnded(condition, id));

  return then(outcome, { ...play, conditions: play.conditions.filter((each) => !endsAtTurnStart(each)) }, ended);
}

/** The uses of a turn or round frequency come back, and every countdown of a minute to an hour goes down a round. */
function usesRefreshing(outcome: TurnOutcome, { limits }: TurnInputs): TurnOutcome {
  const { play } = outcome;
  const refreshed = usesAtTurnStart(play.resources, limits.counted.uses);

  return then(outcome, { ...play, resources: { ...play.resources, ...refreshed } }, []);
}

/** The formula badges that roll again at one point of a turn, and the dice they roll with. */
export interface Reevaluation {
  readonly content: EffectContent;
  readonly when: BadgeReevaluation;
  readonly random: RandomSource;
}

/** `effect` with its formula badge rolled again, when the content has it roll again at `when`. */
function reevaluated(effect: ActiveEffect, { content, when, random }: Reevaluation): ActiveEffect {
  const badge = content.get(effect.effect)?.badge;

  if (badge?.type !== EffectBadgeType.Formula || badge.reevaluate !== when) {
    return effect;
  }

  const rolled = rollBadge(badge.formula, random);

  return rolled === undefined ? effect : { ...effect, badge: rolled };
}

/** Every effect still on the character whose formula badge rolls again at `reevaluation.when` rolls it, in order. */
export function reevaluateBadges(outcome: TurnOutcome, reevaluation: Reevaluation): TurnOutcome {
  const { play } = outcome;
  const effects = play.effects.map((effect) => reevaluated(effect, reevaluation));

  return then(outcome, { ...play, effects }, []);
}

/**
 * Start-of-turn bookkeeping, one pure function for the browser and the server. In order: fast healing and
 * regeneration heal; every timed effect counts down a round and those that ran out at a turn start are removed, as do
 * the active spells that ran out of rounds;
 * the uses of turn and round frequencies come back and the countdowns of minute-to-hour ones go down a round;
 * conditions ending at the start of the turn are removed; formula badges that roll again at turn start do. Dice come
 * from `random`. An effect that ends at a turn end stays on its last round for the end of turn to remove.
 */
export function startTurn(play: PlayState, inputs: TurnInputs, random: RandomSource): TurnOutcome {
  const begun: TurnOutcome = { play, events: [turnStarted()] };
  const healed = tempHitPointsRenewed(healing(begun, inputs), inputs);
  const counted = spellsCounting(countdown(healed));
  const settled = conditionsEnding(usesRefreshing(counted, inputs));

  const reevaluation: Reevaluation = {
    content: inputs.limits.effects,
    when: BadgeReevaluation.TurnStart,
    random,
  };

  const outcome = reevaluateBadges(settled, reevaluation);

  return { ...outcome, play: uncommanded(outcome.play) };
}

/**
 * `play` with no companion commanded or supporting: a Command lasts the turn it was given in, and a Support Benefit lasts
 * until the start of its master's next turn, so a new turn starts without either.
 */
function uncommanded(play: PlayState): PlayState {
  const companions = Object.fromEntries(
    Object.entries(play.companions).map(([id, entry]) => [id, { ...entry, commanded: false, supporting: false }]),
  );

  return { ...play, companions };
}
