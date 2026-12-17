import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentId } from '@pioneer/rules/sdk';

import { NO_REFERENCES } from './entry-references';
import { translateRules } from './translate-rules';

const ENTRY = ContentId.parse('00000000-0000-5000-8000-000000000000');
const TITAN_ID = ContentId.parse('00000000-0000-5000-8000-000000000001');
const DIRTY_ID = ContentId.parse('00000000-0000-5000-8000-000000000002');
const TITAN = 'Compendium.pf2e.feats-srd.Item.Titan Wrestler';
const DIRTY = 'Compendium.pf2e.feats-srd.Item.Dirty Trick';

const CHOICE_SET = {
  choices: [
    { label: 'Athletics', value: { feat: TITAN, skill: 'athletics' } },
    { label: 'Thievery', value: { feat: DIRTY, skill: 'thievery' } },
  ],
  flag: 'choice',
  key: RuleElementKey.ChoiceSet,
};

const RANK = {
  key: 'ActiveEffectLike',
  mode: 'upgrade',
  path: 'system.skills.{item|flags.system.rulesSelections.choice.skill}.rank',
  value: 1,
};

const GRANT = { key: RuleElementKey.GrantItem, uuid: '{item|flags.system.rulesSelections.choice.feat}' };

const SLUGGED = {
  choices: [
    { label: 'Athletics', value: { feat: TITAN, slug: 'athletics' } },
    { label: 'Thievery', value: { feat: DIRTY, slug: 'thievery' } },
  ],
  flag: 'skill',
  key: RuleElementKey.ChoiceSet,
};

describe('a pick that carries the entry a grant gives', () => {
  const { rules, untranslated } = translateRules(ENTRY, [CHOICE_SET, RANK, GRANT], {
    lang: {},
    values: { item: 'Beast Seeker' },
    references: {
      ...NO_REFERENCES,
      byUuid: new Map([
        [TITAN, TITAN_ID],
        [DIRTY, DIRTY_ID],
      ]),
    },
  });

  test('is a plain pick of the field the other rules read', () => {
    expect(rules[0]).toMatchObject({
      flag: 'choice',
      rollOption: 'choice-skill',
      choices: [{ value: 'athletics' }, { value: 'thievery' }],
    });
  });

  test('is granted once for each choice, switched on by the pick', () => {
    expect(untranslated).toEqual([]);
    expect(rules.slice(1)).toMatchObject([
      { key: 'Proficiency', rank: 'trained', selector: { choice: 'choice', prefix: 'skill' } },
      { key: 'GrantItem', item: TITAN_ID, predicate: ['choice-skill:athletics'] },
      { key: 'GrantItem', item: DIRTY_ID, predicate: ['choice-skill:thievery'] },
    ]);
  });
});

describe('a pick that only a grant reads', () => {
  test('is a plain pick of the one other field the choices have', () => {
    const { rules, untranslated } = translateRules(
      ENTRY,
      [SLUGGED, { key: RuleElementKey.GrantItem, uuid: '{item|flags.system.rulesSelections.skill.feat}' }],
      {
        lang: {},
        values: { item: 'Anti-Thrune Saboteur' },
        references: {
          ...NO_REFERENCES,
          byUuid: new Map([
            [TITAN, TITAN_ID],
            [DIRTY, DIRTY_ID],
          ]),
        },
      },
    );

    expect(untranslated).toEqual([]);
    expect(rules).toMatchObject([
      { key: 'ChoiceSet', flag: 'skill', rollOption: 'skill-slug' },
      { key: 'GrantItem', item: TITAN_ID, predicate: ['skill-slug:athletics'] },
      { key: 'GrantItem', item: DIRTY_ID, predicate: ['skill-slug:thievery'] },
    ]);
  });
});

describe('a pick that is left as it was', () => {
  const references = {
    ...NO_REFERENCES,
    byUuid: new Map([
      [TITAN, TITAN_ID],
      [DIRTY, DIRTY_ID],
    ]),
  };

  test('when two choices keep the same slug, so the pick could not tell them apart', () => {
    const doubled = {
      ...CHOICE_SET,
      choices: CHOICE_SET.choices.map((choice) => ({ ...choice, value: { ...choice.value, skill: 'athletics' } })),
    };

    const context = { lang: {}, values: { item: 'X' }, references };
    const { rules } = translateRules(ENTRY, [doubled, RANK, GRANT], context);

    expect(rules.some((rule) => rule.key === 'ChoiceSet' && 'rollOption' in rule)).toBe(false);
  });

  test('a grant keeps its own predicate beside the pick', () => {
    const gated = { ...GRANT, predicate: ['class:fighter'] };
    const { rules } = translateRules(ENTRY, [CHOICE_SET, RANK, gated], { lang: {}, values: { item: 'X' }, references });

    expect(rules.filter((rule) => rule.key === 'GrantItem')).toMatchObject([
      { predicate: ['class:fighter', 'choice-skill:athletics'] },
      { predicate: ['class:fighter', 'choice-skill:thievery'] },
    ]);
  });
});
