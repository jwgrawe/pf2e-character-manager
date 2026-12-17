import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { RuleElement } from '@pioneer/rules/rule-elements';
import { ConditionGroup, ContentKind } from '@pioneer/rules/sdk';
import type { ContentId } from '@pioneer/rules/sdk';
import { present } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { resolveFoundrySlug } from './entry-references';
import type { EntryReferences } from './entry-references';
import { FoundryItemType } from './foundry-document';
import { ENVELOPE_FIELDS, KindDataGapReason, report } from './kind-data-gaps';
import type { GapLog, KindInput } from './kind-data-gaps';

/**
 * A condition's `data` from Foundry's `condition` item. `implies` is read from the entry's translated rules, where
 * Foundry's implied conditions are `GrantItem`s, so it lists exactly what the rules grant.
 */

/** A condition's instance state on an actor, and Foundry's derived back links: nothing a condition entry holds. */
const CONDITION_STATE_FIELDS = ['active', 'duration', 'references', 'removable'];

export const CONDITION_FIELDS: ReadonlySet<string> = new Set([
  ...ENVELOPE_FIELDS,
  ...CONDITION_STATE_FIELDS,
  'value',
  'group',
  'overrides',
]);

const FIELD_MAX = 64;
const OVERRIDES_MAX = 64;

const FoundryConditionSystem = z.looseObject({
  description: z.looseObject({ value: z.string().default('') }).optional(),
  value: z.looseObject({ isValued: z.boolean() }),
  group: z.string().max(FIELD_MAX).nullish(),
  overrides: z.array(z.string().max(FIELD_MAX)).max(OVERRIDES_MAX).default([]),
});

const ConditionGroupSchema = z.enum(ConditionGroup);

function groupOf(group: string | null | undefined, log: GapLog): ConditionGroup | undefined {
  if (group === null || group === undefined) {
    return undefined;
  }

  const known = ConditionGroupSchema.safeParse(group);

  if (!known.success) {
    report(log, { reason: KindDataGapReason.UnmappedValue, field: 'group', raw: group });
  }

  return known.data;
}

/**
 * Foundry has no field for how a condition ends: it is in the description's prose. The importer does not map prose, so a
 * description that is there is reported against `recovery`, with its text, for the curated endings to be checked against.
 */
function reportRecovery(description: string | undefined, log: GapLog): void {
  if (description !== undefined && description !== '') {
    report(log, { reason: KindDataGapReason.UnmappedField, field: 'recovery', raw: description });
  }
}

function overridesOf(slugs: ReadonlyArray<string>, references: EntryReferences, log: GapLog): Array<ContentId> {
  return slugs.flatMap((slug) => {
    const id = resolveFoundrySlug(references, FoundryItemType.Condition, slug);

    if (id === undefined) {
      report(log, { reason: KindDataGapReason.UnresolvedReference, field: 'overrides', raw: slug });

      return [];
    }

    return [id];
  });
}

/** Conditions the entry grants whatever the situation: Foundry's implied conditions, now granted by content id. */
function impliedConditions(rules: ReadonlyArray<RuleElement>, references: EntryReferences): Array<ContentId> {
  return rules.flatMap((rule) =>
    rule.key === RuleElementKey.GrantItem &&
    rule.predicate === undefined &&
    typeof rule.item === 'string' &&
    references.kinds.get(rule.item) === ContentKind.Condition
      ? [rule.item]
      : [],
  );
}

/** The condition's data, unparsed; undefined when its `system` is not shaped as a condition's. */
export function conditionData({ document, envelope, references, log }: KindInput): object | undefined {
  const system = FoundryConditionSystem.safeParse(document.system);

  if (!system.success) {
    report(log, { reason: KindDataGapReason.InvalidData, field: '', raw: z.prettifyError(system.error) });

    return undefined;
  }

  const { value, group, overrides } = system.data;
  const known = groupOf(group, log);
  reportRecovery(system.data.description?.value, log);

  return {
    valued: value.isValued,
    ...present({ group: known }),
    overrides: overridesOf(overrides, references, log),
    implies: impliedConditions(envelope.rules, references),
  };
}
