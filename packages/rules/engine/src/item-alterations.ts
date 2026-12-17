import { FormulaValue, ReferencePath } from '@pioneer/rules/formula';
import type { ResolveReference } from '@pioneer/rules/formula';
import { Truth } from '@pioneer/rules/predicate';
import {
  DescriptionAlterationMode,
  ItemProperty,
  NumericAlterationMode,
  NumericItemProperty,
  RuleElementKey,
  TraitAlterationMode,
} from '@pioneer/rules/rule-elements';
import type { ItemAlterationElement, ItemTag, RuleNumber, RuleValue } from '@pioneer/rules/rule-elements';
import { RollOptionNamespace, RollOptionTail } from '@pioneer/rules/sdk';
import type { DamageType, InventoryItemId, Level, Origin, RichText, Slug, Trait } from '@pioneer/rules/sdk';

import { inventoryItemOf } from './rule-in-play';
import type { ModifierInputs, RuleInPlay } from './rule-in-play';
import { changed, truthOf, valueOf } from './rule-value';

/** The numbers of an item an alteration can change, by property; a property the item has no value for is absent. */
export type ItemNumbers = ReadonlyMap<NumericItemProperty, FormulaValue>;

/** What `ItemAlteration` elements read of an item and can change. */
export interface AlterableItem {
  /** The item's own roll options, without their namespace: `type:armor`, `trait:shield`, `equipped`. */
  readonly rollOptions: ReadonlyArray<RollOptionTail>;
  readonly numbers: ItemNumbers;
  readonly traits: ReadonlyArray<Trait>;
  readonly damageType: DamageType | undefined;
  readonly materials: ReadonlyArray<Slug>;
  readonly propertyRunes: ReadonlyArray<Slug>;
  /** The inventory item the weapon is, which an `etched` adjustment reads; absent for an item with no inventory line. */
  readonly inventoryItem?: InventoryItemId | undefined;
  /** The text the item reads as, when an alteration may replace it; absent for an item whose text is not altered. */
  readonly description?: RichText | undefined;
}

/**
 * An alteration the item could not take: a number its property can't have, such as a damage die of 7 faces. The item
 * keeps the value it had; `value` is the one the element named or worked out, and `origin` the element's.
 */
export interface AlterationProblem {
  readonly property: NumericItemProperty;
  readonly value: FormulaValue;
  readonly origin?: Origin | undefined;
}

/** An item after the `ItemAlteration` elements in play changed it. */
export interface AlteredItem extends AlterableItem {
  /** Every element that changed something, in the order found; empty for an item no element reached. */
  readonly origins: ReadonlyArray<Origin>;
  /** The alterations it could not take, in the order found; absent or empty when there were none. */
  readonly problems?: ReadonlyArray<AlterationProblem> | undefined;
}

/** The faces of the die sizes a weapon's damage die can have: d4, d6, d8, d10 and d12. */
export const DIE_FACES: ReadonlySet<number> = new Set([4, 6, 8, 10, 12]);

/** Whether `value` is one `property` can have: a damage die's faces must name a die size; other numbers any value. */
function possible(property: NumericItemProperty, value: FormulaValue): boolean {
  return property !== NumericItemProperty.DamageDiceFaces || DIE_FACES.has(value);
}

/** `item`'s problems with `origin` set on those that have none yet: the element just applied made them. */
export function problemsFrom(item: AlteredItem, origin: Origin): AlteredItem {
  const { problems } = item;

  return problems === undefined || problems.every((problem) => problem.origin !== undefined)
    ? item
    : { ...item, problems: problems.map((problem) => (problem.origin === undefined ? { ...problem, origin } : problem)) };
}

/** A rule in play whose element is an `ItemAlteration`. */
type AlterationInPlay = RuleInPlay & { readonly element: ItemAlterationElement };

/** An `ItemAlteration` of one of an item's numbers. */
type NumericAlteration = Extract<ItemAlterationElement, { readonly property: NumericItemProperty }>;

/** Where an alteration's `items` predicate reads an item's own roll options: `item:trait:shield`. */
const ITEM_NAMESPACE = RollOptionNamespace.parse('item');

/** The formula reference to the level of the item that holds the element. */
const ITEM_LEVEL_PATH = ReferencePath.parse('item.level');

