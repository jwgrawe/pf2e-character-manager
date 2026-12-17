import { ConditionValue, ContentId, Feet, Modifier, Slug } from '@pioneer/rules/core';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { ModifierTargets, ruleElementBase, RuleElementKey } from './rule-element-base';
import { CriticalDuration, CriticalSave, CriticalTrigger } from './rule-element-critical-effect';

export const HitEffectKind = {
  Condition: 'condition',
  Effect: 'effect',
  SpeedPenalty: 'speed-penalty',
  AttackPenalty: 'attack-penalty',
  NoStep: 'no-step',
  DifficultTerrain: 'first-square-difficult-terrain',
} as const;

export type HitEffectKind = ValueOf<typeof HitEffectKind>;

/** The condition `condition` (frightened, off-guard, dazzled) on the target, at `value` when it is valued. */
const ConditionOnTarget = z.strictObject({
  kind: z.literal(HitEffectKind.Condition),
  condition: Slug,
  value: ConditionValue.optional(),
});

/** The effect entry `effect` on the target, for the element's `duration`. */
const EffectOnTarget = z.strictObject({ kind: z.literal(HitEffectKind.Effect), effect: ContentId });

/** The target's Speeds are `feet` lower. */
const SpeedPenaltyOnTarget = z.strictObject({ kind: z.literal(HitEffectKind.SpeedPenalty), feet: Feet });

/** A `penalty` (negative) to the target's attack rolls. */
const AttackPenaltyOnTarget = z.strictObject({
  kind: z.literal(HitEffectKind.AttackPenalty),
  penalty: Modifier.max(-1),
});

/** The target cannot Step. */
const NoStepOnTarget = z.strictObject({ kind: z.literal(HitEffectKind.NoStep) });

/** The first square the target moves into after taking the damage is difficult terrain. */
const DifficultTerrainOnTarget = z.strictObject({ kind: z.literal(HitEffectKind.DifficultTerrain) });

/**
 * What a hit with a Strike `selectors` reach does to its target; `trigger` limits it to a critical hit, `save` lets the
 * target prevent it. Holds no text (ADR-0009), and the engine applies nothing to the target.
 */
export const HitEffectElement = z.strictObject({
  key: z.literal(RuleElementKey.HitEffect),
  selectors: ModifierTargets,
  effect: z.discriminatedUnion('kind', [
    ConditionOnTarget,
    EffectOnTarget,
    SpeedPenaltyOnTarget,
    AttackPenaltyOnTarget,
    NoStepOnTarget,
    DifficultTerrainOnTarget,
  ]),
  trigger: z.enum(CriticalTrigger).optional(),
  duration: CriticalDuration.optional(),
  save: CriticalSave.optional(),
  ...ruleElementBase,
});

export type HitEffectElement = z.infer<typeof HitEffectElement>;
