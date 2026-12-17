import { ContentKind, SpellcastingTraditionData } from '@pioneer/rules/core';

import { RitualData } from './ritual';
import { SpellData } from './spell';

/** The `data` schemas of the magic kinds, which `KIND_DATA_MODEL` (`kind-data.ts`) takes in. */
export const MAGIC_KIND_DATA = {
  [ContentKind.Ritual]: RitualData,
  [ContentKind.Spell]: SpellData,
  [ContentKind.SpellcastingTradition]: SpellcastingTraditionData,
} as const;
