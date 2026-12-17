import { RollTotal } from '@pioneer/rules/dice';
import type { RandomSource } from '@pioneer/rules/dice';
import { damageTargetOf, DefenceStatusKind, inventoryItemOf, statisticContent } from '@pioneer/rules/engine';
import type { Defences, RecoveryInPlay } from '@pioneer/rules/engine';
import { ConditionTrigger, NO_DEFENCES, Selector, TriggerEventType } from '@pioneer/rules/sdk';
import type { ContentId, DamageTarget, HitPoints } from '@pioneer/rules/sdk';
import type { Uuid } from '@pioneer/shared/kernel';

import { characterDefences } from './character-defences';
import type { CharacterDocument } from './character-document';
import { characterStatistics, characterVitals } from './character-statistics';
import type { StatisticSources } from './character-statistics';
import { passTime } from './environment-time';
import { environmentContent } from './environments';
import type { EnvironmentContent } from './environments';
import { equippedGrants } from './equipped';
import type { InventoryItemId } from './inventory';
import { itemContent } from './inventory-content';
import type { PersistentFlatCheckDc } from './persistent-flat-check';
import type { PlayLimits, PlayState } from './play-state';
import { conditionRecovery } from './rest-limits';
import type { RecoveryConditions } from './rest-types';
import { endTurn } from './turn-end';
import { startTurn } from './turn-start';
import type { TurnOutcome } from './turn-start';
import {
  economyConditions,
  OUT_OF_ENCOUNTER,
  refilled,
  TurnCommandField,
  turnEnded,
  TurnPhase,
  unconsciousCondition,
} from './turn-state';
import type { EconomyConditions, TurnCommand } from './turn-state';
import { turnTriggers, withPrompted, withTriggered } from './turn-triggers';
import type { TurnTriggers } from './turn-triggers';

/** What the turn cycle reads besides the play state: the limits, and what the build and the content give. */
export interface TurnCommandInputs {
  readonly limits: PlayLimits;
  /** The character's fast healing and regeneration (`vitalsInPlay`). */
  readonly recovery: ReadonlyArray<RecoveryInPlay>;
  /** The temporary Hit Points the character's effects give again at each turn start (`vitalsInPlay`); none when absent. */
  readonly renewedTempHp?: HitPoints | undefined;
  /** The character's immunities, weaknesses and resistances, which persistent damage goes through. */
  readonly defences: DamageTarget;
  /** The flat check DCs of the character's rules for persistent damage (quenching runes). */
  readonly flatChecks: ReadonlyArray<PersistentFlatCheckDc>;
  /** What the end of a turn does to each condition the content eases (Frightened is lowered). */
  readonly easing: RecoveryConditions;
  /** The conditions that change the actions a turn starts with. */
  readonly economy: EconomyConditions;
  /** The inventory items of the wielded runes that give quickened (quickstrike), which add the extra action to a turn. */
  readonly grantedQuickened: ReadonlyArray<InventoryItemId>;
  /** The Unconscious condition of the content, which running out of air puts on the character. */
  readonly unconscious: ContentId | undefined;
  /** The character's Fortitude modifier, worked out only when a save against suffocation needs it. */
  readonly fortitude: () => RollTotal;
  /** What the environments of the content do to a character that stays in them. */
  readonly environments: EnvironmentContent;
  /** The triggered abilities that apply by themselves as a turn starts or ends. */
  readonly triggered: () => TurnTriggers;
  /** A new unique id, for the spend and the effect a triggered ability logs. */
  readonly newId: () => Uuid;
}

/** Start turn: the bookkeeping, then the actions and the reaction refilled from the conditions that are left, and the spend log cleared. */
function started(play: PlayState, inputs: TurnCommandInputs, random: RandomSource): TurnOutcome {
  const begun = startTurn(
    play,
    { limits: inputs.limits, recovery: inputs.recovery, renewedTempHp: inputs.renewedTempHp },
    random,
  );

  const { turn, conditions, events } = refilled(begun.play.conditions, inputs.economy, inputs.grantedQuickened);

  const outcome = {
    play: { ...begun.play, turn, conditions: [...conditions], spendLog: [] },
    events: [...begun.events, ...events],
  };

  return withPrompted(withTriggered(outcome, TriggerEventType.TurnStart, inputs), TriggerEventType.TurnStart, inputs);
}

/** End turn: the bookkeeping, then no actions left and off-turn. */
function ended(play: PlayState, inputs: TurnCommandInputs, random: RandomSource): TurnOutcome {
  const done = endTurn(
    play,
    {
      limits: inputs.limits,
      defences: inputs.defences,
      flatChecks: inputs.flatChecks,
      recovery: inputs.easing,
      fortitude: inputs.fortitude,
      unconscious: inputs.unconscious,
    },
    random,
  );

  const triggered = withTriggered(done, TriggerEventType.TurnEnd, inputs);

  const over = { play: { ...triggered.play, turn: turnEnded(triggered.play.turn) }, events: triggered.events };

  return withPrompted(over, TriggerEventType.TurnEnd, inputs);
}

