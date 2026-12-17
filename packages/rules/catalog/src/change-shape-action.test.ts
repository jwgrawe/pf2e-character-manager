import { describe, expect, test } from 'bun:test';

import { evaluatePredicate, PredicateFacts, Truth } from '@pioneer/rules/predicate';
import { ContentId, ContentKind, RollOption, spellEffectId } from '@pioneer/rules/sdk';
import type { Predicate, SpellEffectEntry } from '@pioneer/rules/sdk';
import * as z from 'zod';

import { coreNamespaces } from './testing/fighter';
import { packEntries } from './testing/pack-entries';

/** An effect an action offers under a predicate. */
const Conditional = z.strictObject({ effect: ContentId, predicate: z.custom<Predicate>(Array.isArray) });

const WEREFORM = 'effect:effect-change-shape-werecreature';

/** The offer the action makes of the werecreature effect: the effect, and the predicate that offers it. */
interface Offer {
  readonly predicate: Predicate;
  readonly listed: boolean;
}

/** What Change Shape, the action Werecreature Dedication grants, lists for the werecreature effect. */
async function offerOfWerecreatureForm(): Promise<Offer> {
  const actions = await packEntries('mwangi-expanse', 'action');
  const effects = await packEntries('howl-of-the-wild', 'effect');
  const action = actions.find((entry) => entry.kind === ContentKind.Action && entry.slug === 'action:change-shape');
  const were = effects.find((entry) => entry.slug === WEREFORM);

  const listed: ReadonlyArray<SpellEffectEntry> =
    action?.kind === ContentKind.Action ? (action.data.effects ?? []) : [];

  const entry = listed.find((each) => spellEffectId(each) === were?.id);

  const conditional = Conditional.safeParse(entry);

  return { listed: entry !== undefined, predicate: conditional.success ? conditional.data.predicate : [] };
}

/** Whether `predicate` holds for a character with exactly the roll options `options`. */
function holds(predicate: Predicate, options: ReadonlyArray<string>): Truth {
  const facts = new PredicateFacts(
    options.map((option) => RollOption.parse(option)),
    coreNamespaces(),
  );

  return evaluatePredicate(predicate, facts);
}

describe('Change Shape, the action Werecreature Dedication grants', () => {
  test('lists the werecreature effect', async () => {
    const offer = await offerOfWerecreatureForm();
    expect(offer.listed).toBe(true);
  });

  test('offers it to a character with the dedication', async () => {
    const { predicate } = await offerOfWerecreatureForm();
    expect(holds(predicate, ['feat:werecreature-dedication'])).toBe(Truth.True);
  });

  test('does not offer it to a character without the dedication', async () => {
    const { predicate } = await offerOfWerecreatureForm();
    expect(holds(predicate, [])).not.toBe(Truth.True);
  });
});
