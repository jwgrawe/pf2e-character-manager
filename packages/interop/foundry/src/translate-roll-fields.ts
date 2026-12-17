import { RuleElementKey } from '@pioneer/rules/rule-elements';

/** The check-shaping elements, which read a `selector` as `selectors` and share `type` and `removeAfterRoll`. */
const ROLL_KEYS: ReadonlySet<string> = new Set([
  RuleElementKey.AdjustDegreeOfSuccess,
  RuleElementKey.RollTwice,
  RuleElementKey.SubstituteRoll,
]);

/** Foundry's plural check types, in the singular Pioneer uses. */
const CHECK_TYPES: ReadonlyMap<string, string> = new Map([
  ['saves', 'save'],
  ['skills', 'skill'],
]);

/** Foundry's default `effectType` of a `SubstituteRoll`; a `misfortune` one is kept as `effectType`. */
const DEFAULT_EFFECT_TYPE = 'fortune';

/** Whether a field of a `SubstituteRoll` carries nothing the element keeps: `label` (the `slug` names the choice) or the default `effectType`. */
function isDroppedSubstituteField(field: string, value: unknown): boolean {
  return field === 'label' || (field === 'effectType' && value === DEFAULT_EFFECT_TYPE);
}

/**
 * An `AdjustDegreeOfSuccess`, `RollTwice` or `SubstituteRoll` with Foundry's `type` as `checkType`, and
 * `removeAfterRoll` (`true`, or `if-enabled` for a toggled effect) as `endsAfterRoll`; `removeAfterRoll: false` is
 * Foundry's default and is dropped. A `SubstituteRoll` drops its `label` and a `fortune` `effectType`, and keeps a `misfortune` one; any other element as it is.
 */
export function withRollFields(raw: unknown): unknown {
  if (
    typeof raw !== 'object' ||
    raw === null ||
    !('key' in raw) ||
    typeof raw.key !== 'string' ||
    !ROLL_KEYS.has(raw.key)
  ) {
    return raw;
  }

  const isSubstitute = raw.key === RuleElementKey.SubstituteRoll;

  const renamed = Object.entries(raw)
    .filter(([field, value]) => !((field === 'removeAfterRoll' || field === 'required') && value === false))
    .filter(([field, value]) => !(isSubstitute && isDroppedSubstituteField(field, value)))
    .map(([field, value]) => {
      if (field === 'type' && raw.key === RuleElementKey.AdjustDegreeOfSuccess) {
        return ['checkType', typeof value === 'string' ? (CHECK_TYPES.get(value) ?? value) : value];
      }

      if (field === 'removeAfterRoll') {
        return ['endsAfterRoll', value === 'if-enabled' ? true : value];
      }

      return [field, value];
    });

  return Object.fromEntries(renamed);
}
