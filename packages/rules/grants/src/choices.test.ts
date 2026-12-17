import { describe, expect, test } from 'bun:test';

import { SummaryKind } from '@pioneer/rules/predicate';
import { ContentText, OriginHop, RollOption } from '@pioneer/rules/sdk';
import type { SlotKey } from '@pioneer/rules/sdk';
import type { JsonObject, RuleJson } from '@pioneer/rules/sdk/testing';
import { message } from '@pioneer/shared/kernel';

import type { GrantEntry, GrantRoot } from './grant-entry';
import { GrantsMessage } from './messages';
import { resolveGrants } from './resolve-grants';
import type { GrantResolution } from './resolve-grants';
import { entry, grantOf, idOf, inputsOf, picked, picksOf, slotOf } from './testing/builders';

/** The player's picks, the character's level and the roll options supplied. */
interface Situation {
  readonly picks?: ReadonlyArray<readonly [SlotKey, string]>;
  readonly level?: number;
  readonly situation?: ReadonlyArray<string>;
}

function resolve(
  entries: ReadonlyArray<GrantEntry>,
  roots: ReadonlyArray<GrantRoot>,
  { picks = [], level, situation }: Situation = {},
): GrantResolution {
  return resolveGrants(inputsOf({ entries, roots, level, situation, picks: picksOf(picks) }));
}

const chosen = (slot: string): OriginHop => OriginHop.parse({ kind: 'choice', slot });
const granted = (by: string, rule: number): OriginHop => OriginHop.parse({ kind: 'grant', by: idOf(by), rule });

const names = (items: ReadonlyArray<{ readonly entry: GrantEntry }>): Array<string> =>
  items.map((item) => item.entry.name);

/** A choice's option as JSON. */
interface ChoiceOptionJson {
  readonly value: string;
  readonly label: string;
}

const option = (slug: string, more: JsonObject = {}): ChoiceOptionJson => ({ value: idOf(slug), label: slug, ...more });
const grantChoice = (flag: string): RuleJson => ({ key: 'GrantItem', item: { choice: flag } });

/** A rogue picks a racket at rule 0, granted at rule 1; each racket grants a feature. */
const rogueContent = [
  entry('rogue', [
    { key: 'ChoiceSet', flag: 'racket', prompt: 'Rogue racket', choices: [option('thief'), option('ruffian')] },
    grantChoice('racket'),
  ]),
  entry('thief', [grantOf('thief-feature')]),
  entry('thief-feature'),
  entry('ruffian'),
];

const RACKET = slotOf('rogue', 0);

