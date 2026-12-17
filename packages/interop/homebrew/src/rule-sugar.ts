import { flattenPredicate } from '@pioneer/rules/core';
import type { JsonValue } from '@pioneer/rules/core';

/**
 * Shorthands a homebrew source may use for the rule elements authors write most, each compiled to the element it
 * stands for. Any rule with a `key` is a rule element as the engine reads it and passes through (its predicates still
 * get the friendlier spelling). A rule with neither a `key` nor one shorthand is an error.
 *
 * - `{ bonus: 1, to: save:will, type: status, when: [...], label: "..." }` is a `FlatModifier`. `type` is required
 *   (`status`, `circumstance`, `item`, `untyped`, ...): the author decides how it stacks. `to` is a selector or a list.
 * - `{ proficiency: skill:deception, rank: trained, when: [...] }` is a `Proficiency`; `rank` defaults to trained.
 * - `{ mode: gloam-mode, label: "...", choices: { mirror: Mirror Skin, sticky: Sticky Skin } }` is a toggle with one
 *   suboption per choice under `option:<mode>`, on by default, so the first choice is in force until the player picks
 *   another. Read a choice in a predicate as `option:gloam-mode:mirror`. While the toggle is on, the choices not in
 *   force read false (F2), with no namespace to declare; a predicate naming a choice the mode lacks is reported.
 *
 * On every rule, `when` is the predicate, and a predicate (here or anywhere inside a rule, such as a suboption's) may
 * be written as Foundry spells it: a list of statements, each an option or `{ or: [...] }`, `{ not: ... }`,
 * `{ gte: [option, n] }`. The compiler stores it as the table the pack format holds.
 */

/** A problem with one rule, as a path inside it and English text. */
export interface SugarProblem {
  readonly path: ReadonlyArray<string | number>;
  readonly message: string;
}

type JsonObject = { readonly [key: string]: JsonValue };

function isObject(value: JsonValue | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const SHORTHANDS = ['bonus', 'proficiency', 'mode'] as const;

/** Fields every shorthand takes besides its own. */
const COMMON = new Set(['when', 'label', 'predicate', 'priority', 'display']);

/** The `display` of a shorthand: its `label`, merged into any `display` given. */
function displayOf(rule: JsonObject): JsonObject | undefined {
  const label = rule['label'];
  const display = isObject(rule['display']) ? rule['display'] : {};

  return typeof label === 'string' ? { ...display, label } : isObject(rule['display']) ? display : undefined;
}

/** `element` with the common fields of `rule`: its predicate, priority and display. */
function withCommon(element: JsonObject, rule: JsonObject): JsonObject {
  const predicate = rule['when'] ?? rule['predicate'];
  const display = displayOf(rule);

  return {
    ...element,
    ...(predicate === undefined ? {} : { predicate }),
    ...(rule['priority'] === undefined ? {} : { priority: rule['priority'] }),
    ...(display === undefined ? {} : { display }),
  };
}

function unknownFields(rule: JsonObject, own: ReadonlyArray<string>): Array<SugarProblem> {
  return Object.keys(rule)
    .filter((key) => !COMMON.has(key) && !own.includes(key))
    .map((key) => ({ path: [key], message: `"${key}" is not a field of this shorthand (it takes ${own.join(', ')})` }));
}

function bonus(rule: JsonObject, problems: Array<SugarProblem>): JsonObject {
  problems.push(...unknownFields(rule, ['bonus', 'to', 'type']));
  const to = rule['to'];

  if (to === undefined) {
    problems.push({ path: ['to'], message: 'a bonus needs "to": the selector or selectors it applies to' });
  }

  if (rule['type'] === undefined) {
    problems.push({
      path: ['type'],
      message: 'a bonus needs a "type" (status, circumstance, item or untyped) so the sheet knows how it stacks',
    });
  }

  return withCommon(
    {
      key: 'FlatModifier',
      selectors: Array.isArray(to) ? to : [to ?? null],
      type: rule['type'] ?? null,
      value: rule['bonus'] ?? null,
    },
    rule,
  );
}

function proficiency(rule: JsonObject, problems: Array<SugarProblem>): JsonObject {
  problems.push(...unknownFields(rule, ['proficiency', 'rank']));

  return withCommon({ key: 'Proficiency', selector: rule['proficiency'] ?? null, rank: rule['rank'] ?? 'trained' }, rule);
}

const MODE_NAME = /^[a-z\d]+(?:-[a-z\d]+)*$/u;

function mode(rule: JsonObject, problems: Array<SugarProblem>): JsonObject {
  problems.push(...unknownFields(rule, ['mode', 'choices', 'on']));
  const name = rule['mode'];
  const choices = rule['choices'];

  if (typeof name !== 'string' || !MODE_NAME.test(name)) {
    problems.push({ path: ['mode'], message: 'a mode needs a name of lowercase words joined by hyphens: "gloam-mode"' });
  }

  const suboptions = isObject(choices)
    ? Object.entries(choices).map(([value, label]) => ({ value, label: typeof label === 'string' ? label : value }))
    : Array.isArray(choices)
      ? choices.map((value) => ({ value, label: value }))
      : [];

  if (suboptions.length === 0) {
    problems.push({ path: ['choices'], message: 'a mode needs "choices": the modes to pick from, by name' });
  }

  return withCommon(
    {
      key: 'RollOption',
      option: `option:${String(name)}`,
      toggleable: true,
      value: rule['on'] ?? true,
      suboptions,
    },
    rule,
  );
}

/**
 * `value` with every `predicate` written as statements turned into the stored table. A list that is not a predicate
 * is reported, not kept.
 */
function withPredicateTables(
  value: JsonValue,
  path: ReadonlyArray<string | number>,
  problems: Array<SugarProblem>,
): JsonValue {
  if (Array.isArray(value)) {
    return value.map((item, index) => withPredicateTables(item, [...path, index], problems));
  }

  if (!isObject(value)) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, child]): [string, JsonValue] => {
      if (key === 'predicate' && Array.isArray(child)) {
        const table = flattenPredicate(child);

        if (table === undefined) {
          problems.push({ path: [...path, key], message: 'is not a predicate: list options, or { or | and | not | gte ... }' });

          return [key, child];
        }

        return [key, table];
      }

      return [key, withPredicateTables(child, [...path, key], problems)];
    }),
  );
}

/** The rule element `rule` stands for, with predicates as tables, and what is wrong with it. */
export function expandRule(rule: JsonValue): { readonly element: JsonValue; readonly problems: ReadonlyArray<SugarProblem> } {
  const problems: Array<SugarProblem> = [];

  if (!isObject(rule)) {
    return { element: rule, problems: [{ path: [], message: 'a rule is an object: a rule element or a shorthand' }] };
  }

  const used = SHORTHANDS.filter((name) => name in rule);
  let element: JsonObject = rule;

  if ('key' in rule) {
    const { when, ...rest } = rule;
    element = when === undefined ? rule : { ...rest, predicate: when };
  } else if (used.length !== 1) {
    problems.push({
      path: [],
      message:
        used.length === 0
          ? `a rule needs a "key" (a rule element) or one shorthand: ${SHORTHANDS.join(', ')}`
          : `a rule may use one shorthand, not ${used.join(' and ')}`,
    });
  } else if (used[0] === 'bonus') {
    element = bonus(rule, problems);
  } else if (used[0] === 'proficiency') {
    element = proficiency(rule, problems);
  } else {
    element = mode(rule, problems);
  }

  return { element: withPredicateTables(element, [], problems), problems };
}
