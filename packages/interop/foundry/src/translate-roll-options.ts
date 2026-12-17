import { RuleElementKey } from '@pioneer/rules/rule-elements';

import type { Fields } from './translate-choice-reads';
import { withEphemeralCondition } from './translate-ephemeral-effect';
import {
  namespaced,
  selectorOf,
  withNamespacedOptions,
  withOwnRolls,
  withPersistentBleed,
} from './translate-modifiers';

/**
 * Foundry's `RollOption` in Pioneer's spelling (ADR-0008): the option it sets is in a namespace, a domain is a selector
 * in Pioneer's vocabulary, and fields that only steer where Foundry shows the toggle are dropped. What this cannot
 * carry over (`alwaysActive`, `disabledIf`, a `toggleable` that is not a flag, `count`, `requiresEquipped`) is left as it is, so the element fails and is kept for the backlog.
 */

/**
 * Fields that only place a toggle on Foundry's sheet or time its derivation, with no effect on the option it sets.
 * `alwaysActive` is not one: it keeps a toggle on with only its suboption changeable, which a toggle cannot say yet.
 */
const PLACEMENT_FIELDS: ReadonlySet<string> = new Set(['placement', 'phase']);

/** What Foundry writes in a suboption's label for the name of the item the suboption is on. */
const ITEM_NAME = '{item|name}';

function suboptionOf<Raw>(suboption: Raw, item: string): Raw | Fields {
  if (typeof suboption !== 'object' || suboption === null || !('label' in suboption)) {
    return suboption;
  }

  const { label } = suboption;

  return { ...suboption, label: label === ITEM_NAME ? item : label };
}

/** A predicate statement with each `<option>:<tail>` of one of `options` under the `option` namespace, as the toggle sets it. */
function suboptionStatement(statement: unknown, options: ReadonlySet<string>): unknown {
  if (typeof statement === 'string') {
    const [head] = statement.split(':');

    return head !== undefined && head !== statement && options.has(head)
      ? namespaced(`option:${statement}`)
      : statement;
  }

  if (typeof statement !== 'object' || statement === null || Array.isArray(statement)) {
    return statement;
  }

  return Object.fromEntries(
    Object.entries(statement).map(([operator, operand]) => [
      operator,
      Array.isArray(operand)
        ? operand.map((each: unknown) => suboptionStatement(each, options))
        : suboptionStatement(operand, options),
    ]),
  );
}

/** `value` with every `predicate` list in it (a suboption's too) read by `suboptionStatement`. */
function suboptionPredicates(value: unknown, options: ReadonlySet<string>): unknown {
  if (Array.isArray(value)) {
    return value.map((each: unknown) => suboptionPredicates(each, options));
  }

  if (typeof value !== 'object' || value === null) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value).map(([field, each]) => [
      field,
      field === 'predicate' && Array.isArray(each)
        ? each.map((statement: unknown) => suboptionStatement(statement, options))
        : suboptionPredicates(each, options),
    ]),
  );
}

/** The bare options of the `RollOption`s of `raws` that offer suboptions. */
export function suboptionOptionsOf(raws: ReadonlyArray<unknown>): ReadonlySet<string> {
  return new Set(
    raws.flatMap((raw) =>
      typeof raw === 'object' &&
      raw !== null &&
      'key' in raw &&
      raw.key === RuleElementKey.RollOption &&
      'option' in raw &&
      typeof raw.option === 'string' &&
      !raw.option.includes(':') &&
      'suboptions' in raw
        ? [raw.option]
        : [],
    ),
  );
}

/**
 * An element whose predicates read `<option>:<suboption>` of a toggle of its own entry (`divine-spark:bands`), with the
 * option under the `option` namespace the toggle gives it, as a bare roll option is. Foundry writes the option bare.
 */
function withSuboptionPredicates(raw: unknown, options: ReadonlySet<string>): unknown {
  return options.size === 0 ? raw : suboptionPredicates(raw, options);
}

/**
 * A `RollOption` as Pioneer's element: its `option` in a namespace (a bare name is under `option`, as predicates read
 * it), its `domain` as a selector, a suboption labelled `{item|name}` by the name of its item, and the placement
 * fields dropped. An `EphemeralEffect` that gives the target a condition is first the `RollOption` `target:condition:<slug>`. Any other element is as it is.
 */
function withRollOption(source: unknown, item: string): unknown {
  const raw = withEphemeralCondition(source);

  if (typeof raw !== 'object' || raw === null || !('key' in raw) || raw.key !== RuleElementKey.RollOption) {
    return raw;
  }

  const kept = Object.entries(raw).filter(([field]) => !PLACEMENT_FIELDS.has(field));

  return Object.fromEntries(kept.map(([field, value]) => [field, translatedField(field, value, item)]));
}

function translatedField(field: string, value: unknown, item: string): unknown {
  if (field === 'option' && typeof value === 'string') {
    return namespaced(value);
  }

  if (field === 'domain' && typeof value === 'string') {
    return selectorOf(value);
  }

  if (field === 'suboptions' && Array.isArray(value)) {
    return value.map((suboption: unknown) => suboptionOf(suboption, item));
  }

  return value;
}

/** What a rule's roll options and selectors are read against. */
export interface RollScope {
  readonly item: string;
  readonly suboptioned: ReadonlySet<string>;
  readonly weapon: boolean | undefined;
}

/**
 * `raw` with a weapon's own rolls and bleed read as Pioneer has them, its options namespaced, its suboption predicates
 * and the roll option of the item it comes from.
 */
export function withRollScope(raw: unknown, { item, suboptioned, weapon }: RollScope): unknown {
  const own = withOwnRolls(withPersistentBleed(raw, weapon), weapon);

  return withRollOption(withNamespacedOptions(withSuboptionPredicates(own, suboptioned)), item);
}
