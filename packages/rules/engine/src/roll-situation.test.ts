import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { RollOption, Selector, Slug, Trait } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES, PLAYER_CORE_PROFICIENCY_BONUS, predicateTable } from '@pioneer/rules/sdk/testing';

import { LineStatusKind } from './breakdown';
import { deriveStatistics } from './derive-statistics';
import { rollSituation } from './roll-situation';
import { Delivery, ruleIdOf } from './rule-in-play';
import type { RollContext, RuleId, RuleInPlay } from './rule-in-play';
import { StatisticInputsJson } from './statistic-inputs';
import type { StatisticValue } from './statistic-result';
import { flatModifier, inPlay, statistic } from './testing';

const inputs = StatisticInputsJson.parse({
  level: 1,
  attributes: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  ranks: {},
});

const perception = statistic('perception', '10');

const AGAINST_UNDEAD = { predicate: { nodes: ['target:trait:undead'], roots: [0] } };
const IN_FOREST = { predicate: { nodes: ['terrain:forest'], roots: [0] } };
const KNOWN_FALSE = { predicate: { nodes: ['self:effect:rage'], roots: [0] } };

const vsUndead = inPlay({ ...flatModifier('circumstance', 1, ['perception']), ...AGAINST_UNDEAD }, 'bane');
const forest = inPlay({ ...flatModifier('status', 2, ['perception']), ...IN_FOREST }, 'ranger');
const raging = inPlay({ ...flatModifier('status', 2, ['perception']), ...KNOWN_FALSE }, 'rage');
const always = inPlay(flatModifier('item', 1, ['perception']), 'lenses');

interface Roll {
  readonly situation?: ReadonlyArray<RuleId>;
  readonly options?: ReadonlyArray<string>;
  readonly context?: RollContext;
}

function derivedFor(rules: ReadonlyArray<RuleInPlay>, { situation = [], options = [], context }: Roll): StatisticValue {
  const result = deriveStatistics(
    { definitions: [perception], proficiencyBonus: PLAYER_CORE_PROFICIENCY_BONUS },
    inputs,
    {
      rules,
      facts: new PredicateFacts(
        options.map((option) => RollOption.parse(option)),
        CORE_NAMESPACES,
      ),
      situation: new Set(situation),
      context,
    },
  ).get(Selector.parse('perception'));

  if (result?.ok !== true) {
    throw new Error('Expected perception to derive');
  }

  return result;
}

function derived(
  rules: ReadonlyArray<RuleInPlay>,
  situation: ReadonlyArray<RuleId> = [],
  options: ReadonlyArray<string> = [],
): StatisticValue {
  return derivedFor(rules, { situation, options });
}

/** A source with these traits. */
function against(...traits: ReadonlyArray<string>): RollContext {
  return { traits: traits.map((trait) => Trait.parse(trait)) };
}

/** The total as a plain number. */
function totalOf(value: StatisticValue): number {
  return Number(value.total);
}

describe('a situation chosen for a roll', () => {
  test('a conditional line does not count until its situation is chosen', () => {
    const waiting = derived([vsUndead, always]);
    const chosen = derived([vsUndead, always], [ruleIdOf(vsUndead)]);
    expect(totalOf(waiting)).toBe(11);
    expect(totalOf(chosen)).toBe(12);
  });

  test('a chosen line is applied, and the others stay conditional', () => {
    const value = derived([vsUndead, forest], [ruleIdOf(vsUndead)]);
    const statuses = new Map(value.lines.map(({ modifier, status }): [RuleId, string] => [modifier.id, status.kind]));
    expect(statuses.get(ruleIdOf(vsUndead))).toBe(LineStatusKind.Applied);
    expect(statuses.get(ruleIdOf(forest))).toBe(LineStatusKind.Conditional);
  });

  test('a chosen line still stacks: a better bonus of its type beats it', () => {
    const better = inPlay(flatModifier('circumstance', 3, ['perception']), 'flanking');
    const value = derived([vsUndead, better], [ruleIdOf(vsUndead)]);
    expect(totalOf(value)).toBe(13);
    const line = value.lines.find(({ modifier }) => modifier.id === ruleIdOf(vsUndead));
    expect(line?.status.kind).toBe(LineStatusKind.Suppressed);
  });

  test('a line whose predicate is known to be false stays inactive when chosen', () => {
    const value = derived([raging], [ruleIdOf(raging)], []);
    // `self:effect:rage` is a known namespace: absent means false, so there is no situation to claim.
    expect(totalOf(value)).toBe(10);
    expect(value.lines[0]?.status.kind).toBe(LineStatusKind.Inactive);
  });

  test('a chosen adjustment runs', () => {
    const double = inPlay(
      { key: 'AdjustModifier', selectors: ['perception'], mode: 'multiply', value: 2, ...IN_FOREST },
      'amplify',
    );

    const bane = [ruleIdOf(vsUndead)];
    const plain = derived([vsUndead, double], bane);
    const doubled = derived([vsUndead, double], [...bane, ruleIdOf(double)]);
    expect(totalOf(plain)).toBe(11);
    expect(totalOf(doubled)).toBe(12);
  });
});