/** The properties that are numbers. */
const NUMERIC_PROPERTIES: ReadonlySet<ItemProperty | NumericItemProperty> = new Set(Object.values(NumericItemProperty));

/** Modes that give an item a value it had none of: the others have nothing to add to. */
const SETTING_MODES: ReadonlySet<NumericAlterationMode> = new Set([
  NumericAlterationMode.Upgrade,
  NumericAlterationMode.Downgrade,
  NumericAlterationMode.Override,
]);

/** What a number an item lacks is set from. */
const NOTHING = FormulaValue.parse(0);

/** One numeric change: how, and by how much. */
interface NumericChange {
  readonly mode: NumericAlterationMode;
  readonly amount: RuleNumber;
}

/** `value` held to what an item's number can be: a whole number, never below 0; undefined when it is out of range. */
function held(value: FormulaValue | undefined): FormulaValue | undefined {
  return value === undefined ? undefined : FormulaValue.parse(Math.max(0, value));
}

/**
 * `current` as a numeric alteration changes it, never below 0; undefined when the result is out of range. An item
 * with no value for the property takes one from `upgrade`, `downgrade` and `override` only.
 */
function altered(current: FormulaValue | undefined, { mode, amount }: NumericChange): FormulaValue | undefined {
  if (current === undefined) {
    return SETTING_MODES.has(mode) ? held(changed(NumericAlterationMode.Override, NOTHING, amount)) : undefined;
  }

  return held(changed(mode, current, amount));
}

function isNumeric(element: ItemAlterationElement): element is NumericAlteration {
  return NUMERIC_PROPERTIES.has(element.property);
}

/** The roll option of a weapon tag: `tag:starlit-sentinel-weapon`, which a predicate reads as `item:tag:…`. */
function tagOption(tag: ItemTag): RollOptionTail {
  return RollOptionTail.parse(`tag:${tag}`);
}

/** `list` with `value` added or removed; the same list when it already is or isn't there. */
export function withValue<Value>(
  list: ReadonlyArray<Value>,
  mode: TraitAlterationMode,
  value: Value,
): ReadonlyArray<Value> {
  const present = list.includes(value);

  if (mode === TraitAlterationMode.Add) {
    return present ? list : [...list, value];
  }

  return present ? list.filter((each) => each !== value) : list;
}

/** The only reference a numeric alteration reads: the level of the item that holds it (a spell effect's rank). */
export function itemLevelOf(level: Level | undefined): ResolveReference {
  return (path): FormulaValue | undefined =>
    path === ITEM_LEVEL_PATH && level !== undefined ? FormulaValue.parse(level) : undefined;
}

/** `item` after an alteration of one of its numbers; the same object when it changed nothing. */
export function numberAltered(
  item: AlteredItem,
  element: Pick<NumericAlteration, 'property' | 'mode' | 'value'>,
  level: Level | undefined,
): AlteredItem {
  const outcome = valueOf(element.value, itemLevelOf(level));

  if (!outcome.ok) {
    return item;
  }

  const current = item.numbers.get(element.property);
  const result = altered(current, { mode: element.mode, amount: outcome.value });

  if (result !== undefined && result !== current && !possible(element.property, result)) {
    return { ...item, problems: [...(item.problems ?? []), { property: element.property, value: result }] };
  }

  return result === undefined || result === current
    ? item
    : { ...item, numbers: new Map(item.numbers).set(element.property, result) };
}

/** An alteration that adds or removes an entry of one of an item's lists: its materials, property runes or tags. */
type ListAlteration = Extract<
  ItemAlterationElement,
  {
    readonly property:
      typeof ItemProperty.Materials | typeof ItemProperty.PropertyRunes | typeof ItemProperty.OtherTags;
  }
>;

/** `item` after an alteration of one of its lists; the same object when the element changed nothing. */
function listAltered(item: AlteredItem, element: ListAlteration): AlteredItem {
  switch (element.property) {
    case ItemProperty.Materials: {
      const materials = withValue(item.materials, element.mode, element.value);

      return materials === item.materials ? item : { ...item, materials };
    }

    case ItemProperty.PropertyRunes: {
      const propertyRunes = withValue(item.propertyRunes, element.mode, element.value);

      return propertyRunes === item.propertyRunes ? item : { ...item, propertyRunes };
    }

    case ItemProperty.OtherTags: {
      const rollOptions = withValue(item.rollOptions, element.mode, tagOption(element.value));

      return rollOptions === item.rollOptions ? item : { ...item, rollOptions };
    }

    default: {
      return element satisfies never;
    }
  }
}

