import { NumericAlterationMode, RuleElementKey } from '@pioneer/rules/rule-elements';
import type { ContentId } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';

import { isLangKey } from './foundry-lang';
import { fillsPool } from './translate-choice-pools';
import type { ChoicePools } from './translate-choice-pools';
import { isFields } from './translate-choice-reads';
import { isDoctrineFlag } from './translate-doctrine-grants';

/**
 * Foundry rule elements the import drops on purpose rather than lists as untranslatable: they only change a Foundry
 * token (its light, the icon of an effect on it, a mark), which Pioneer has no token for. They are reported apart
 * from the real gaps and are not in the backlog. `TokenLight`'s bright and dim radii stay in the item's description
 * and in the pinned release, for the light levels of [#685 feat(content): light levels and terrain contexts].
 */

export const DroppedReason = {
  /** The element changes how a Foundry token looks, which Pioneer has no token to carry. */
  TokenOnly: 'token-only',
  /** The element sets an actor flag that Pioneer's own elements replace, so nothing reads it (a cleric's doctrine). */
  Replaced: 'replaced',
  /** Another element of the entry already does what it does (Drained's lost Hit Points are its maximum Hit Points modifier). */
  Covered: 'covered',
  /** The element adds an option to an actor flag that a `ChoiceSet` of the import reads, and whose option that `ChoiceSet` lists itself. */
  Pooled: 'pooled',
  /** An item alteration renames the item to a lang key, which the import already resolved into the entry's name. */
  Restated: 'restated',
} as const;

export type DroppedReason = ValueOf<typeof DroppedReason>;

/** A rule element dropped on purpose, and why. */
export interface DroppedRule {
  readonly entry: ContentId;
  readonly key: string;
  readonly reason: DroppedReason;
}

const DROPPED_KEYS: ReadonlyMap<string, DroppedReason> = new Map([
  ['TokenLight', DroppedReason.TokenOnly],
  ['TokenEffectIcon', DroppedReason.TokenOnly],
  ['TokenMark', DroppedReason.TokenOnly],
]);

/**
 * A `LoseHitPoints` that follows a condition's value (`@item.badge.value`, Drained). Pioneer keeps Hit Points as
 * damage against a maximum, and such a condition already lowers the maximum, so the same loss would count twice.
 */
function followsConditionValue(raw: unknown): boolean {
  return (
    typeof raw === 'object' &&
    raw !== null &&
    'key' in raw &&
    raw.key === 'LoseHitPoints' &&
    'value' in raw &&
    typeof raw.value === 'string' &&
    raw.value.includes('@item.badge.value')
  );
}

/**
 * An `ItemAlteration` that renames the item that holds it to a lang key, with no predicate (the NPC family abilities,
 * `PF2E.NPCAbility.Nemesis.AdditionalDamage.Name`). The entry's name is that key's text already, so nothing changes.
 */
function restatesName(raw: unknown): boolean {
  if (!isFields(raw)) {
    return false;
  }

  const { predicate, value } = raw;

  return (
    raw['key'] === RuleElementKey.ItemAlteration &&
    raw['itemId'] === '{item|id}' &&
    raw['property'] === 'name' &&
    raw['mode'] === NumericAlterationMode.Override &&
    typeof value === 'string' &&
    isLangKey(value) &&
    (predicate === undefined || (Array.isArray(predicate) && predicate.length === 0))
  );
}

/** Why `raw` is dropped, if it is. */
function reasonOf(raw: unknown, pools: ChoicePools): DroppedReason | undefined {
  if (fillsPool(raw, pools)) {
    return DroppedReason.Pooled;
  }

  if (followsConditionValue(raw)) {
    return DroppedReason.Covered;
  }

  if (restatesName(raw)) {
    return DroppedReason.Restated;
  }

  return isDoctrineFlag(raw) ? DroppedReason.Replaced : DROPPED_KEYS.get(keyOf(raw));
}

function keyOf(raw: unknown): string {
  if (typeof raw !== 'object' || raw === null || !('key' in raw)) {
    return '';
  }

  return typeof raw.key === 'string' ? raw.key : '';
}

/** Rule elements split into those Pioneer reads and those dropped on purpose. */
interface Partitioned {
  readonly kept: ReadonlyArray<unknown>;
  readonly dropped: ReadonlyArray<DroppedRule>;
}

/** The rules of `raws` Pioneer reads, and those dropped on purpose. */
export function withoutDropped(entry: ContentId, raws: ReadonlyArray<unknown>, pools: ChoicePools): Partitioned {
  const reasons = raws.map((raw) => reasonOf(raw, pools));

  return {
    kept: raws.filter((_raw, index) => reasons[index] === undefined),
    dropped: raws.flatMap((raw, index) => {
      const reason = reasons[index];

      return reason === undefined ? [] : [{ entry, key: keyOf(raw), reason }];
    }),
  };
}