describe('a roll made against a source', () => {
  const againstFear = inPlay(
    { ...flatModifier('status', 1, ['perception']), predicate: { nodes: ['option:fear'], roots: [0] } },
    'courage',
  );

  test('a line reading option:<trait> applies when the source has the trait', () => {
    const value = derivedFor([againstFear], { context: against('fear', 'mental') });
    expect(totalOf(value)).toBe(11);
    expect(value.lines[0]?.status.kind).toBe(LineStatusKind.Applied);
  });

  test('it stays conditional when the source lacks the trait', () => {
    const value = derivedFor([againstFear], { context: against('poison') });
    expect(totalOf(value)).toBe(10);
    expect(value.lines[0]?.status.kind).toBe(LineStatusKind.Conditional);
  });

  test('without a source it stays conditional as before', () => {
    expect(derived([againstFear]).lines[0]?.status.kind).toBe(LineStatusKind.Conditional);
  });

  test('a line the source settles is no longer offered to claim', () => {
    const value = derivedFor([againstFear], { context: against('fear') });
    expect(rollSituation(value).conditional).toStrictEqual([]);
  });
});

/** A line that applies to a perception check when `option` is present. */
const reading = (option: string): RuleInPlay =>
  inPlay(
    { ...flatModifier('status', 1, ['perception']), predicate: predicateTable([option]) },
    option.replace(':', '-'),
  );

describe('a roll made as a spellshape or a finisher', () => {
  const consecrate = reading('spellshape:consecrate-spell');
  const knowledge = reading('spellshape:knowledge-of-shapes');
  const perfect = reading('finisher:perfect');
  const confident = reading('finisher:confident');

  const statuses = (context: RollContext): ReadonlyArray<string> =>
    derivedFor([consecrate, knowledge, perfect, confident], { context }).lines.map(({ status }) => status.kind);

  const consecrated: RollContext = { traits: [], applied: [Slug.parse('consecrate-spell')] };
  const finishing: RollContext = { traits: [], finisher: Slug.parse('perfect') };

  test('a spellshape applied to the cast settles the line that reads it, and not the others', () => {
    expect(statuses(consecrated)).toStrictEqual([
      LineStatusKind.Applied,
      LineStatusKind.Conditional,
      LineStatusKind.Conditional,
      LineStatusKind.Conditional,
    ]);
  });

  test('a finisher of a kind settles the line that reads that kind, and not the others', () => {
    expect(statuses(finishing)).toStrictEqual([
      LineStatusKind.Conditional,
      LineStatusKind.Conditional,
      LineStatusKind.Applied,
      LineStatusKind.Conditional,
    ]);
  });

  test('spellshapes and a finisher together each settle their own line', () => {
    const both: RollContext = {
      traits: [],
      applied: [Slug.parse('consecrate-spell'), Slug.parse('knowledge-of-shapes')],
      finisher: Slug.parse('perfect'),
    };

    // The three status lines share a type, so only the best counts; none of them is left to claim.
    const kinds = statuses(both);
    expect(kinds.filter((kind) => kind === LineStatusKind.Conditional)).toHaveLength(1);
    expect(kinds).toContain(LineStatusKind.Applied);
  });

  test('with neither, every line stays conditional as before', () => {
    expect(new Set(statuses({ traits: [] }))).toStrictEqual(new Set([LineStatusKind.Conditional]));
  });
});

describe('a roll made against a kind of attack', () => {
  const againstMelee = inPlay(
    { ...flatModifier('status', 1, ['perception']), predicate: { nodes: ['option:melee'], roots: [0] } },
    'brace',
  );

  test('a line reading option:<delivery> applies when the source arrives that way', () => {
    const value = derivedFor([againstMelee], { context: { traits: [], delivery: [Delivery.Melee, Delivery.Attack] } });
    expect(totalOf(value)).toBe(11);
    expect(value.lines[0]?.status.kind).toBe(LineStatusKind.Applied);
  });

  test('it stays conditional when the source arrives another way', () => {
    const value = derivedFor([againstMelee], { context: { traits: [], delivery: [Delivery.Spell] } });
    expect(totalOf(value)).toBe(10);
    expect(value.lines[0]?.status.kind).toBe(LineStatusKind.Conditional);
  });
});

describe('rollSituation', () => {
  test('lists the conditional lines, and every option the lines read', () => {
    const situation = rollSituation(derived([vsUndead, forest, raging, always]));
    expect(situation.conditional.map(({ modifier }) => modifier.id)).toStrictEqual([
      ruleIdOf(forest),
      ruleIdOf(vsUndead),
    ]);
    const options: Array<string> = [...situation.options].toSorted();
    expect(options).toStrictEqual(['self:effect:rage', 'target:trait:undead', 'terrain:forest']);
  });

  test('leaves out a conditional line an applied one already beats', () => {
    const beaten = inPlay({ ...flatModifier('circumstance', 1, ['perception']), ...AGAINST_UNDEAD }, 'bane');
    const better = inPlay(flatModifier('circumstance', 2, ['perception']), 'flanking');
    expect(rollSituation(derived([beaten, better])).conditional).toStrictEqual([]);
  });

  test('reads the options of inactive lines too, so a toggle that turns one on is found', () => {
    const situation = rollSituation(derived([raging]));
    expect(situation.options.has(RollOption.parse('self:effect:rage'))).toBe(true);
  });
});
