import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { present } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { slugify } from './foundry-slug';
import { isFields } from './translate-choice-reads';
import type { Fields } from './translate-choice-reads';

/** Foundry's damage for a `Strike` of its own: `{ base: { damageType, die, dice } }`, `dice` defaulting to 1. */
const FoundryStrikeDamage = z.strictObject({
  base: z.strictObject({
    damageType: z.string(),
    die: z.string().optional(),
    dice: z.number().int().nonnegative().optional(),
  }),
});

/**
 * A `Strike` that defines an attack of its own (claws, jaws), with its damage as Pioneer reads it: Foundry's
 * `damage.base` read out into `damage`, `dice` set to 1 when Foundry leaves it out. Its other fields (`slug`,
 * `category`, `group`, `range`, `traits`, the base `label`) are the same in both. The fist form, and a `Strike`
 * whose damage is shaped any other way (a `replaceAll`, a second damage part), is left as it is, so the element
 * fails and is kept for the backlog.
 */
export function withStrikeDamage<Raw>(raw: Raw): Raw | Fields {
  if (typeof raw !== 'object' || raw === null || !('key' in raw) || raw.key !== RuleElementKey.Strike) {
    return raw;
  }

  const damage = 'damage' in raw ? FoundryStrikeDamage.safeParse(raw.damage) : undefined;

  if (damage === undefined || !damage.success) {
    return raw;
  }

  const { base } = damage.data;
  const { damageType, die, dice = 1 } = base;

  return { ...raw, damage: { dice, ...present({ die }), damageType } };
}

/** The fields of Foundry's `Strike` that mean nothing to Pioneer's: what a weapon is based on, its tags and its token image. */
const STRIKE_FIELDS_DROPPED: ReadonlySet<string> = new Set(['baseType', 'img', 'otherTags']);

/** The tag of a Strike that is an improvised weapon, whose attack penalty Pioneer cannot yet give it: that Strike stays. */
const IMPROVISED = 'improvised';

/** Whether a field is the `otherTags` of an improvised weapon, which no Pioneer field carries. */
function isImprovised(field: string, value: unknown): boolean {
  return field === 'otherTags' && Array.isArray(value) && value.includes(IMPROVISED);
}

/** Foundry's range for an attack of its own: `null` for a melee one, or `{ increment }` for a ranged one. */
const FoundryStrikeRange = z.strictObject({ increment: z.number() });

/**
 * The name Foundry gives an attack of its own: its `slug`, else its base type (`claw`), else its display label (already in
 * English), else the name of the item that holds it, as Foundry's own default does. None for an attack with none.
 */
function strikeSlug(raw: Fields, item: string | undefined): string | undefined {
  if ('slug' in raw && typeof raw['slug'] === 'string') {
    return raw['slug'];
  }

  if ('baseType' in raw && typeof raw['baseType'] === 'string') {
    return raw['baseType'];
  }

  const { display } = raw;
  const label = isFields(display) ? display['label'] : undefined;

  const name = typeof label === 'string' ? label : item;

  return name === undefined || name === '' ? undefined : slugify(name);
}

/** A `Strike`'s range in Pioneer's spelling: a `null` range is no range, and `{ increment }` is the increment. A `max` stays: Pioneer has no maximum range, and an increment would add range penalties the attack does not have. */
function strikeRange(raw: Fields): Fields {
  if (!('range' in raw) || raw['range'] === null) {
    return {};
  }

  const range = FoundryStrikeRange.safeParse(raw['range']);

  return { range: range.success ? range.data.increment : raw['range'] };
}

/** A list with each item once, in its first place: Foundry's own list has `nonlethal` twice on one attack. */
function withoutRepeats(list: unknown): unknown {
  return Array.isArray(list) ? [...new Set<unknown>(list)] : list;
}

/**
 * A `Strike` in Pioneer's spelling. It drops the fields Pioneer does not read: `baseType` (the base weapon a Strike
 * counts as, which no favoured-weapon rule reads for an attack a feature gives), `otherTags` and `img` (the image the
 * attack shows on a token); an improvised weapon's `otherTags` stays, so that Strike is kept for the backlog. A `null` range is no range, and `{ increment }` the range increment. An attack of its own
 * with no `slug` is named by its base type, label or the item's name, as Foundry does. `replaceAll: false` (the attack
 * is added beside the others, as every Strike is) is dropped, while `replaceAll: true` stays, as Pioneer cannot swap out
 * the attacks a stance replaces. The fist form is left as it is.
 */
export function withoutStrikeExtras<Raw>(raw: Raw, item?: string): Raw | Fields {
  if (typeof raw !== 'object' || raw === null || !('key' in raw) || raw.key !== RuleElementKey.Strike) {
    return raw;
  }

  const kept = Object.fromEntries(
    Object.entries(raw).filter(
      ([field, value]) =>
        (!STRIKE_FIELDS_DROPPED.has(field) || isImprovised(field, value)) &&
        field !== 'range' &&
        field !== 'slug' &&
        field !== 'traits' &&
        !(field === 'replaceAll' && value === false),
    ),
  );

  const slug = 'damage' in raw ? strikeSlug(raw, item) : undefined;
  const traits = 'traits' in raw ? { traits: withoutRepeats(raw.traits) } : {};

  return { ...kept, ...strikeRange(raw), ...traits, ...present({ slug }) };
}

const READ_FROM_ITEM = '{item|';

/**
 * Whether the activation `predicate` reads a fact of the weapon (`item:melee`) or of the target (`target:trait:incorporeal`).
 * Pioneer checks it once, before any weapon is held or target chosen, so it is never true and the adjustment is kept.
 */
function readsRollTarget({ predicate }: Fields): boolean {
  return predicate !== undefined && /"(?:item|target):/u.test(JSON.stringify(predicate));
}

/** Whether a Foundry value reads a pick or the item that holds the element, anywhere inside it. */
function readsItem(value: unknown): boolean {
  return JSON.stringify(value).includes(READ_FROM_ITEM);
}

/**
 * Foundry's `AdjustStrike` in Pioneer's spelling (ADR-0008). Its `definition`, the roll options of the weapons it
 * reaches (`item:ranged`), becomes the `strikes` predicate. What this cannot carry over is left as it is, so the
 * element fails and is kept for the backlog: one aimed at a roll domain (`selectors`), and any field read from a pick
 * or the item (`{item|...}`), which a Strike cannot be matched to, and an activation predicate that reads the weapon or the
 * target (`item:melee`, `target:trait:incorporeal`), which is checked before either exists. `weapon-traits` stays too:
 * the attacks a rule grants never run through an adjustment. Any other element is as it was.
 */
export function withStrikeScope<Raw>(raw: Raw): Raw | Fields {
  if (typeof raw !== 'object' || raw === null || !('key' in raw) || raw.key !== RuleElementKey.AdjustStrike) {
    return raw;
  }

  if ('selectors' in raw || readsItem(raw) || readsRollTarget(raw)) {
    return raw;
  }

  const renamed = Object.entries(raw).map(([field, value]): [string, unknown] => [
    field === 'definition' ? 'strikes' : field,
    value,
  ]);

  return Object.fromEntries(renamed);
}
