import { RuleElementKey } from '@pioneer/rules/rule-elements';

import { asciiNameSlug } from './foundry-slug';

/**
 * Foundry's `EphemeralEffect` applies an effect or condition to the target (or the actor) only while a roll resolves.
 * When that effect is a condition, "the target has it for this roll" is what a `RollOption` in the target's namespace
 * says (ADR-0008): `target:condition:off-guard`, set in the roll's domain, so predicates that read it (a flat-footed
 * strike, precision damage) see it. Any other effect (an effect item, an action) is another creature's state that
 * Pioneer has no element for, so it stays in the backlog.
 */

/** Foundry's key; Pioneer has no element of it, only the roll option it comes to. */
const EPHEMERAL_EFFECT = 'EphemeralEffect';
const CONDITION_PREFIX = 'Compendium.pf2e.conditionitems.Item.';

/** The fields of an `EphemeralEffect` this reads; one more (a badge value, `affects`) is not carried, so the element stays. */
const READ_FIELDS: ReadonlySet<string> = new Set(['key', 'uuid', 'selectors', 'predicate']);

const STRIKE_ATTACK = 'strike-attack-roll';
const SPELL_ATTACK = 'spell-attack-roll';
const ATTACK_ROLL_DOMAIN = 'attack-roll';

function selectorsOf(value: unknown): ReadonlyArray<string> | undefined {
  if (typeof value === 'string') {
    return [value];
  }

  const isList =
    Array.isArray(value) && value.length > 0 && value.every((each): each is string => typeof each === 'string');

  return isList ? value : undefined;
}

function isAttack(selector: string): boolean {
  return selector === 'attack' || selector.endsWith('-attack') || selector.endsWith('-attack-roll');
}

/**
 * The one domain a roll of these selectors is in. A strike's damage is rolled with its attack, so the attack selector
 * stands for both; a strike and a spell attack together are `attack-roll`. Selectors of several weapons, or ones that
 * are not attack rolls and damage, have no single domain.
 */
function domainOf(selectors: ReadonlyArray<string>): string | undefined {
  const attacks = selectors.filter((selector) => isAttack(selector));
  const rest = selectors.filter((selector) => !isAttack(selector));
  const [first] = attacks;

  if (first === undefined || !rest.every((selector) => selector.endsWith('damage'))) {
    return undefined;
  }

  if (attacks.length === 1) {
    return first;
  }

  return attacks.length === 2 && attacks.includes(STRIKE_ATTACK) && attacks.includes(SPELL_ATTACK)
    ? ATTACK_ROLL_DOMAIN
    : undefined;
}

/** The roll option of the condition `uuid` names for a roll in `domain`, with the element's `predicate`. */
function conditionOption(uuid: string, domain: string, predicate: unknown): Readonly<Record<string, unknown>> {
  const option = `target:condition:${asciiNameSlug(uuid.slice(CONDITION_PREFIX.length))}`;
  const base = { key: RuleElementKey.RollOption, domain, option };

  return predicate === undefined ? base : { ...base, predicate };
}

/**
 * An `EphemeralEffect` that gives the target a condition for a roll, as the `RollOption` `target:condition:<slug>` in
 * the roll's domain, keeping its predicate. Any other element, and an `EphemeralEffect` it cannot carry over (an effect
 * item, one on the origin, selectors of no single domain), is as it is.
 */
export function withEphemeralCondition<Raw>(raw: Raw): Raw | Readonly<Record<string, unknown>> {
  if (typeof raw !== 'object' || raw === null || !('key' in raw) || raw.key !== EPHEMERAL_EFFECT) {
    return raw;
  }

  const uuid = 'uuid' in raw ? raw.uuid : undefined;
  const selectors = 'selectors' in raw ? raw.selectors : undefined;
  const predicate = 'predicate' in raw ? raw.predicate : undefined;
  const listed = selectorsOf(selectors);
  const domain = listed === undefined ? undefined : domainOf(listed);
  const carried = Object.keys(raw).every((field) => READ_FIELDS.has(field));

  if (typeof uuid !== 'string' || !uuid.startsWith(CONDITION_PREFIX) || domain === undefined || !carried) {
    return raw;
  }

  return conditionOption(uuid, domain, predicate);
}
