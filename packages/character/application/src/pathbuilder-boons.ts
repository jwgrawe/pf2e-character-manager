import type { PathbuilderImport } from '@pioneer/interop/pathbuilder';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentId, ContentKind } from '@pioneer/rules/sdk';

/** The slug of Evergreen's Harvestman's Blessing, a permanent boon of 1 Hit Point per level. */
const HARVESTMANS_BLESSING_SLUG = 'effect:harvestmans-blessing';

/**
 * The permanent boons an export's bonus Hit Points stand for, from the loaded packs. A `bonushp` that equals the level
 * is Harvestman's Blessing; `bonushpPerLevel` is Toughness, which the build already derives, so it is never read.
 * Nothing when the export has no such bonus or no pack defines the boon.
 */
export function importedBoons(value: PathbuilderImport, registry: ContentRegistry): ReadonlyArray<ContentId> {
  const bonus = value.reported.attributes?.bonushp;

  if (bonus === undefined || bonus === 0 || bonus !== value.level) {
    return [];
  }

  const boon = registry.packs
    .flatMap((pack) => pack.otherEntries)
    .find((entry) => entry.kind === ContentKind.Effect && entry.slug === HARVESTMANS_BLESSING_SLUG);

  return boon === undefined ? [] : [ContentId.parse(boon.id)];
}
