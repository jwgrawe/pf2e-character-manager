import { describe, expect, test } from 'bun:test';

import { evaluatePredicate, PredicateFacts, Truth } from '@pioneer/rules/predicate';
import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { Predicate } from '@pioneer/rules/sdk';
import { ContentId, ContentKind, RollOption } from '@pioneer/rules/sdk';
import * as z from 'zod';

import { coreNamespaces } from './testing/fighter';
import { packEntries } from './testing/pack-entries';

/** An effect a form is offered with a predicate. */
const Conditional = z.strictObject({ effect: ContentId, predicate: z.custom<Predicate>(Array.isArray) });

/** Mwangi Expanse's Change Shape action, which the kitsune ancestry feature grants. */
const CHANGE_FORM = ContentId.parse('e114f41a-9129-5b91-b7d2-f88e152b9c0c');

/** The Ancestry Guide's hand-written kitsune form. */
const KITSUNE_FORM = ContentId.parse('957551d2-bd91-56eb-a759-5ed56187dd90');

/** The forms Change Shape offers a character with `options`, as the entry ids of their effects. */
async function formsFor(options: ReadonlyArray<string>): Promise<ReadonlyArray<ContentId>> {
  const file = await packEntries('mwangi-expanse', 'action');

  const action = file.find((entry) => entry.kind === ContentKind.Action && entry.slug === 'action:change-shape');

  const facts = new PredicateFacts(
    options.map((option) => RollOption.parse(option)),
    coreNamespaces(),
  );

  const effects = (action?.kind === ContentKind.Action ? action.data.effects : undefined) ?? [];

  return effects.flatMap((listed) => {
    const conditional = Conditional.safeParse(listed);

    return conditional.success && evaluatePredicate(conditional.data.predicate, facts) === Truth.True
      ? [conditional.data.effect]
      : [];
  });
}

/** The items the kitsune Change Shape ancestry feature grants. */
async function grantedByFeature(): Promise<ReadonlyArray<unknown>> {
  const file = await packEntries('ancestry-guide', 'ancestry-feature');

  const feature = file.find(
    (entry) => entry.kind === ContentKind.AncestryFeature && entry.slug === 'ancestry-feature:change-shape',
  );

  return (feature?.rules ?? []).filter((rule) => rule.key === RuleElementKey.GrantItem).map((rule) => rule.item);
}

describe('Ancestry Guide: kitsune Change Shape', () => {
  test('the kitsune ancestry feature grants the Change Shape action', async () => {
    expect(await grantedByFeature()).toStrictEqual([CHANGE_FORM]);
  });

  test('a kitsune can take the kitsune form', async () => {
    expect(await formsFor(['ancestry:kitsune'])).toStrictEqual([KITSUNE_FORM]);
  });

  test('a character who is not a kitsune is offered no kitsune form', async () => {
    expect(await formsFor(['ancestry:human'])).toStrictEqual([]);
  });
});
