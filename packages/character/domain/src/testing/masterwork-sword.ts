import { ContentKind } from '@pioneer/rules/sdk';
import type { MagicItemFields } from '@pioneer/rules/sdk/testing';

/** A cheap sword is level 9 here, past what an expert of Crafting can make. */
const MASTERWORK_LEVEL = 9;

/** A cheap sword of level 9, which only a master of Crafting can make. */
export const MASTERWORK_SWORD: MagicItemFields & { readonly kind: ContentKind } = {
  kind: ContentKind.Weapon,
  level: MASTERWORK_LEVEL,
  data: {
    bulk: 1,
    price: { coins: { gp: 1 } },
    category: 'martial',
    group: 'sword',
    damage: { dice: 1, die: 'd8', damageType: 'slashing' },
    usage: { type: 'held', hands: 'one' },
  },
};
