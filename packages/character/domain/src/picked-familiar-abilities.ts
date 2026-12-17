import type { ChoiceValue, ContentRegistry } from '@pioneer/rules/rule-elements';
import type { ContentId, SlotKey } from '@pioneer/rules/sdk';

import type { CharacterDocument } from './character-document';
import { familiarAbilityContent, isFamiliarAbilityKey } from './familiar-ability-content';
import type { FamiliarAbilityContent, FamiliarAbilityOption } from './familiar-ability-content';
import { picksOf } from './slot-reads';

/**
 * The familiar and master abilities the day's slots hold, each once, in slot order. A pick no longer in the packs is
 * left out.
 */
export function pickedFamiliarAbilities(
  picks: ReadonlyMap<SlotKey, ChoiceValue>,
  content: FamiliarAbilityContent,
): Array<FamiliarAbilityOption> {
  const keys = [...picks.keys()]
    .filter((key) => isFamiliarAbilityKey(key))
    .toSorted((left, right) => left.localeCompare(right, undefined, { numeric: true }));

  const found = keys.flatMap((key) => {
    const option = content.options.find(({ id }) => id === picks.get(key));

    return option === undefined ? [] : [option];
  });

  return [...new Set(found)];
}

/** The ids of the abilities the character's day holds, which the counted resources give a maximum to. */
export function pickedFamiliarAbilityIds(document: CharacterDocument, registry: ContentRegistry): Array<ContentId> {
  return pickedFamiliarAbilities(picksOf(document), familiarAbilityContent(registry)).map(({ id }) => id);
}
