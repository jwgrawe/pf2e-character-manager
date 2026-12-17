import { FormulaValue } from '@pioneer/rules/formula';
import type { ValueOf } from '@pioneer/shared/kernel';

import { movementOf } from './battle-form';
import type { SpeedFloor, StatisticResult } from './statistic-result';

/** The least a penalty can leave a Speed the character has (Player Core, "Speed"). */
const LEAST_SPEED = FormulaValue.parse(5);

const NONE = FormulaValue.parse(0);

/** Why a Speed's total is not its computed one. */
export const SpeedFloorKind = {
  /** The character has no such Speed (its base is 0): modifiers to every Speed give it none, and take none away. */
  None: 'none',
  /** A penalty would take a Speed the character has below 5 feet: it stays at 5. */
  Least: 'least',
} as const;

export type SpeedFloorKind = ValueOf<typeof SpeedFloorKind>;

/**
 * A Speed's total within the Speed rules (E15). A Speed with a base of 0 is one the character lacks (a fly, swim,
 * climb or burrow Speed nothing gave), so the lines that reach every Speed (armour's Speed penalty, encumbered, a
 * status bonus) leave it at 0 rather than at -5 or +10; a Speed the character has can't be taken below 5 feet by
 * penalties. What the total would have been is kept as `speedFloor.was` for the breakdown. A Speed pinned by a set
 * override, or one a battle form replaces later, is left to those.
 */
export function applySpeedFloor(result: StatisticResult): StatisticResult {
  if (!result.ok || movementOf(result.selector) === undefined || result.pinnedBy !== undefined) {
    return result;
  }

  const lacking = result.baseValue <= NONE && result.total !== NONE;
  const least = result.baseValue > NONE && result.total < LEAST_SPEED;

  if (!lacking && !least) {
    return result;
  }

  const total = lacking ? NONE : LEAST_SPEED;
  const floor: SpeedFloor = { kind: lacking ? SpeedFloorKind.None : SpeedFloorKind.Least, was: result.total };

  return { ...result, computed: total, total, speedFloor: floor };
}
