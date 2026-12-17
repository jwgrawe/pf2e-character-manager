import { describe, expect, test } from 'bun:test';

import { PredicateFacts } from '@pioneer/rules/predicate';
import { Selector } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES, PLAYER_CORE_PROFICIENCY_BONUS, predicateTable } from '@pioneer/rules/sdk/testing';
import type { JsonObject, RuleJson } from '@pioneer/rules/sdk/testing';

import { deriveStatistics } from './derive-statistics';
import { requiredSubstitution, rollEffectsSpent, RollEffectStatusKind } from './roll-effects';
import type { RollEffects } from './roll-effects';
import { ruleIdOf } from './rule-in-play';
import type { RuleId, RuleInPlay } from './rule-in-play';
import { StatisticInputsJson } from './statistic-inputs';
import { inPlay, statistic } from './testing';

const inputs = StatisticInputsJson.parse({
  level: 1,
  attributes: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  ranks: {},
});

const DEFINITIONS = [
  statistic('skill:athletics', '10', ['skill-check']),
  statistic('save:will', '10', ['saving-throw']),
  statistic('perception', '10'),
];

const FACTS = new PredicateFacts([], CORE_NAMESPACES);
const NONE: RollEffects = { rollTwice: [], degreeAdjustments: [], substitutions: [] };

const UNDEAD = ['target:trait:undead'];
const KNOWN_FALSE = ['self:effect:rage'];

function rollTwice(keep: string, selectors: ReadonlyArray<string>, predicate?: ReadonlyArray<string>): RuleJson {
  const element = { key: 'RollTwice', selectors, keep };

  return predicate === undefined ? element : { ...element, predicate: predicateTable(predicate) };
}

function adjustDegree(selectors: ReadonlyArray<string>, extra: JsonObject = {}): RuleJson {
  return { key: 'AdjustDegreeOfSuccess', selectors, adjustment: { all: 'one-degree-better' }, ...extra };
}

function substituteRoll(
  selectors: ReadonlyArray<string>,
  predicate?: ReadonlyArray<string>,
  extra: JsonObject = {},
): RuleJson {
  const element = { key: 'SubstituteRoll', selectors, slug: 'assured-knowledge', value: 10, ...extra };

  return predicate === undefined ? element : { ...element, predicate: predicateTable(predicate) };
}

/** The roll effects the statistic carries, or none when it carries none. */
function effectsOn(
  selector: string,
  rules: ReadonlyArray<RuleInPlay>,
  situation: ReadonlyArray<RuleId> = [],
): RollEffects {
  const content = { definitions: DEFINITIONS, proficiencyBonus: PLAYER_CORE_PROFICIENCY_BONUS };
  const derived = deriveStatistics(content, inputs, { rules, facts: FACTS, situation: new Set(situation) });
  const result = derived.get(Selector.parse(selector));

  if (result?.ok !== true) {
    throw new Error(`Expected ${selector} to derive`);
  }

  return result.rollEffects ?? NONE;
}

function kept(effects: RollEffects): ReadonlyArray<string> {
  return effects.rollTwice.map((line) => line.keep).toSorted();
}

function ids(effects: RollEffects): ReadonlyArray<RuleId> {
  return effects.degreeAdjustments.map((line) => line.id);
}

