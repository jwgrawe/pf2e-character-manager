import { NO_MODIFIERS, shieldsInPlay } from '@pioneer/rules/engine';
import type { ModifierInputs, ShieldInPlay } from '@pioneer/rules/engine';
import { NumericItemProperty } from '@pioneer/rules/rule-elements';
import type { HardnessBonus, ShardDamage } from '@pioneer/rules/rule-elements';
import { ContentKind, Hardness, HitPoints } from '@pioneer/rules/sdk';
import type { ContentId } from '@pioneer/rules/sdk';
import { ContentNamespace, derivedId } from '@pioneer/shared/kernel';

import { itemsIn } from './active-items';
import { InventoryItemId } from './inventory';
import type { Inventory } from './inventory';
import { equippedState } from './inventory-content';
import type { ItemContent } from './inventory-content';
import { alteredItem } from './item-alteration-inputs';
import { itemRunes } from './item-runes';
import { reinforced } from './reinforcing-rune';
import type { ShieldFigures } from './reinforcing-rune';

/** What ends the effect that gives a shield, when it is one: the effect, and the blows that end it. */
export interface ShieldGrant {
  readonly effect: ContentId;
  readonly endsOnBlock: boolean;
  readonly endsWhenDestroyed: boolean;
  /** Three layers kept as the effect's badge: blocks break them, and the effect ends with the last. */
  readonly layered: boolean;
  /** A destroyed shield stays destroyed until the spell that cast it is sustained. */
  readonly recreatedOnSustain: boolean;
  /** The damage to roll when the block that ends the effect breaks the shield. */
  readonly shards?: ShardDamage;
  /** The cast raised it, so it can block with no Raise a Shield. */
  readonly raised: boolean;
}

/** A shield the character holds: what the sheet shows beside its Strikes. */
export interface HeldShield {
  /** The inventory item that holds it, which keeps the damage it has taken. */
  readonly item: InventoryItemId;
  readonly entry: ContentId;
  readonly hardness: Hardness;
  readonly hitPoints: HitPoints;
  /** Half its Hit Points, rounded down: at or below it the shield is broken. */
  readonly brokenThreshold: HitPoints;
  /** A shield that cannot be damaged: it never breaks and no damage is kept for it. */
  readonly undamageable?: true;
  /** A shield an effect gives, which no inventory item holds: what ends that effect. */
  readonly granted?: ShieldGrant;
  /** Extra Hardness against damage of some types. */
  readonly hardnessAgainst?: ReadonlyArray<HardnessBonus>;
}

const BROKEN_DIVISOR = 2;

const NO_HIT_POINTS = HitPoints.parse(0);

/** A shield an effect gives, as a held one: its id comes from the rule that gives it, so it is the same every time. */
function grantedShield({
  id,
  source,
  hardness,
  hitPoints,
  brokenThreshold,
  endsOnBlock,
  endsWhenDestroyed,
  raised,
  layered,
  recreatedOnSustain,
  hardnessAgainst,
  shards,
}: ShieldInPlay): HeldShield {
  const granted = { effect: source, endsOnBlock, endsWhenDestroyed, raised, layered, recreatedOnSustain };

  const held: HeldShield = {
    item: InventoryItemId.parse(derivedId(ContentNamespace, `granted-shield/${id}`)),
    entry: source,
    hardness,
    hitPoints: hitPoints ?? NO_HIT_POINTS,
    brokenThreshold,
    granted: shards === undefined ? granted : { ...granted, shards },
  };

  const typed = hardnessAgainst.length === 0 ? held : { ...held, hardnessAgainst };

  return hitPoints === undefined ? { ...typed, undamageable: true } : typed;
}

/** The shields the effects in play give, as held ones. */
function grantedShields(inputs: ModifierInputs): ReadonlyArray<HeldShield> {
  return shieldsInPlay(inputs).map((shield) => grantedShield(shield));
}

/**
 * Each shield held, in inventory order, with its Hardness, Hit Points and Broken Threshold from its content, as the
 * `ItemAlteration` elements in `rules` change them. A reinforcing rune on the shield adds to them, up to its maximum.
 */
export function heldShields(
  inventory: Inventory,
  content: ItemContent,
  rules: () => ModifierInputs = () => NO_MODIFIERS,
): ReadonlyArray<HeldShield> {
  const shields = itemsIn(inventory, content, equippedState).filter(({ entry }) => entry.kind === ContentKind.Shield);
  const inPlay = rules();

  const held = shields.flatMap(({ entry, item }): Array<HeldShield> => {
    if (entry.kind !== ContentKind.Shield) {
      return [];
    }

    const { numbers } = alteredItem(inPlay, entry);

    const altered: ShieldFigures = {
      hardness: Hardness.parse(numbers.get(NumericItemProperty.Hardness) ?? entry.data.hardness),
      hitPoints: HitPoints.parse(numbers.get(NumericItemProperty.HitPointsMax) ?? entry.data.hitPoints),
    };

    const { hardness, hitPoints } = reinforced(altered, itemRunes(item, entry).reinforcing);

    return [
      {
        entry: entry.id,
        item: item.id,
        hardness,
        hitPoints,
        brokenThreshold: HitPoints.parse(Math.floor(hitPoints / BROKEN_DIVISOR)),
      },
    ];
  });

  return [...held, ...grantedShields(inPlay)];
}
