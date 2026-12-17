import { describe, expect, test } from 'bun:test';

import { ChoiceValue } from '@pioneer/rules/rule-elements';
import type { SlotKey } from '@pioneer/rules/sdk';

import type { GrantEntry } from './grant-entry';
import { resolveGrants } from './resolve-grants';
import type { GrantResolution } from './resolve-grants';
import { entry, idOf, inputsOf, picked, picksOf, slotOf } from './testing/builders';

/** The answers a grant gives: a value, or the pick of the granting entry's `ChoiceSet`. */
type Answers = Readonly<Record<string, string | { readonly choice: string }>>;

/** A background asking for a skill, granting Assurance with its own skill `ChoiceSet` answered as `choices` says. */
function content(choices: Answers): ReadonlyArray<GrantEntry> {
  return [
    entry('scholar', [
      {
        key: 'ChoiceSet',
        flag: 'skill',
        choices: [
          { value: 'arcana', label: 'Arcana' },
          { value: 'nature', label: 'Nature' },
        ],
      },
      { key: 'GrantItem', item: idOf('assurance'), choices },
    ]),
    entry('assurance', [
      {
        key: 'ChoiceSet',
        flag: 'assurance',
        choices: [
          { value: 'arcana', label: 'Arcana' },
          { value: 'athletics', label: 'Athletics' },
          { value: 'nature', label: 'Nature' },
        ],
      },
    ]),
  ];
}

function resolve(choices: Answers, picks: ReadonlyArray<readonly [SlotKey, string]> = []): GrantResolution {
  return resolveGrants(inputsOf({ entries: content(choices), roots: [picked('scholar')], picks: picksOf(picks) }));
}

const SKILL = slotOf('scholar', 0);
const ASSURANCE = slotOf('assurance', 0);

describe('resolveGrants preselected choices', () => {
  test("a listed answer fills the granted entry's ChoiceSet, so it is not open", () => {
    const result = resolve({ assurance: 'athletics' }, [[SKILL, 'arcana']]);

    expect(result.open).toEqual([]);
    expect(result.errors).toEqual([]);
    expect(result.answered.find((slot) => slot.key === ASSURANCE)?.pick).toBe(ChoiceValue.parse('athletics'));
  });

  test('a pick of the granting entry fills it, once that pick is made', () => {
    const result = resolve({ assurance: { choice: 'skill' } }, [[SKILL, 'nature']]);

    expect(result.open).toEqual([]);
    expect(result.answered.find((slot) => slot.key === ASSURANCE)?.pick).toBe(ChoiceValue.parse('nature'));
  });

  test('the grant waits while the pick it reads is open', () => {
    const result = resolve({ assurance: { choice: 'skill' } });

    expect(result.items.map((item) => String(item.entry.name))).toEqual(['scholar']);
    expect(result.open.map((slot) => slot.key)).toEqual([SKILL]);
  });

  test('a pick no ChoiceSet of the granting entry declares is an error', () => {
    const result = resolve({ assurance: { choice: 'nothing' } });

    expect(result.errors).toHaveLength(1);
  });

  test('an answer the granted entry does not offer leaves its slot open, with an error', () => {
    const result = resolve({ assurance: 'religion' }, [[SKILL, 'arcana']]);

    expect(result.errors).toHaveLength(1);
    expect(result.open.map((slot) => slot.key)).toEqual([ASSURANCE]);
  });
});
