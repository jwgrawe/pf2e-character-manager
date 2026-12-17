import { isChoiceRef, RuleSlug } from '@pioneer/rules/rule-elements';
import type { ChoiceValue, GrantItemElement } from '@pioneer/rules/rule-elements';
import type { OriginHop } from '@pioneer/rules/sdk';
import { message } from '@pioneer/shared/kernel';

import type { EntryAt, EntryChoices } from './choices';
import type { GrantError } from './grant-entry';
import { GrantsMessage } from './messages';

/**
 * What a `GrantItem`'s `choices` fix for the `ChoiceSet`s of the entry it grants: `answers` by flag, undefined while a
 * pick the grant reads is still to make; `errors` for a read of a flag no `ChoiceSet` of the granting entry has.
 */
export interface Preselection {
  readonly answers: ReadonlyMap<RuleSlug, ChoiceValue> | undefined;
  readonly errors: ReadonlyArray<GrantError>;
}

/**
 * The answers `element`, at `hop` on the entry at `at`, fixes: its listed values, and for `{ choice }` the pick of the
 * entry's own `ChoiceSet` of that flag, which the grant waits for.
 */
export function preselectedChoices(
  at: EntryAt,
  { element, hop }: { readonly element: GrantItemElement; readonly hop: OriginHop },
  choices: EntryChoices,
): Preselection {
  const answers = new Map<RuleSlug, ChoiceValue>();
  const errors: Array<GrantError> = [];
  let waiting = false;

  for (const [flag, answer] of Object.entries(element.choices ?? {})) {
    const pick = isChoiceRef(answer) ? choices.picks.get(answer.choice)?.value : answer;

    if (pick !== undefined) {
      answers.set(RuleSlug.parse(flag), pick);
    } else if (isChoiceRef(answer)) {
      waiting = true;

      if (!choices.flags.has(answer.choice)) {
        const error = message(GrantsMessage.UnknownChoice, { entry: at.entry.name, flag: answer.choice });
        errors.push({ error, hops: [...at.hops, hop] });
      }
    }
  }

  return { answers: waiting ? undefined : answers, errors };
}
