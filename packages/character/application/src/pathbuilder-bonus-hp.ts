import {
  CustomEffectId,
  CustomEffectName,
  CustomEffectSchema,
  OverrideRole,
  overrideTime,
} from '@pioneer/character/domain';
import type { CustomEffect } from '@pioneer/character/domain';
import { MAX_HIT_POINTS } from '@pioneer/interop/pathbuilder';
import type { PathbuilderImport } from '@pioneer/interop/pathbuilder';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { Modifier, ModifierType, OverrideNote } from '@pioneer/rules/sdk';
import { newId } from '@pioneer/shared/kernel';
import type { Temporal, UserId } from '@pioneer/shared/kernel';

import { importedBoons } from './pathbuilder-boons';

const EFFECT_NAME = CustomEffectName.parse('Pathbuilder bonus Hit Points');

const EFFECT_NOTE = OverrideNote.parse('Bonus Hit Points from the Pathbuilder export.');

/**
 * The custom effect that adds the export's flat `bonushp` to Max HP. Nothing when the export has none. Pathbuilder
 * lets a player type it in for what its own mods don't cover, so the character keeps it as an effect the owner can
 * switch off or remove. `bonushpPerLevel` is left out: it is what Pathbuilder's own feats give (Toughness and the
 * like), which the engine already derives from the same feats, so adding it would count it twice. Nothing either when
 * the export's boons hold the bonus already (Harvestman's Blessing), which would count it twice as well.
 */
export function bonusHitPointsEffects(
  value: PathbuilderImport,
  registry: ContentRegistry,
  { actor, now }: { readonly actor: UserId; readonly now: Temporal.Instant },
): ReadonlyArray<CustomEffect> {
  const { bonushp: total = 0 } = value.reported.attributes ?? {};

  return total === 0 || importedBoons(value, registry).length > 0
    ? []
    : [
        CustomEffectSchema.parse({
          id: CustomEffectId.parse(newId()),
          name: EFFECT_NAME,
          reason: EFFECT_NOTE,
          lines: [{ target: MAX_HIT_POINTS, value: Modifier.parse(total), type: ModifierType.Untyped }],
          by: actor,
          byRole: OverrideRole.Player,
          at: overrideTime(now),
          enabled: true,
          toggles: [],
        }),
      ];
}