describe('resolveGrants choices', () => {
  test('reports an unanswered ChoiceSet as an open slot, and holds back its grant', () => {
    const result = resolve(rogueContent, [picked('rogue', 'class')]);
    expect(names(result.items)).toEqual(['rogue']);
    expect(result.errors).toEqual([]);
    expect(result.answered).toEqual([]);
    expect(result.open).toHaveLength(1);
    const [slot] = result.open;
    expect(slot?.key).toBe(RACKET);
    expect(String(slot?.flag)).toBe('racket');
    expect(slot?.prompt).toBe(ContentText.parse('Rogue racket'));
    expect(slot?.origin.hops).toEqual([chosen('class')]);
    expect(slot?.origin.entry).toBe(idOf('rogue'));
    expect(slot?.options.map((offered) => offered.value)).toEqual([idOf('thief'), idOf('ruffian')]);
  });

  test('grants the picked entry behind a choice hop, then a grant hop', () => {
    const result = resolve(rogueContent, [picked('rogue', 'class')], { picks: [[RACKET, idOf('thief')]] });
    expect(names(result.items)).toEqual(['rogue', 'thief', 'thief-feature']);
    expect(result.open).toEqual([]);
    expect(result.answered.map((slot) => slot.pick)).toEqual([idOf('thief')]);
    expect(result.items[1]?.origin.hops).toEqual([chosen('class'), chosen(RACKET), granted('rogue', 1)]);
    expect(result.items[2]?.origin.hops).toEqual([
      chosen('class'),
      chosen(RACKET),
      granted('rogue', 1),
      granted('thief', 0),
    ]);
  });

  test('keys a slot by its entry and rule, however the entry got there', () => {
    const content = [...rogueContent, entry('dedication', [grantOf('rogue')])];
    const direct = resolve(content, [picked('rogue', 'class')]);
    const granting = resolve(content, [picked('dedication', 'archetype')]);
    expect(granting.open.map((slot) => slot.key)).toEqual(direct.open.map((slot) => slot.key));
  });

  test('removing a pick drops everything granted through it, and reopens the slot', () => {
    const answered = resolve(rogueContent, [picked('rogue')], { picks: [[RACKET, idOf('thief')]] });
    const removed = resolve(rogueContent, [picked('rogue')]);
    expect(names(answered.items)).toEqual(['rogue', 'thief', 'thief-feature']);
    expect(names(removed.items)).toEqual(['rogue']);
    expect(removed.open.map((slot) => slot.key)).toEqual([RACKET]);
  });

  test('ignores a pick for a slot that is not on the character', () => {
    const result = resolve(rogueContent, [picked('rogue')], { picks: [[slotOf('wizard', 0), idOf('thief')]] });
    expect(names(result.items)).toEqual(['rogue']);
    expect(result.errors).toEqual([]);
  });

  test('leaves out options whose predicate fails, and offers unknown ones with when they hold', () => {
    const content = [
      entry('ranger', [
        {
          key: 'ChoiceSet',
          flag: 'edge',
          choices: [
            option('flurry'),
            option('outwit', { predicate: { nodes: [{ gte: ['self:level', 5] }], roots: [0] } }),
            option('precision', { predicate: { nodes: ['terrain:forest'], roots: [0] } }),
          ],
        },
      ]),
    ];

    const result = resolve(content, [picked('ranger')], { level: 1 });
    const offered = result.open.flatMap((slot) => slot.options);
    expect(offered.map((shown) => shown.value)).toEqual([idOf('flurry'), idOf('precision')]);
    expect(offered.map((shown) => shown.summary?.kind)).toEqual([undefined, SummaryKind.Phrase]);
  });

  test('accepts a pick of an option that is offered conditionally', () => {
    const content = [
      entry('ranger', [
        {
          key: 'ChoiceSet',
          flag: 'edge',
          choices: [option('precision', { predicate: { nodes: ['terrain:forest'], roots: [0] } })],
        },
        grantChoice('edge'),
      ]),
      entry('precision'),
    ];

    const result = resolve(content, [picked('ranger')], { picks: [[slotOf('ranger', 0), idOf('precision')]] });
    expect(names(result.items)).toEqual(['ranger', 'precision']);
  });

  test('reports a pick that is not on offer, naming the slot and value, and reopens the slot', () => {
    const result = resolve(rogueContent, [picked('rogue', 'class')], { picks: [[RACKET, idOf('scoundrel')]] });
    expect(names(result.items)).toEqual(['rogue']);
    expect(result.open.map((slot) => slot.key)).toEqual([RACKET]);
    expect(result.errors).toEqual([
      {
        error: message(GrantsMessage.PickNotOffered, { entry: 'rogue', value: idOf('scoundrel') }),
        hops: [chosen('class'), chosen(RACKET)],
      },
    ]);
  });

  test('reports a pick of a plain option that a GrantItem refers to', () => {
    const content = [
      entry('ranger', [
        { key: 'ChoiceSet', flag: 'terrain', choices: [{ value: 'forest', label: 'Forest' }] },
        grantChoice('terrain'),
      ]),
    ];

    const result = resolve(content, [picked('ranger')], { picks: [[slotOf('ranger', 0), 'forest']] });
    expect(names(result.items)).toEqual(['ranger']);
    expect(result.errors.map((failure) => failure.error)).toEqual([
      message(GrantsMessage.PickNotEntry, { flag: 'terrain', value: 'forest' }),
    ]);
    expect(result.errors[0]?.hops.slice(-2)).toEqual([chosen(slotOf('ranger', 0)), granted('ranger', 1)]);
  });

  test('reports a GrantItem whose choice no ChoiceSet on the entry names', () => {
    const result = resolve([entry('rogue', [grantChoice('racket')])], [picked('rogue', 'class')]);
    expect(result.errors).toEqual([
      {
        error: message(GrantsMessage.UnknownChoice, { entry: 'rogue', flag: 'racket' }),
        hops: [chosen('class'), granted('rogue', 0)],
      },
    ]);
  });

  test('turns a pick into a roll option under its rollOption', () => {
    const content = [
      entry('ranger', [
        {
          key: 'ChoiceSet',
          flag: 'terrain',
          rollOption: 'favored-terrain',
          choices: [
            { value: 'forest', label: 'Forest' },
            { value: 'swamp', label: 'Swamp' },
          ],
        },
      ]),
    ];

    const result = resolve(content, [picked('ranger')], { picks: [[slotOf('ranger', 0), 'forest']] });
    expect(result.rollOptions).toContain(RollOption.parse('favored-terrain:forest'));
    expect(result.errors).toEqual([]);
  });

  test('keeps a pick that its own rollOption rules out of the other options, as Specialty Crafting lists them', () => {
    const content = [
      entry('crafter', [
        {
          key: 'ChoiceSet',
          flag: 'specialty',
          rollOption: 'specialty-crafting',
          choices: [
            {
              value: 'alchemy',
              label: 'Alchemy',
              predicate: { nodes: ['specialty-crafting:alchemy', { not: 0 }], roots: [1] },
            },
            {
              value: 'pottery',
              label: 'Pottery',
              predicate: { nodes: ['specialty-crafting:pottery', { not: 0 }], roots: [1] },
            },
          ],
        },
      ]),
    ];

    const result = resolve(content, [picked('crafter')], { picks: [[slotOf('crafter', 0), 'alchemy']] });
    expect(result.errors).toEqual([]);
    expect(result.open).toEqual([]);
    expect(result.rollOptions).toContain(RollOption.parse('specialty-crafting:alchemy'));
  });

  test('opens no slot for a ChoiceSet whose predicate is not true, and its grant waits quietly', () => {
    const content = [
      entry('fighter', [
        {
          key: 'ChoiceSet',
          flag: 'style',
          predicate: { nodes: [{ gte: ['self:level', 2] }], roots: [0] },
          choices: [option('dual')],
        },
        grantChoice('style'),
      ]),
    ];

    const result = resolve(content, [picked('fighter')], { level: 1 });
    expect(result.open).toEqual([]);
    expect(result.errors).toEqual([]);
  });

  test('reports the slots of an entry granted again with allowDuplicate once, sharing its pick', () => {
    const content = [
      entry('fighter', [grantOf('rogue'), { ...grantOf('rogue'), allowDuplicate: true }]),
      ...rogueContent,
    ];

    const result = resolve(content, [picked('fighter')], { picks: [[RACKET, idOf('ruffian')]] });
    expect(result.answered.map((slot) => slot.key)).toEqual([RACKET]);
    expect(names(result.items)).toEqual(['fighter', 'rogue', 'ruffian', 'rogue']);
    expect(names(result.duplicates)).toEqual(['ruffian']);
  });
});

