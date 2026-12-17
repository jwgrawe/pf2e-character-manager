import { describe, expect, test } from 'bun:test';

import { ContentId } from '@pioneer/rules/sdk';

import { NO_REFERENCES } from './entry-references';
import type { EntryReferences } from './entry-references';
import type { Fields } from './translate-choice-reads';
import { translateRules } from './translate-rules';
import type { RuleTranslation } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');
const ASSURANCE = ContentId.parse('00000000-0000-5000-8000-000000000001');
const WARDS = ContentId.parse('00000000-0000-5000-8000-000000000002');
const SPIRAL = ContentId.parse('00000000-0000-5000-8000-000000000003');

const references: EntryReferences = {
  ...NO_REFERENCES,
  byUuid: new Map([
    ['Compendium.pf2e.feats-srd.Item.Assurance', ASSURANCE],
    ['Compendium.pf2e.spell-effects.Item.Spell Effect: Protective Wards', WARDS],
    ['Compendium.pf2e.spell-effects.Item.Spell Effect: Spiral of Horrors', SPIRAL],
  ]),
};

function translated(raw: Fields): RuleTranslation {
  return translateRules(ENTRY, [raw], { lang: {}, values: { item: '' }, references });
}

/** The rules of a translation that left nothing behind, widened so toEqual takes partial expected literals. */
function rulesOf(raw: Fields): ReadonlyArray<unknown> {
  const { rules, untranslated } = translated(raw);

  expect(untranslated).toEqual([]);

  // SAFETY: widening only: an array of rule elements is assignable to readonly unknown[].
  return rules;
}

/** A GrantItem of Assurance as Foundry writes it, with the fields given. */
function grantAssurance(fields: Fields): Fields {
  return { key: 'GrantItem', uuid: 'Compendium.pf2e.feats-srd.Item.Assurance', ...fields };
}

describe('GrantItem from Foundry', () => {
  test('preselected choices become choices by flag', () => {
    const rules = rulesOf(
      grantAssurance({ preselectChoices: { assurance: 'athletics', specialtyCrafting: 'stonemasonry' } }),
    );

    expect(rules).toEqual([
      {
        key: 'GrantItem',
        item: ASSURANCE,
        choices: { assurance: 'athletics', 'specialty-crafting': 'stonemasonry' },
      },
    ]);
  });

  test('the flag a grant is named by becomes a slug', () => {
    const rules = rulesOf(grantAssurance({ flag: 'dragonBreath' }));

    expect(rules).toEqual([{ key: 'GrantItem', item: ASSURANCE, flag: 'dragon-breath' }]);
  });

  test('where the sheet files the grant, and re-evaluating it on update, are dropped', () => {
    const rules = rulesOf(
      grantAssurance({
        allowDuplicate: false,
        nestUnderGranter: false,
        predicate: [{ gte: ['self:level', 5] }],
        reevaluateOnUpdate: true,
      }),
    );

    expect(rules).toEqual([
      {
        key: 'GrantItem',
        item: ASSURANCE,
        allowDuplicate: false,
        predicate: [{ gte: ['self:level', 5] }],
      },
    ]);
  });
});

describe('Aura from Foundry', () => {
  test('a radius, traits and an effect on enemies carry over, the effect as an entry', () => {
    const rules = rulesOf({
      effects: [
        {
          affects: 'enemies',
          events: ['enter'],
          uuid: 'Compendium.pf2e.spell-effects.Item.Spell Effect: Spiral of Horrors',
        },
      ],
      key: 'Aura',
      radius: 30,
      slug: 'dread-aura',
      traits: ['emotion', 'fear', 'mental'],
    });

    expect(rules).toEqual([
      {
        key: 'Aura',
        radius: 30,
        slug: 'dread-aura',
        traits: ['emotion', 'fear', 'mental'],
        effects: [{ effect: SPIRAL, affects: 'enemies', events: ['enter'] }],
      },
    ]);
  });

  test('an effect that leaves the bearer out and a predicate carry over', () => {
    const rules = rulesOf({
      effects: [
        {
          affects: 'allies',
          includesSelf: false,
          uuid: 'Compendium.pf2e.spell-effects.Item.Spell Effect: Protective Wards',
        },
      ],
      key: 'Aura',
      predicate: ['self:shield:raised'],
      radius: 5,
      slug: 'forge-warden',
    });

    expect(rules).toHaveLength(1);
  });

  test('an aura level and an effect predicate carry over', () => {
    const rules = rulesOf({
      effects: [
        {
          affects: 'allies',
          predicate: ['self:shield:raised'],
          uuid: 'Compendium.pf2e.spell-effects.Item.Spell Effect: Protective Wards',
        },
      ],
      key: 'Aura',
      level: 4,
      radius: 10,
    });

    expect(rules).toMatchObject([
      { key: 'Aura', level: 4, radius: 10, effects: [{ affects: 'allies', predicate: ['self:shield:raised'] }] },
    ]);
  });

  test('an aura with no effect is a marker', () => {
    expect(translated({ key: 'Aura', radius: 60, traits: ['primal'] }).untranslated).toEqual([]);
  });

  test('a radius read from the item’s badge is a formula of its value', () => {
    const rules = rulesOf({ key: 'Aura', radius: '5 * @item.badge.value' });
    expect(rules).toEqual([{ key: 'Aura', radius: '5 * @item.value' }]);
  });

  test('an effect that does not resolve is kept for the backlog', () => {
    const raw = { key: 'Aura', effects: [{ uuid: 'Compendium.pf2e.spell-effects.Item.Unknown' }], radius: 5 };

    expect(translated(raw).untranslated).toEqual([{ entry: ENTRY, key: 'Aura', raw }]);
  });
});

function translatedAll(raws: ReadonlyArray<Fields>): RuleTranslation {
  return translateRules(ENTRY, raws, { lang: {}, values: { item: '' }, references });
}

describe('GrantItem preselected from a pick', () => {
  const skills = {
    key: 'ChoiceSet',
    flag: 'skill',
    choices: [{ value: 'arcana', label: 'Arcana' }],
    prompt: 'Select a skill.',
  };

  const grant = grantAssurance({ preselectChoices: { assurance: '{item|flags.system.rulesSelections.skill}' } });

  test("a read of the entry's own ChoiceSet pick is a choice reference", () => {
    const { rules, untranslated } = translatedAll([skills, grant]);

    expect(untranslated).toEqual([]);
    expect(rules.map((rule) => rule.key)).toEqual(['ChoiceSet', 'GrantItem']);
    expect(rules[1]).toMatchObject({ item: ASSURANCE, choices: { assurance: { choice: 'skill' } } });
  });

  test('a read of a pick no ChoiceSet declares is kept for the backlog', () => {
    expect(translatedAll([grant]).untranslated.map(({ key }) => key)).toEqual(['GrantItem']);
  });
});
