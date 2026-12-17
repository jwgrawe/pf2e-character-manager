import { RuleElementKey, SpecialStatisticBase } from '@pioneer/rules/rule-elements';

/**
 * Foundry's `SpecialStatistic` in Pioneer's spelling: `extends` names the class a statistic is taken from
 * (`kineticist`), and Pioneer's one class DC stands for any of them; `class-spell` stays, as it is Pioneer's spell
 * attack and DC. Another statistic it can extend is left as it is, so the element fails and is kept for the backlog,
 * as an element with no `extends` does. `itemCasting` is carried with its predicate's roll options namespaced, and a
 * statistic that casts items needs no `type`, as it is rolled as the attack its spells make.
 */

const CLASSES: ReadonlySet<string> = new Set([
  'alchemist',
  'animist',
  'barbarian',
  'bard',
  'champion',
  'cleric',
  'commander',
  'druid',
  'exemplar',
  'fighter',
  'gunslinger',
  'inventor',
  'investigator',
  'kineticist',
  'magus',
  'monk',
  'oracle',
  'psychic',
  'ranger',
  'rogue',
  'sorcerer',
  'summoner',
  'swashbuckler',
  'thaumaturge',
  'witch',
  'wizard',
]);

/** Whether `name` is a class slug, not another statistic's selector (`athletics`, `class-spell`). */
function isClassSlug(name: string): boolean {
  return CLASSES.has(name);
}

/** Foundry's default type is `simple`, which derives nothing; only a rolled type is taken. */
function isRolled(type: unknown): boolean {
  return type === 'attack-roll' || type === 'check';
}

/** An element's fields as Foundry wrote them. */
type Fields = Readonly<Record<string, unknown>>;

/** How a predicate statement is spelt in Pioneer: its bare roll options given a namespace. */
type Namespacer = (statement: unknown) => unknown;

/** Foundry's `itemCasting` with the roll options of its predicate namespaced; anything else as it is. */
function withItemCasting(raw: Fields, namespaced: Namespacer): Fields {
  const { itemCasting } = raw;

  if (typeof itemCasting !== 'object' || itemCasting === null || !('predicate' in itemCasting)) {
    return raw;
  }

  const { predicate } = itemCasting;

  return Array.isArray(predicate)
    ? {
        ...raw,
        itemCasting: { ...itemCasting, predicate: predicate.map((statement: unknown) => namespaced(statement)) },
      }
    : raw;
}

/** A statistic's `extends` in Pioneer's: a class as the class DC, `class-spell` as it is, and anything else undefined. */
function baseOf(name: unknown): string | undefined {
  if (name === SpecialStatisticBase.ClassSpell) {
    return name;
  }

  return typeof name === 'string' && isClassSlug(name) ? SpecialStatisticBase.ClassDc : undefined;
}

/**
 * `raw`, a `SpecialStatistic`, with the statistic it extends and its `itemCasting` in Pioneer's spelling; one it cannot
 * carry, or any other element, as it is. `namespaced` gives a predicate statement's roll options their namespace.
 */
export function withSpecialStatistic(raw: unknown, namespaced: Namespacer): unknown {
  if (typeof raw !== 'object' || raw === null || !('key' in raw) || raw.key !== RuleElementKey.SpecialStatistic) {
    return raw;
  }

  const base = 'extends' in raw ? baseOf(raw.extends) : undefined;
  const casts = 'itemCasting' in raw && raw.itemCasting !== undefined;
  const rolled = 'type' in raw ? isRolled(raw.type) : casts;

  return base !== undefined && rolled ? withItemCasting({ ...raw, extends: base }, namespaced) : raw;
}
