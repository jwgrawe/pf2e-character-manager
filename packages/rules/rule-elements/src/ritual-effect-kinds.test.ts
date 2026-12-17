import { describe, expect, test } from 'bun:test';

import { contentId, EntrySlug, PackId, RulesMessage } from '@pioneer/rules/core';
import type { JsonValue } from '@pioneer/rules/core';
import type { JsonObject, JsonValue as FixtureJson } from '@pioneer/rules/core/testing';
import { fieldIssues, ValidationMessage } from '@pioneer/shared/kernel';
import type { FieldIssue } from '@pioneer/shared/kernel';

import { ContentEntry } from './typed-content-entry';

function issues(value: JsonValue): ReadonlyArray<FieldIssue> {
  const result = ContentEntry.safeParse(value);

  return result.success ? [] : fieldIssues(result.error.issues);
}

/** Each issue as `<path> <message key>`, sorted. */
function found(value: JsonValue): ReadonlyArray<string> {
  return issues(value)
    .map((issue) => `${issue.path.join('.')} ${issue.message.key}`)
    .toSorted();
}

const PACK = 'player-core';
const idOf = (slug: string): string => contentId(PackId.parse(PACK), EntrySlug.parse(slug));
const prose = (text: string): Array<FixtureJson> => [{ type: 'paragraph', content: [{ type: 'text', text }] }];

/** The fields every entry carries, before its kind and data. */
interface Envelope {
  readonly id: string;
  readonly pack: string;
  readonly slug: string;
  readonly name: string;
  readonly rarity: string;
  readonly traits: ReadonlyArray<string>;
  readonly sources: ReadonlyArray<FixtureJson>;
  readonly description: ReadonlyArray<FixtureJson>;
  readonly rules: ReadonlyArray<FixtureJson>;
}

/** An entry with its kind and data. */
interface KindedEntry extends Envelope {
  readonly kind: string;
  readonly data: JsonObject;
}

/** The envelope of a Player Core entry, without its kind and data. */
function entry(slug: string, name: string): Envelope {
  return {
    id: idOf(slug),
    pack: PACK,
    slug,
    name,
    rarity: 'common',
    traits: [],
    sources: [{ kind: 'book', book: 'player-core', page: 42 }],
    description: prose(name),
    rules: [],
  };
}

/* Foundry pf2e's Player Core entries, in Pioneer's words. */

const consecrate = {
  ...entry('ritual:consecrate', 'Consecrate'),
  kind: 'ritual',
  rarity: 'uncommon',
  traits: ['consecration'],
  data: {
    rank: 2,
    time: { type: 'time', count: 3, unit: 'day' },
    cost: prose('rare incense and offerings worth a total value of 20 gp × the spell rank'),
    range: { type: 'feet', feet: 40 },
    area: { shape: 'burst', size: 40 },
    duration: { type: 'time', count: 1, unit: 'year' },
    primary: { skills: ['skill:religion'] },
    secondary: { checks: [{ skills: ['skill:crafting'] }, { skills: ['skill:performance'] }], casters: 2 },
  },
};

const arcane = {
  ...entry('spellcasting-tradition:arcane', 'Arcane'),
  kind: 'spellcasting-tradition',
  data: { skill: 'skill:arcana' },
};

const heroism = {
  ...entry('effect:spell-effect-heroism', 'Spell Effect: Heroism'),
  kind: 'effect',
  level: 3,
  rules: [
    {
      key: 'FlatModifier',
      selectors: ['attack-roll', 'saving-throw', 'skill-check', 'perception'],
      type: 'status',
      value: 'ternary(gte(@item.level, 9), 3, ternary(gte(@item.level, 6), 2, 1))',
    },
  ],
  data: { category: 'spell', duration: { type: 'time', count: 10, unit: 'minute', expiry: 'turn-start' } },
};

const RANKED = [
  { skill: 'skill:arcana', proficiency: 'master' },
  { skill: 'skill:religion', proficiency: 'expert' },
];

