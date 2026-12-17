import { describe, expect, test } from 'bun:test';

import { resolveGrants } from '@pioneer/rules/grants';
import type { GrantedItem } from '@pioneer/rules/grants';
import { inputsOf } from '@pioneer/rules/grants/testing';
import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ConditionValue, ContentId, OriginHopKind, slugName } from '@pioneer/rules/sdk';
import { assert, property, shuffledSubarray } from 'fast-check';

import { conditionGrantEntries as entries, conditions, idNamed } from './testing/condition-entries';
import type { ConditionEntry } from './testing/condition-entries';

const nameOf = new Map(conditions.map((each) => [each.id, String(slugName(each.slug))]));
const named = (id: ContentId): string => nameOf.get(id) ?? id;

/** The conditions in play when the character is put under `roots`, each with the items that brought it. */
function resolved(roots: ReadonlyArray<ContentId>): ReadonlyArray<GrantedItem> {
  const result = resolveGrants(
    inputsOf({
      entries,
      roots: roots.map((condition) => ({ entry: condition, hop: { kind: 'condition', condition } })),
    }),
  );

  return result.items;
}

const inPlay = (roots: ReadonlyArray<ContentId>): Array<string> =>
  resolved(roots)
    .map(({ entry }) => String(entry.slug))
    .toSorted();

/** The conditions a condition's `GrantItem` rules give. */
function grantedBy(each: ConditionEntry): Array<ContentId> {
  return each.rules.flatMap((rule) => {
    const item = rule.key === RuleElementKey.GrantItem ? ContentId.safeParse(rule.item) : undefined;

    return item?.success === true ? [item.data] : [];
  });
}

const IMPLYING = conditions.filter((each) => each.data.implies.length > 0);

/** The names of what each implying condition implies, by its name. */
const IMPLIED_NAMES = Object.fromEntries(
  IMPLYING.map((each) => [String(slugName(each.slug)), each.data.implies.map((id) => named(id)).toSorted()]),
);

/** The conditions whose `implies` and `GrantItem` rules name different conditions. */
const DRIFT = conditions
  .filter((each) => JSON.stringify([...each.data.implies].toSorted()) !== JSON.stringify(grantedBy(each).toSorted()))
  .map((each) => String(slugName(each.slug)));

describe('the conditions a condition implies', () => {
  test('are the conditions its rules grant, in both directions', () => {
    expect(DRIFT).toEqual([]);
  });

  test('are the ones Player Core names', () => {
    expect(IMPLIED_NAMES).toEqual({
      confused: ['off-guard'],
      dying: ['unconscious'],
      encumbered: ['clumsy'],
      grabbed: ['immobilized', 'off-guard'],
      paralyzed: ['off-guard'],
      prone: ['off-guard'],
      restrained: ['immobilized', 'off-guard'],
      unconscious: ['blinded', 'off-guard'],
    });
  });

  test.each(IMPLYING.map((each) => [String(slugName(each.slug)), each] as const))(
    '%s brings each of them into play, with its origin naming %s',
    (_name, parent) => {
      const items = resolved([parent.id]);

      for (const impliedId of parent.data.implies) {
        const item = items.find(({ entry }) => entry.id === impliedId);
        expect(item?.entry.id).toBe(impliedId);
        expect(item?.origin.hops.at(-1)).toMatchObject({ kind: OriginHopKind.Grant, by: parent.id });
      }
    },
  );

  test('encumbered brings clumsy at 1', () => {
    expect(resolved([idNamed('encumbered')]).find(({ entry }) => String(entry.slug) === 'clumsy')?.value).toBe(
      ConditionValue.parse(1),
    );
  });

  test('chain: dying brings unconscious, which brings blinded and off-guard', () => {
    expect(inPlay([idNamed('dying')])).toEqual(['blinded', 'dying', 'off-guard', 'unconscious']);
  });
});

describe('removing the condition that implied others', () => {
  test.each(IMPLYING.map((each) => [String(slugName(each.slug)), each] as const))(
    '%s leaves nothing it alone brought',
    (_name, parent) => {
      const bystander = idNamed('frightened');
      const brought = parent.data.implies.map((id) => named(id));

      const together = inPlay([parent.id, bystander]);

      expect(brought.filter((name) => together.includes(name))).toEqual(brought);
      expect(inPlay([bystander])).toEqual(['frightened']);
    },
  );

  test('an implied condition another source also grants stays', () => {
    expect(inPlay([idNamed('prone'), idNamed('paralyzed')])).toEqual(['off-guard', 'paralyzed', 'prone']);
    expect(inPlay([idNamed('prone')])).toEqual(['off-guard', 'prone']);
  });
});

describe('an overridden condition', () => {
  test('is hidden while its overrider is in play, and returns when it goes', () => {
    expect(inPlay([idNamed('dazzled'), idNamed('blinded')])).toEqual(['blinded']);
    expect(inPlay([idNamed('dazzled')])).toEqual(['dazzled']);
  });

  test('is hidden by an overrider that was implied, not chosen', () => {
    expect(inPlay([idNamed('dazzled'), idNamed('unconscious')])).toEqual(['blinded', 'off-guard', 'unconscious']);
  });

  test('restrained replaces grabbed', () => {
    expect(inPlay([idNamed('grabbed'), idNamed('restrained')])).toEqual(['immobilized', 'off-guard', 'restrained']);
  });
});

/** The conditions that end up on the character: `roots` and all they imply, less what another overrides. */
function closure(roots: ReadonlyArray<ContentId>): Array<string> {
  const byId = new Map(conditions.map((each) => [each.id, each]));
  const reached = new Set<ContentId>(roots);

  for (const id of reached) {
    for (const implied of byId.get(id)?.data.implies ?? []) {
      reached.add(implied);
    }
  }

  const overridden = new Set([...reached].flatMap((id) => byId.get(id)?.data.overrides ?? []));

  return [...reached]
    .values()
    .filter((id) => !overridden.has(id))
    .map((id) => named(id))
    .toArray()
    .toSorted();
}

describe('conditions together', () => {
  test('for any set of conditions, those in play are the closure over implies less overrides', () => {
    const ids = conditions.map((each) => each.id);
    assert(
      property(shuffledSubarray(ids), (roots) => {
        expect(inPlay(roots)).toEqual(closure(roots));
      }),
    );
  });
});
