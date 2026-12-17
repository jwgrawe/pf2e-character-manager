import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId, ContentKind } from '@pioneer/rules/sdk';

import { NO_REFERENCES } from './entry-references';
import type { EntryReferences } from './entry-references';
import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');

function translated(raw: Fields, item = 'Align the Stars'): RuleTranslation {
  return translateRules(ENTRY, [raw], {
    lang: { PF2E: { Prompt: 'Pick one.', Yes: 'Yes', No: 'No' } },
    values: { item },
  });
}

/** The rules of a translation that left nothing behind. */
function rulesOf(raw: Fields): ReadonlyArray<unknown> {
  const { rules, untranslated } = translated(raw);

  expect(untranslated).toEqual([]);

  // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
  return rules;
}

/** The choices of the one rule a translation made, with nothing left behind. */
function choicesOf(raw: Fields): unknown {
  // SAFETY: the input is the rule under test, so the one rule is its translation.
  // The cast names only the field the test reads from that element.
  return (rulesOf(raw)[0] as { choices: unknown }).choices;
}

/** A ChoiceSet of the given fields, with a flag and a roll option of its own. */
function choiceSet(fields: Fields): Fields {
  return { flag: 'pick', key: RuleElementKey.ChoiceSet, rollOption: 'pick', ...fields };
}

/** A ChoiceSet that queries feats, with the given filter. */
function featQuery(flag: string, filter: ReadonlyArray<unknown>): Fields {
  return choiceSet({ choices: { filter, itemType: 'feat' }, flag, rollOption: flag });
}

const YES_NO = [
  { label: 'PF2E.Yes', value: 'yes' },
  { label: 'PF2E.No', value: 'no' },
];

describe('ChoiceSet from Foundry', () => {
  test('a camel-case flag is a slug, adjustName is dropped and the roll option stays', () => {
    const rules = rulesOf(
      choiceSet({
        adjustName: false,
        choices: YES_NO,
        flag: 'inizkarAlly',
        prompt: 'PF2E.Prompt',
        rollOption: 'inizkar-ally',
      }),
    );

    expect(rules).toEqual([
      {
        key: RuleElementKey.ChoiceSet,
        choices: [
          { label: 'Yes', value: 'yes' },
          { label: 'No', value: 'no' },
        ],
        flag: 'inizkar-ally',
        prompt: 'Pick one.',
        rollOption: 'inizkar-ally',
      },
    ]);
  });

  test('a ChoiceSet without a flag takes the slug of its item, as Foundry does', () => {
    const { rules } = translated({ choices: YES_NO, key: RuleElementKey.ChoiceSet, rollOption: 'inizkar-ally' });

    // SAFETY: the input is the rule under test, so rules[0] is its translation.
    expect((rules[0] as { flag: string }).flag).toBe('align-the-stars');
  });

  test('a number is a text value, an icon is dropped, and a choice predicate reads bare roll options', () => {
    const picked = choiceSet({
      choices: [
        { img: 'systems/pf2e/icons/one.webp', label: 'PF2E.Yes', value: 1, predicate: ['sheriffs-blessing'] },
        { label: 'PF2E.No', value: 2 },
      ],
    });

    expect(choicesOf(picked)).toEqual([
      { label: 'Yes', value: '1', predicate: ['option:sheriffs-blessing'] },
      { label: 'No', value: '2' },
    ]);
  });

  test('a choice gated on the level of its item reads item:level', () => {
    const gated = choiceSet({
      choices: [
        { label: 'PF2E.Yes', value: 'claw' },
        { label: 'PF2E.No', predicate: [{ gte: ['{item|level}', 4] }], value: 'wings' },
      ],
    });

    expect(choicesOf(gated)).toEqual([
      { label: 'Yes', value: 'claw' },
      { label: 'No', predicate: [{ gte: ['item:level', 4] }], value: 'wings' },
    ]);
  });

  test('allowNoSelection is optional, and a predicate on the parent level carries over', () => {
    const [rule] = rulesOf(
      choiceSet({
        allowNoSelection: true,
        choices: YES_NO,
        predicate: [{ gte: ['parent:level', 6] }],
        rollOption: 'untamed-shift',
      }),
    );

    expect(rule).toMatchObject({ optional: true, predicate: [{ gte: ['parent:level', 6] }] });
    expect(rule).not.toHaveProperty('allowNoSelection');
  });

  test('allowNoSelection false is the default and is dropped', () => {
    const [rule] = rulesOf(choiceSet({ allowNoSelection: false, choices: YES_NO }));

    expect(rule).not.toHaveProperty('optional');
  });

  test('a roll option may be a namespace of its own', () => {
    const [rule] = rulesOf(choiceSet({ choices: YES_NO, rollOption: 'kinetic-gate:initial' }));

    expect(rule).toMatchObject({ rollOption: 'kinetic-gate:initial' });
  });

  test('a query by item type is a query of that kind, its filter reading bare roll options', () => {
    const choices = choicesOf(featQuery('bonus-feat', ['item:category:skill', 'item:level:1', 'blessed']));

    expect(choices).toEqual({
      kind: ContentKind.Feat,
      filter: ['item:category:skill', 'item:level:1', 'option:blessed'],
    });
  });

  test('a query on class feature tags alone, filed as feats by Foundry, is a query of class features', () => {
    const choices = choicesOf(featQuery('eidolon', ['item:tag:summoner-eidolon']));

    expect(choices).toEqual({ kind: ContentKind.ClassFeature, filter: ['item:tag:summoner-eidolon'] });
  });

  test("a query's read of its granter's level is a read of the character's level", () => {
    const choices = choicesOf(
      featQuery('impulse-one', [{ lte: ['item:level', 'parent:granter:level'] }, 'item:trait:impulse']),
    );

    expect(choices).toEqual({
      kind: ContentKind.Feat,
      filter: [{ lte: ['item:level', 'self:level'] }, 'item:trait:impulse'],
    });
  });

  test('the skills config offers each skill', () => {
    // SAFETY: the choices of a config are a list of labelled values.
    const choices = choicesOf(choiceSet({ choices: { config: 'skills' } })) as Array<{ value: string; label: string }>;

    expect(choices).toHaveLength(16);
    expect(choices[0]).toEqual({ value: 'acrobatics', label: 'Acrobatics' });
  });

  test.each([
    ['an object value', { choices: [{ label: 'PF2E.Yes', value: { skill: 'arcana' } }] }],
    ['an unlabelled item pick', { choices: [{ value: 'Compendium.pf2e.feats-srd.Item.Assurance' }] }],
    ['another config', { choices: { config: 'damageTypes' } }],
    ['a query of the deity', { choices: { filter: ['item:type:deity'], itemType: 'deity' } }],
    ['slugs as values', { choices: { filter: ['item:level:1'], itemType: 'spell', slugsAsValues: true } }],
    ['allowedDrops', { choices: YES_NO, allowedDrops: { label: 'PF2E.Yes', predicate: ['item:type:armor'] } }],
    ['actorFlag', { choices: YES_NO, actorFlag: true }],
    ['a slug', { choices: YES_NO, slug: 'chosen' }],
  ])('%s has no Pioneer meaning yet, so the element is kept for the backlog', (_case, extra) => {
    const raw = { flag: 'pick', key: RuleElementKey.ChoiceSet, ...extra };

    expect(translated(raw).untranslated).toEqual([{ entry: ENTRY, key: RuleElementKey.ChoiceSet, raw }]);
  });
});