/** Consecrate with a primary check of exactly `skills`. */
function withSkills(skills: ReadonlyArray<string>): KindedEntry {
  return { ...consecrate, data: { ...consecrate.data, primary: { skills } } };
}

/** Consecrate with a primary check of Arcana and Religion, as `check` says. */
function withRanks(check: JsonObject): KindedEntry {
  return {
    ...consecrate,
    data: { ...consecrate.data, primary: { skills: ['skill:arcana', 'skill:religion'], ...check } },
  };
}

describe('ritual, tradition and effect kinds', () => {
  test.each([
    ['a ritual', consecrate],
    ['a spellcasting tradition', arcane],
    ['an effect', heroism],
    [
      'an effect with a counter',
      {
        ...heroism,
        data: {
          category: 'other',
          duration: { type: 'encounter' },
          badge: { type: 'counter', value: 1, min: 1, max: 3, labels: ['One', 'Two', 'Three'] },
        },
      },
    ],
  ])('accepts %s', (_name, value) => {
    expect(issues(value)).toStrictEqual([]);
  });

  test('ritual checks and a tradition’s skill are skill selectors', () => {
    const ritual = {
      ...consecrate,
      data: { ...consecrate.data, primary: { skills: ['skill:religion', 'religion'], proficiency: 'expert' } },
    };

    expect(found(ritual)).toStrictEqual([`data.primary.skills.1 ${RulesMessage.SkillSelector}`]);
    expect(found({ ...arcane, data: { skill: 'perception' } })).toStrictEqual([
      `data.skill ${RulesMessage.SkillSelector}`,
    ]);
  });

  test('a check lists up to five skills (Purify Tanglebriar), and no more', () => {
    const skills = ['arcana', 'nature', 'religion', 'survival', 'lore:tanglebriar'].map((each) => `skill:${each}`);

    expect(issues(withSkills(skills))).toStrictEqual([]);
    expect(found(withSkills([...skills, 'skill:occultism'])).map((each) => each.split(' ')[0])).toStrictEqual([
      'data.primary',
    ]);
  });

  test('a check with a rank for each skill names every skill once and has no single proficiency', () => {
    const [arcana, religion] = RANKED;
    const nature = { skill: 'skill:nature', proficiency: 'expert' };
    const rejected = [`data.primary.ranked ${RulesMessage.RitualRanked}`];

    expect(found(withRanks({ ranked: RANKED }))).toStrictEqual([]);
    expect(found(withRanks({ ranked: [arcana] }))).toStrictEqual(rejected);
    expect(found(withRanks({ ranked: [arcana, arcana] }))).toStrictEqual(rejected);
    expect(found(withRanks({ ranked: [arcana, nature] }))).toStrictEqual(rejected);
    expect(found(withRanks({ ranked: [arcana, religion], proficiency: 'expert' }))).toStrictEqual(rejected);
  });

  test('a counter badge starts between its bounds', () => {
    const outside = {
      ...heroism,
      data: { ...heroism.data, badge: { type: 'counter', value: 4, min: 1, max: 3 } },
    };

    expect(found(outside)).toStrictEqual([`data.badge.value ${RulesMessage.EffectBadgeRange}`]);
    const below = { ...heroism, data: { ...heroism.data, badge: { type: 'counter', value: 0, min: 1, max: 3 } } };
    expect(found(below)).toStrictEqual([`data.badge.value ${RulesMessage.EffectBadgeRange}`]);
  });

  test('rejects data fields a kind does not have', () => {
    expect(found({ ...consecrate, data: { ...consecrate.data, traditions: [] } })).toStrictEqual([
      `data.traditions ${ValidationMessage.UnrecognizedKeys}`,
    ]);
    expect(found({ ...heroism, data: { ...heroism.data, tokenIcon: { show: true } } })).toStrictEqual([
      `data.tokenIcon ${ValidationMessage.UnrecognizedKeys}`,
    ]);
  });
});
