import {
  CustomEffectId,
  CustomEffectName,
  CustomEffectSchema,
  HERITAGE_SLOT,
  OverrideRole,
  overrideTime,
} from '@pioneer/character/domain';
import type { CustomEffect } from '@pioneer/character/domain';
import type { ContentLookup } from '@pioneer/rules/grants';
import { MAX_HIT_POINTS } from '@pioneer/interop/pathbuilder';
import type { BoostChoices, PathbuilderImport } from '@pioneer/interop/pathbuilder';
import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentId, Modifier, ModifierType, OverrideNote } from '@pioneer/rules/sdk';
import { newId } from '@pioneer/shared/kernel';
import type { Temporal, UserId } from '@pioneer/shared/kernel';

import { importedBoons } from './pathbuilder-boons';

const EFFECT_NAME = CustomEffectName.parse('Pathbuilder bonus Hit Points');

const EFFECT_NOTE = OverrideNote.parse('Bonus Hit Points from the Pathbuilder export.');

/** The Hit Points targets a heritage's flat bonus reaches Max HP through. */
const HIT_POINT_TARGETS: ReadonlySet<string> = new Set(['hp', MAX_HIT_POINTS]);

/**
 * The Hit Points the picked heritage's own rules add to Max HP, unconditionally: a heritage that sets its ancestry's
 * Hit Points (Hold-Scarred Orc, Great Kholo) carries the difference as a flat bonus. Pathbuilder counts that difference
 * in `bonushp`, so it is taken out there rather than counted twice. Zero with no heritage picked.
 */
function heritageHitPoints(choices: BoostChoices, lookup: ContentLookup): number {
  const picked = ContentId.safeParse(choices[HERITAGE_SLOT]);
  const rules = picked.success ? (lookup.entry(picked.data)?.rules ?? []) : [];

  return rules.reduce(
    (total, rule) =>
      rule.key === RuleElementKey.FlatModifier &&
      rule.predicate === undefined &&
      typeof rule.value === 'number' &&
      Array.isArray(rule.selectors) &&
      rule.selectors.some((selector: string) => HIT_POINT_TARGETS.has(selector))
        ? total + rule.value
        : total,
    0,
  );
}

/**
 * The custom effect that adds the export's flat `bonushp` to Max HP, less what the picked heritage gives (see
 * `heritageHitPoints`). Nothing when that leaves none. Pathbuilder lets a player type it in for what its own mods don't
 * cover, so the character keeps it as an effect the owner can switch off or remove. `bonushpPerLevel` is left out: it
 * is what Pathbuilder's own feats give (Toughness and the like), which the engine already derives from the same feats,
 * so adding it would count it twice. Nothing either when the export's boons hold the bonus already (Harvestman's
 * Blessing), which would count it twice as well. A function of the character's choices, as the heritage is only known
 * once the import has placed it; the effect keeps one id across calls.
 */
export function bonusHitPointsEffects(
  value: PathbuilderImport,
  registry: ContentRegistry,
  { actor, now, lookup }: { readonly actor: UserId; readonly now: Temporal.Instant; readonly lookup: ContentLookup },
): (choices: BoostChoices) => ReadonlyArray<CustomEffect> {
  const { bonushp: reported = 0 } = value.reported.attributes ?? {};
  const id = CustomEffectId.parse(newId());
  const boons = importedBoons(value, registry).length > 0;

  return (choices) => {
    const total = reported - heritageHitPoints(choices, lookup);

    return total <= 0 || boons
      ? []
      : [
          CustomEffectSchema.parse({
            id,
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
  };
}
