import { usesGradualBoosts } from '@pioneer/interop/pathbuilder';
import type { PathbuilderImport } from '@pioneer/interop/pathbuilder';
import type { ContentRegistry, VariantRuleEntry } from '@pioneer/rules/rule-elements';
import { VariantStructure } from '@pioneer/rules/sdk';

/**
 * The Gradual Attribute Boosts variant rule an export with a free boost at a level between the fifth levels needs,
 * from the loaded packs; undefined for an export without one, or content that doesn't define the variant.
 */
export function gradualBoostsVariant(
  value: PathbuilderImport,
  registry: ContentRegistry,
): VariantRuleEntry | undefined {
  return usesGradualBoosts(value.boosts)
    ? registry
        .variantRules()
        .find((entry) => entry.definition.structure?.includes(VariantStructure.GradualBoosts) === true)
    : undefined;
}