const offered = (result: GrantResolution): Array<string> =>
  result.open[0]?.options.map((each) => String(each.value)) ?? [];

const feature = (level: number): GrantEntry => ({
  ...entry('animal-feature', [
    {
      key: 'ChoiceSet',
      flag: 'animal-feature',
      rollOption: 'animal-feature',
      choices: [
        { value: 'claw', label: 'Claw' },
        { value: 'wings', label: 'Wings', predicate: { nodes: [{ gte: ['item:level', 4] }], roots: [0] } },
      ],
    },
  ]),
  rollOptions: [RollOption.parse(`level:${level}`)],
});

describe('resolveGrants choices gated on the level of their entry', () => {
  const FEATURE = slotOf('animal-feature', 0);

  test('offers a choice behind item:level only to an entry of that level', () => {
    const low = resolve([feature(3)], [picked('animal-feature')]);
    const high = resolve([feature(4)], [picked('animal-feature')]);

    expect(offered(low)).toEqual(['claw']);
    expect(offered(high)).toEqual(['claw', 'wings']);
  });

  test('sets the roll option of a pick the level allows, and refuses one it does not', () => {
    const allowed = resolve([feature(4)], [picked('animal-feature')], { picks: [[FEATURE, 'wings']] });
    const refused = resolve([feature(3)], [picked('animal-feature')], { picks: [[FEATURE, 'wings']] });

    expect(allowed.answered.map((slot) => String(slot.option))).toEqual(['animal-feature:wings']);
    expect(refused.answered).toEqual([]);
    expect(refused.errors).toHaveLength(1);
  });
});

const shift = (optional: boolean): GrantEntry =>
  entry('shift', [{ key: 'ChoiceSet', flag: 'shift', optional, choices: [option('claws')] }]);

describe('resolveGrants optional choices', () => {
  test('a slot says whether the player may leave it unanswered', () => {
    expect(resolve([shift(true)], [picked('shift')]).open.map((slot) => slot.optional)).toEqual([true]);
    expect(resolve([shift(false)], [picked('shift')]).open.map((slot) => slot.optional)).toEqual([false]);
  });
});