describe('roll effects on a statistic', () => {
  test('a statistic nothing reaches carries none', () => {
    const luck = inPlay(rollTwice('higher', ['skill:athletics']), 'luck');
    expect(effectsOn('perception', [luck])).toEqual(NONE);
  });

  test('a RollTwice that holds is applied, with the die kept', () => {
    const luck = inPlay(rollTwice('higher', ['skill:athletics']), 'luck');
    const [line] = effectsOn('skill:athletics', [luck]).rollTwice;
    expect(line?.id).toBe(ruleIdOf(luck));
    expect(line?.keep).toBe('higher');
    expect(line?.status).toEqual({ kind: RollEffectStatusKind.Applied });
  });

  test('fortune and misfortune that both reach it are both reported', () => {
    const luck = inPlay(rollTwice('higher', ['skill-check']), 'luck');
    const curse = inPlay(rollTwice('lower', ['skill:athletics']), 'curse');
    expect(kept(effectsOn('skill:athletics', [luck, curse]))).toEqual(['higher', 'lower']);
  });

  test('one that depends on the situation is conditional until the roll chooses it', () => {
    const luck = inPlay(rollTwice('higher', ['perception'], UNDEAD), 'luck');
    const [open] = effectsOn('perception', [luck]).rollTwice;
    const [chosen] = effectsOn('perception', [luck], [ruleIdOf(luck)]).rollTwice;
    expect(open?.status.kind).toBe(RollEffectStatusKind.Conditional);
    expect(chosen?.status.kind).toBe(RollEffectStatusKind.Applied);
  });

  test('one whose predicate is known to fail is left out', () => {
    const luck = inPlay(rollTwice('higher', ['perception'], KNOWN_FALSE), 'luck');
    expect(effectsOn('perception', [luck])).toEqual(NONE);
  });

  test('a degree adjustment reaches the statistics it targets', () => {
    const boost = inPlay(adjustDegree(['skill-check']), 'boost');
    const [line] = effectsOn('skill:athletics', [boost]).degreeAdjustments;
    expect(line?.adjustment).toEqual({ all: 'one-degree-better' });
  });

  test('checkType limits an adjustment to skill checks or to saves', () => {
    const skills = inPlay(adjustDegree(['all'], { checkType: 'skill' }), 'skills');
    const saves = inPlay(adjustDegree(['all'], { checkType: 'save' }), 'saves');
    const rules = [skills, saves];
    expect(ids(effectsOn('skill:athletics', rules))).toEqual([ruleIdOf(skills)]);
    expect(ids(effectsOn('save:will', rules))).toEqual([ruleIdOf(saves)]);
    expect(effectsOn('perception', rules)).toEqual(NONE);
  });

  test('a SubstituteRoll reaches the checks it targets and carries its result', () => {
    const assured = inPlay(substituteRoll(['skill-check']), 'assured');
    const [line] = effectsOn('skill:athletics', [assured]).substitutions;
    expect(line?.id).toBe(ruleIdOf(assured));
    expect(Number(line?.value)).toBe(10);
    expect(String(line?.slug)).toBe('assured-knowledge');
    expect(line?.status).toEqual({ kind: RollEffectStatusKind.Applied });
    expect(effectsOn('save:will', [assured])).toEqual(NONE);
    expect(effectsOn('perception', [assured])).toEqual(NONE);
  });

  test('a SubstituteRoll that depends on the situation is conditional until the roll chooses it', () => {
    const assured = inPlay(substituteRoll(['skill-check'], UNDEAD), 'assured');
    const [open] = effectsOn('skill:athletics', [assured]).substitutions;
    const [chosen] = effectsOn('skill:athletics', [assured], [ruleIdOf(assured)]).substitutions;
    expect(open?.status.kind).toBe(RollEffectStatusKind.Conditional);
    expect(chosen?.status.kind).toBe(RollEffectStatusKind.Applied);
  });

  test('a SubstituteRoll whose predicate is known to fail is left out', () => {
    const assured = inPlay(substituteRoll(['skill-check'], KNOWN_FALSE), 'assured');
    expect(effectsOn('skill:athletics', [assured])).toEqual(NONE);
  });

  test('required and misfortune substitutions carry both flags, plain ones neither', () => {
    const plain = inPlay(substituteRoll(['skill-check']), 'a');

    const forced = inPlay(
      substituteRoll(['skill-check'], undefined, { required: true, effectType: 'misfortune' }),
      'b',
    );

    const lines = effectsOn('skill:athletics', [plain, forced]).substitutions.map(({ id, required, effectType }) => ({
      id,
      required,
      effectType,
    }));

    expect(lines).toEqual([
      { id: ruleIdOf(plain), required: false, effectType: 'fortune' },
      { id: ruleIdOf(forced), required: true, effectType: 'misfortune' },
    ]);
  });

  test('a roll spends the entry behind the required substitution it made, and no others', () => {
    const shown = inPlay({ ...rollTwice('lower', ['skill-check']), endsAfterRoll: true }, 'shown');
    const offered = inPlay(substituteRoll(['skill-check'], undefined, { endsAfterRoll: true }), 'offered');
    const stays = inPlay(substituteRoll(['skill-check'], undefined, { required: true }), 'stays');

    const forced = inPlay(
      substituteRoll(['skill-check'], undefined, { required: true, endsAfterRoll: true, value: 12 }),
      'forced',
    );

    const spent = rollEffectsSpent(effectsOn('skill:athletics', [shown, offered, stays, forced]));

    expect([...spent]).toEqual([forced.origin.entry]);
  });

  test.each([
    { name: 'none required', rules: [{ value: 10 }], used: undefined },
    {
      name: 'the highest fortune',
      rules: [
        { value: 10, required: true },
        { value: 12, required: true },
      ],
      used: 12,
    },
    {
      name: 'the lowest misfortune',
      rules: [
        { value: 10, required: true, effectType: 'misfortune' },
        { value: 8, required: true, effectType: 'misfortune' },
      ],
      used: 8,
    },
    {
      name: 'fortune and misfortune cancel',
      rules: [
        { value: 12, required: true },
        { value: 8, required: true, effectType: 'misfortune' },
      ],
      used: undefined,
    },
  ])('requiredSubstitution picks $name', ({ rules, used }) => {
    const present = rules.map((extra, at) => inPlay(substituteRoll(['skill-check'], undefined, extra), `rule-${at}`));
    const line = requiredSubstitution(effectsOn('skill:athletics', present));

    expect(line === undefined ? undefined : Number(line.value)).toBe(used);
  });

  test('a required substitution that depends on the situation is not made until the roll chooses it', () => {
    const forced = inPlay(substituteRoll(['skill-check'], UNDEAD, { required: true }), 'forced');

    const open = requiredSubstitution(effectsOn('skill:athletics', [forced]));
    const chosen = requiredSubstitution(effectsOn('skill:athletics', [forced], [ruleIdOf(forced)]));

    expect(open).toBeUndefined();
    expect(Number(chosen?.value)).toBe(10);
  });

  test('substitutions are reported in id order', () => {
    const first = inPlay(substituteRoll(['skill-check']), 'a');
    const second = inPlay(substituteRoll(['skill:athletics']), 'b');
    const found = effectsOn('skill:athletics', [second, first]).substitutions.map((line) => line.id);
    expect(found).toEqual([ruleIdOf(first), ruleIdOf(second)].toSorted());
  });
});
