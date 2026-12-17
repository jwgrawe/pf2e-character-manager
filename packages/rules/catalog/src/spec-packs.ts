import type { PackContentsLoader } from '@pioneer/rules/rule-elements';

import { checkedLoader } from './checked-loader';
import { coreRulesLoader } from './core-rules-loader';
import { evergreenPack } from './homebrew-packs';
import {
  divineMysteriesPack,
  gmCorePack,
  howlOfTheWildPack,
  mwangiExpansePack,
  playerCore2Pack,
  playerCorePack,
} from './json-packs';

/**
 * The packs the character feature's specs read: core rules, Player Core 1 and 2, Divine Mysteries (deities), Howl of
 * the Wild and Mwangi Expanse (change shape), GM Core (variant rules) and the homebrew Evergreen pack. A spec build bundles every pack
 * JSON its entry point imports (the lazy chunks are written even when unused), so a spec that needs pack data imports
 * these instead of `officialPacks`, whose 57 packs are about 99 MB. Anything that must see every pack (the Pathbuilder
 * import page, the content seed) imports `@pioneer/rules/catalog/official-packs`.
 */
export const specPacks: ReadonlyArray<PackContentsLoader> = [
  coreRulesLoader,
  checkedLoader('player-core', playerCorePack),
  checkedLoader('player-core-2', playerCore2Pack),
  checkedLoader('divine-mysteries', divineMysteriesPack),
  checkedLoader('howl-of-the-wild', howlOfTheWildPack),
  checkedLoader('mwangi-expanse', mwangiExpansePack),
  checkedLoader('gm-core', gmCorePack),
  checkedLoader('evergreen', evergreenPack),
];