/** A command that does not apply in the current phase. */
function unchanged(play: PlayState): TurnOutcome {
  return { play, events: [] };
}

/** What a turn-cycle edit reads, and the dice it rolls with. */
export interface TurnRun {
  readonly inputs: TurnCommandInputs;
  readonly random: RandomSource;
}

/**
 * `play` after a turn-cycle `command`, and what the bookkeeping did, in order. Dice come from `run.random`. A command
 * from a phase it does not apply to (Start turn mid-turn, End turn off-turn, Enter encounter in one, Leave encounter out of one) changes
 * nothing, so a stale or direct call never runs the bookkeeping twice.
 */
export function applyTurnCommand(play: PlayState, command: TurnCommand, { inputs, random }: TurnRun): TurnOutcome {
  const { phase } = play.turn;

  switch (command.field) {
    case TurnCommandField.EnterEncounter: {
      return phase === TurnPhase.OutOfEncounter
        ? { play: { ...play, turn: { ...play.turn, phase: TurnPhase.OffTurn } }, events: [] }
        : unchanged(play);
    }

    case TurnCommandField.StartTurn: {
      return phase === TurnPhase.Turn ? unchanged(play) : started(play, inputs, random);
    }

    case TurnCommandField.EndTurn: {
      return phase === TurnPhase.Turn ? ended(play, inputs, random) : unchanged(play);
    }

    case TurnCommandField.LeaveEncounter: {
      return phase === TurnPhase.OutOfEncounter
        ? unchanged(play)
        : { play: { ...play, turn: OUT_OF_ENCOUNTER, spendLog: [] }, events: [] };
    }

    case TurnCommandField.SetAttacks: {
      return phase === TurnPhase.Turn
        ? { play: { ...play, turn: { ...play.turn, attacks: command.count } }, events: [] }
        : unchanged(play);
    }

    case TurnCommandField.PassTime: {
      return passTime(play, command.duration, {
        limits: inputs.limits,
        defences: inputs.defences,
        environments: inputs.environments,
        random,
      });
    }

    default: {
      return command satisfies never;
    }
  }
}

const FORTITUDE = Selector.parse('save:fortitude');
const NO_MODIFIER = RollTotal.parse(0);

/** The character's Fortitude modifier; none when the content has no Fortitude statistic or it has no value. */
function fortitudeOf(sources: StatisticSources, document: CharacterDocument): RollTotal {
  const result = characterStatistics(document, sources).get(FORTITUDE);

  return result?.ok === true ? RollTotal.parse(result.total) : NO_MODIFIER;
}

/** The inventory items whose runes grant the quickened condition while they are wielded (quickstrike), each once. */
function quickenedByItems(
  { registry, slots }: StatisticSources,
  document: CharacterDocument,
  { quickened }: EconomyConditions,
): ReadonlyArray<InventoryItemId> {
  const granted = equippedGrants(document, itemContent(registry), slots).items.flatMap(({ entry, origin }) => {
    const item = entry.id === quickened ? inventoryItemOf(origin) : undefined;

    return item === undefined ? [] : [item];
  });

  return [...new Set(granted)];
}

/** The persistent damage flat check DCs of the lines that apply. */
function flatCheckDcsOf({ persistentFlatChecks }: Defences): ReadonlyArray<PersistentFlatCheckDc> {
  return persistentFlatChecks
    .filter(({ status }) => status.kind === DefenceStatusKind.Applied)
    .map(({ damageTypes, dc, assistedDc }) => ({ damageTypes, dc, assisted: assistedDc }));
}

/** What a character's turn inputs are built with: the limits, and a source of new ids. */
export interface TurnCommandContext {
  readonly limits: PlayLimits;
  readonly newId: () => Uuid;
}

/**
 * What the turn cycle reads for a character, from the build and the content: its fast healing and regeneration, the
 * defences persistent damage goes through, what the end of a turn eases and the conditions that change its actions.
 */
export function turnCommandInputs(
  sources: StatisticSources,
  document: CharacterDocument,
  { limits, newId }: TurnCommandContext,
): TurnCommandInputs {
  const { registry } = sources;
  const content = statisticContent(registry);
  const economy = economyConditions(registry);
  const defences = content === undefined ? undefined : characterDefences(document, sources);
  const vitals = characterVitals(sources, document);

  return {
    limits,
    recovery: vitals?.recovery ?? [],
    renewedTempHp: vitals?.renewedTemporaryHitPoints?.amount,
    defences: defences === undefined ? NO_DEFENCES : damageTargetOf(defences),
    flatChecks: defences === undefined ? [] : flatCheckDcsOf(defences),
    easing: conditionRecovery(registry, ConditionTrigger.TurnEnd),
    economy,
    grantedQuickened: quickenedByItems(sources, document, economy),
    unconscious: unconsciousCondition(registry),
    fortitude: () => fortitudeOf(sources, document),
    environments: environmentContent(registry),
    triggered: () => turnTriggers(document, sources),
    newId,
  };
}
