import { attributeModifiers, Encumbrance, inventoryBulk, itemContent } from '@pioneer/character/domain';
import type { Character, SlotContent } from '@pioneer/character/domain';
import type { ContentRegistry, VariantRuleEntry } from '@pioneer/rules/rule-elements';
import { Attribute } from '@pioneer/rules/sdk';

/** The slug of the variant rule that turns encumbrance off. */
const NO_ENCUMBRANCE_SLUG = 'variant-rule:no-encumbrance';

/**
 * Pathbuilder does not track Bulk, so its builds are never Encumbered: enable No Encumbrance when the imported gear is
 * over the limit, so the import adds no Clumsy 1. Undefined when the gear is within it, or no pack has the variant.
 */
export function noEncumbranceVariant(
  character: Character,
  registry: ContentRegistry,
  slots: SlotContent,
): VariantRuleEntry | undefined {
  const strength = attributeModifiers(character.document, slots.boosts).get(Attribute.Strength);
  const { encumbrance } = inventoryBulk(character.document.inventory, itemContent(registry), strength);

  return encumbrance === Encumbrance.Unencumbered
    ? undefined
    : registry.variantRules().find(({ definition }) => definition.slug === NO_ENCUMBRANCE_SLUG);
}
