import type { PathbuilderImport } from '@pioneer/interop/pathbuilder';
import type { ContentRegistry, VariantRuleEntry } from '@pioneer/rules/rule-elements';

/** The slug of the variant rule that grants the bonuses in place of items. */
const AUTOMATIC_BONUS_PROGRESSION_SLUG = 'variant-rule:automatic-bonus-progression';

/** The type Pathbuilder gives the bonuses Automatic Bonus Progression grants. */
const POTENCY_BONUS = 'potency bonus';

/** The Automatic Bonus Progression variant an export that lists a Potency Bonus needs, or undefined when it lists none or no pack defines it. */
export function automaticBonusProgressionVariant(
  value: PathbuilderImport,
  registry: ContentRegistry,
): VariantRuleEntry | undefined {
  const listsPotencyBonus = Object.values(value.reported.mods).some((byType) =>
    Object.keys(byType).some((type) => type.trim().toLowerCase() === POTENCY_BONUS),
  );

  return listsPotencyBonus
    ? registry.variantRules().find((entry) => entry.definition.slug === AUTOMATIC_BONUS_PROGRESSION_SLUG)
    : undefined;
}