/** `item` with its text replaced, or added to; an item whose text is not altered (it has none to add to) as it is. */
function withDescription(
  item: AlteredItem,
  element: Extract<ItemAlterationElement, { readonly property: typeof ItemProperty.Description }>,
): AlteredItem {
  if (element.mode === DescriptionAlterationMode.Override) {
    return { ...item, description: element.value };
  }

  return item.description === undefined ? item : { ...item, description: [...item.description, ...element.value] };
}

/** `item` after one element; the same object when the element changed nothing. */
function alteredBy(item: AlteredItem, { element, itemLevel }: AlterationInPlay): AlteredItem {
  if (isNumeric(element)) {
    return numberAltered(item, element, itemLevel);
  }

  switch (element.property) {
    case ItemProperty.Traits: {
      const traits = withValue(item.traits, element.mode, element.value);

      return traits === item.traits ? item : { ...item, traits };
    }

    case ItemProperty.Description: {
      return withDescription(item, element);
    }

    case ItemProperty.DamageType: {
      return item.damageType === element.value ? item : { ...item, damageType: element.value };
    }

    case ItemProperty.Materials:
    case ItemProperty.PropertyRunes:
    case ItemProperty.OtherTags: {
      return listAltered(item, element);
    }

    default: {
      return element satisfies never;
    }
  }
}

function isAlteration(rule: RuleInPlay): rule is AlterationInPlay {
  return rule.element.key === RuleElementKey.ItemAlteration;
}

/**
 * Whether the element reaches the item: its own predicate holds, and so does the one over the item's roll options. An
 * `etched` element reaches only the inventory item it comes from.
 */
function reaches({ facts }: ModifierInputs, { element, origin }: AlterationInPlay, item: AlterableItem): boolean {
  const owned =
    element.etched !== true || (item.inventoryItem !== undefined && item.inventoryItem === inventoryItemOf(origin));

  return (
    owned &&
    truthOf(element.predicate, facts) === Truth.True &&
    truthOf(element.items, facts.withNamespace(ITEM_NAMESPACE, item.rollOptions)) === Truth.True
  );
}

/**
 * `item` as the `ItemAlteration` elements in play change it, in the order found. An element applies when its predicate
 * holds and its `items` predicate holds for the item's own roll options; one that depends on the situation gives
 * nothing here. Numbers are never below 0. A value that is a formula reads only `@item.level`, the level of the item that
 * holds the element (a spell effect's rank), so one that needs the
 * character's numbers has no value and changes nothing; the item's numbers are read before the character's are known.
 */
export function alterItem(inputs: ModifierInputs, item: AlterableItem): AlteredItem {
  let current: AlteredItem = { ...item, origins: [] };

  for (const rule of inputs.rules) {
    if (isAlteration(rule) && reaches(inputs, rule, current)) {
      const next = alteredBy(current, rule);

      if (next !== current) {
        current = { ...problemsFrom(next, rule.origin), origins: [...current.origins, rule.origin] };
      }
    }
  }

  return current;
}

/** One potency change: how, and by how much. */
export interface PotencyChange {
  readonly mode: NumericAlterationMode;
  readonly value: RuleValue;
}

/**
 * An item's potency grade after `changes`, applied in order by the numeric rules of `alterItem`; `base` is the grade its
 * own runes give (absent for none). The domain reads this to size an item's property rune room before any rule is in
 * play, so it shares the arithmetic of `ItemAlteration` rather than repeating it.
 */
export function potencyAfter(
  base: FormulaValue | undefined,
  changes: ReadonlyArray<PotencyChange>,
): FormulaValue | undefined {
  let current = base;

  for (const { mode, value } of changes) {
    const outcome = valueOf(value, itemLevelOf(undefined));

    if (outcome.ok) {
      current = altered(current, { mode, amount: outcome.value }) ?? current;
    }
  }

  return current;
}
