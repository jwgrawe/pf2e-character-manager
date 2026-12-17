import { describe, expect, test } from 'bun:test';

import { contentId, EntrySlug, PackId, RulesMessage } from '@pioneer/rules/core';
import type { JsonValue } from '@pioneer/rules/core';
import type { JsonObject } from '@pioneer/rules/core/testing';
import { fieldIssues, message, ValidationMessage } from '@pioneer/shared/kernel';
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
const prose = (text: string): Array<unknown> => [{ type: 'paragraph', content: [{ type: 'text', text }] }];

/** The fields every entry carries, before its kind and data. */
interface Envelope {
  readonly id: string;
  readonly pack: string;
  readonly slug: string;
  readonly name: string;
  readonly rarity: string;
  readonly traits: ReadonlyArray<string>;
  readonly sources: ReadonlyArray<unknown>;
  readonly description: ReadonlyArray<unknown>;
  readonly rules: ReadonlyArray<unknown>;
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

const offGuard = idOf('condition:off-guard');
const immobilized = idOf('condition:immobilized');

const grabbed = {
  ...entry('condition:grabbed', 'Grabbed'),
  kind: 'condition',
  rules: [
    { key: 'GrantItem', item: offGuard },
    { key: 'GrantItem', item: immobilized },
  ],
  data: { valued: false, overrides: [], implies: [offGuard, immobilized] },
};

const frightened = {
  ...entry('condition:frightened', 'Frightened'),
  kind: 'condition',
  rules: [{ key: 'FlatModifier', selectors: ['all'], type: 'status', value: -1 }],
  data: { valued: true, overrides: [], implies: [] },
};

const blinded = {
  ...entry('condition:blinded', 'Blinded'),
  kind: 'condition',
  data: { valued: false, group: 'senses', overrides: [idOf('condition:dazzled')], implies: [] },
};

const aidAction = {
  ...entry('action:aid', 'Aid'),
  kind: 'action',
  data: {
    cost: 'reaction',
    requirementsText: prose('The ally is willing to accept your aid, and you have prepared to help.'),
    trigger: prose('An ally is about to use an action that requires a skill check or attack roll.'),
  },
};

const raiseAShield = {
  ...entry('action:raise-a-shield', 'Raise a Shield'),
  kind: 'action',
  data: { cost: 'one', category: 'defensive', selfEffect: idOf('effect:effect-raise-a-shield') },
};

/** Raise a Shield with `data` merged over its own. */
const variable = (data: JsonObject): KindedEntry => ({ ...raiseAShield, data: { ...raiseAShield.data, ...data } });

const fire = { ...entry('damage-type:fire', 'Fire'), kind: 'damage-type', data: {} };

const darkvision = {
  ...entry('sense:darkvision', 'Darkvision'),
  kind: 'sense',
  data: { acuity: 'precise', unlimitedRange: true },
};

const draconic = { ...entry('language:draconic', 'Draconic'), kind: 'language', data: {} };
const freeArchetype = { ...entry('variant-rule:free-archetype', 'Free Archetype'), kind: 'variant-rule', data: {} };

const manipulate = {
  ...entry('trait:manipulate', 'Manipulate'),
  kind: 'trait',
  data: { appliesTo: ['action', 'feat'] },
};

describe('rules core kinds', () => {
  test.each([
    ['a condition that implies others', grabbed],
    ['a valued condition', frightened],
    ['a grouped condition that overrides another', blinded],
    ['a reaction', aidAction],
    ['an action with a self effect', raiseAShield],
    ['a damage type', fire],
    ['a sense', darkvision],
    ['a language', draconic],
    ['a variant rule', freeArchetype],
    ['a trait', manipulate],
  ])('accepts %s', (_name, value) => {
    expect(issues(value)).toStrictEqual([]);
  });

  test('a condition grants every condition it implies', () => {
    const ungranted = { ...grabbed, rules: [grabbed.rules[0]] };

    expect(issues(ungranted)).toStrictEqual([
      { path: ['data', 'implies', 1], message: message(RulesMessage.ConditionImpliesWithoutGrant) },
    ]);
  });

  test('a grant from a choice does not count as an implied condition', () => {
    const fromChoice = { ...grabbed, rules: [{ key: 'GrantItem', item: { choice: 'condition' } }] };

    expect(found(fromChoice)).toStrictEqual([
      `data.implies.0 ${RulesMessage.ConditionImpliesWithoutGrant}`,
      `data.implies.1 ${RulesMessage.ConditionImpliesWithoutGrant}`,
    ]);
  });

  test('a grant behind a predicate does not apply an implied condition', () => {
    const [offGuardGrant, immobilizedGrant] = grabbed.rules;

    const sometimes = {
      ...grabbed,
      rules: [{ ...offGuardGrant, predicate: { nodes: ['self:action:grapple'], roots: [0] } }, immobilizedGrant],
    };

    expect(issues(sometimes)).toStrictEqual([
      { path: ['data', 'implies', 0], message: message(RulesMessage.ConditionImpliesWithoutGrant) },
    ]);
  });

  test('a trait lists each kind once', () => {
    expect(issues({ ...manipulate, data: { appliesTo: ['action', 'feat', 'action'] } })).toStrictEqual([
      { path: ['data', 'appliesTo', 2], message: message(RulesMessage.TraitDuplicateKind, { kind: 'action' }) },
    ]);
  });

  test('a reaction needs a trigger', () => {
    const { trigger: _trigger, ...untriggered } = aidAction.data;

    expect(issues({ ...aidAction, data: untriggered })).toStrictEqual([
      { path: ['data', 'trigger'], message: message(RulesMessage.ActionReactionTrigger) },
    ]);
    expect(issues({ ...aidAction, data: { ...untriggered, cost: 'free' } })).toStrictEqual([]);
  });

  test('a variable cost runs from a counted glyph to more actions, at most six', () => {
    const upToIssue = { path: ['data', 'upTo'], message: message(RulesMessage.ActionUpTo) };

    expect(issues(variable({ cost: 'one', upTo: 2 }))).toStrictEqual([]);
    expect(issues(variable({ cost: 'two', upTo: 6 }))).toStrictEqual([]);
    expect(issues(variable({ cost: 'two', upTo: 2 }))).toStrictEqual([upToIssue]);
    expect(issues(variable({ cost: 'free', upTo: 3 }))).toStrictEqual([upToIssue]);
    expect(issues(variable({ cost: undefined, upTo: 3 }))).toStrictEqual([upToIssue]);
    expect(found(variable({ cost: 'one', upTo: 7 }))).toStrictEqual([`data.upTo ${ValidationMessage.TooBig}`]);
  });

  test('checks action costs, categories and frequencies', () => {
    const invalid = {
      ...raiseAShield,
      data: { cost: 'four', category: 'social', frequency: { max: 0, per: 'PT1H' } },
    };

    expect(found(invalid)).toStrictEqual([
      `data.category ${ValidationMessage.InvalidValue}`,
      `data.cost ${ValidationMessage.InvalidValue}`,
      `data.frequency.max ${ValidationMessage.TooSmall}`,
      `data.frequency.per ${ValidationMessage.InvalidValue}`,
    ]);
  });

  test('checks condition, sense and trait fields', () => {
    expect(found({ ...blinded, data: { ...blinded.data, group: 'mood' } })).toStrictEqual([
      `data.group ${ValidationMessage.InvalidValue}`,
    ]);
    expect(found({ ...darkvision, data: { acuity: 'keen' } })).toStrictEqual([
      `data.acuity ${ValidationMessage.InvalidValue}`,
    ]);
    expect(found({ ...manipulate, data: { appliesTo: ['spellbook'] } })).toStrictEqual([
      `data.appliesTo.0 ${ValidationMessage.InvalidValue}`,
    ]);
  });

  test('needs a condition to say whether it is valued', () => {
    const { valued: _valued, ...unvalued } = frightened.data;

    expect(found({ ...frightened, data: unvalued })).toStrictEqual([`data.valued ${ValidationMessage.InvalidType}`]);
  });

  test('rejects data fields a kind does not have', () => {
    expect(found({ ...draconic, data: { speakers: 'dragons' } })).toStrictEqual([
      `data.speakers ${ValidationMessage.UnrecognizedKeys}`,
    ]);
    expect(found({ ...fire, data: { group: 'energy' } })).toStrictEqual([
      `data.group ${ValidationMessage.UnrecognizedKeys}`,
    ]);
    expect(found({ ...freeArchetype, data: { enabled: true } })).toStrictEqual([
      `data.enabled ${ValidationMessage.UnrecognizedKeys}`,
    ]);
  });
});
