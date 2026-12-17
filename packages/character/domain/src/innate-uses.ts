import type { SpellcastingInPlay } from '@pioneer/rules/engine';
import { SlotRank, SpellPreparation } from '@pioneer/rules/rule-elements';
import type { ContentId, Slug, SpellRank } from '@pioneer/rules/sdk';

import { Boundary, UseCountKey } from './counted-resources';
import type { CountedMaximum } from './counted-resources';
import { ResourceCount } from './resource-count';

/** Casts a day of an innate spell that isn't a cantrip: once, unless its source says otherwise (Player Core, Innate Spells). */
const INNATE_CASTS_PER_DAY = ResourceCount.parse(1);

/**
 * The key the daily casts of one innate spell are counted under: `innate:<entry>:<spell>:<rank>`, so the same spell
 * granted at two ranks, or by two entries, is used up on its own. `innate:` cannot start any other use's key, which
 * starts with a content id or an item id (both UUIDs) or `wand:`.
 */
export function innateUseKey(entry: Slug, spell: ContentId, rank: SpellRank): UseCountKey {
  return UseCountKey.parse(`innate:${entry}:${spell}:${rank}`);
}

/**
 * The daily casts of each innate spell the `InnateSpells` elements in play give that isn't a cantrip: once a day each,
 * back at daily preparations. Innate cantrips are cast at will and are not counted. The element carries no frequency,
 * so a source that allows more than one cast a day is not modelled yet.
 */
export function innateUseMaxima(
  entries: ReadonlyArray<Pick<SpellcastingInPlay, 'preparation' | 'slug' | 'innateSpells'>>,
): ReadonlyMap<UseCountKey, CountedMaximum> {
  return new Map(
    entries
      .filter((entry) => entry.preparation === SpellPreparation.Innate)
      .flatMap((entry) =>
        entry.innateSpells.flatMap(({ rank, spell }): Array<[UseCountKey, CountedMaximum]> =>
          rank === SlotRank.Cantrip
            ? []
            : [[innateUseKey(entry.slug, spell, rank), { max: INNATE_CASTS_PER_DAY, boundary: Boundary.Day }]],
        ),
      ),
  );
}