describe('ChoiceSet from Foundry: a pick nothing reads', () => {
  const PICK = { choices: YES_NO, flag: 'fighterSkill', key: RuleElementKey.ChoiceSet };

  test('without a roll option or an element reading it, it stays in the backlog with the rules that would', () => {
    const { rules, untranslated } = translated(PICK);

    expect(rules).toEqual([]);
    expect(untranslated).toEqual([{ entry: ENTRY, key: RuleElementKey.ChoiceSet, raw: PICK }]);
  });

  test('a grant of the pick reads it, so both are translated', () => {
    const grant = {
      key: RuleElementKey.GrantItem,
      uuid: '{item|flags.system.rulesSelections.fighterSkill}',
    };

    const { rules, untranslated } = translateRules(ENTRY, [PICK, grant], {
      lang: { PF2E: { Yes: 'Yes', No: 'No' } },
      values: { item: 'Fighter' },
    });

    expect(untranslated).toEqual([]);
    expect(rules.map(({ key }) => key)).toEqual([RuleElementKey.ChoiceSet, RuleElementKey.GrantItem]);
  });
});

describe('ChoiceSet from Foundry: choices that name entries by compendium UUID', () => {
  const SOULHEART = ContentId.parse('00000000-0000-5000-8000-000000000001');
  const SOULHEART_GREATER = ContentId.parse('00000000-0000-5000-8000-000000000002');

  const references: EntryReferences = {
    ...NO_REFERENCES,
    byUuid: new Map([
      ['Compendium.pf2e.equipment-srd.Item.Soulheart', SOULHEART],
      ['Compendium.pf2e.equipment-srd.Item.Soulheart (Greater)', SOULHEART_GREATER],
    ]),
  };

  const grant = { key: RuleElementKey.GrantItem, uuid: '{item|flags.system.rulesSelections.armor}' };

  function withReferences(choices: ReadonlyArray<object>): RuleTranslation {
    const pick = { choices, flag: 'armor', key: RuleElementKey.ChoiceSet };

    return translateRules(ENTRY, [pick, grant], { lang: {}, values: { item: 'Armor' }, references });
  }

  test('each choice is the entry it resolves to, labelled with the name in its UUID', () => {
    const { rules, untranslated } = withReferences([
      { value: 'Compendium.pf2e.equipment-srd.Item.Soulheart', predicate: ['parent:origin:item:slug:soulheart'] },
      { value: 'Compendium.pf2e.equipment-srd.Item.Soulheart (Greater)', label: 'Greater' },
    ]);

    expect(untranslated).toEqual([]);
    // SAFETY: the input is the rule under test, so rules[0] is its translation.
    // The cast names only the fields the test reads from that element.
    expect((rules[0] as { choices: unknown }).choices).toEqual([
      { value: SOULHEART, label: 'Soulheart', predicate: ['parent:origin:item:slug:soulheart'] },
      { value: SOULHEART_GREATER, label: 'Greater' },
    ]);
    // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
    // The wider type lets toEqual take the partial expected literals.
    expect(rules[1] as unknown).toEqual({ key: RuleElementKey.GrantItem, item: { choice: 'armor' } });
  });

  test('a UUID that does not resolve, or names a document by id, leaves the ChoiceSet in the backlog', () => {
    const unresolved = withReferences([{ value: 'Compendium.pf2e.equipment-srd.Item.Unknown Armor' }]);
    const byId = withReferences([{ value: 'Compendium.pf2e.equipment-srd.Item.AbCdEfGhIjKlMnOp' }]);

    expect(unresolved.rules).toEqual([]);
    expect(byId.rules).toEqual([]);
  });
});
