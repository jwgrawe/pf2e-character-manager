import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { present } from '@pioneer/shared/kernel';

import { fromFoundryFormula } from './foundry-formula';
import { SKILLS } from './foundry-skills';
import { inflictedSpelling } from './inflicted-options';
import { adjustsUnreachable } from './translate-adjust-unreachable';
import type { Fields } from './translate-choice-reads';
import { withRollFields } from './translate-roll-fields';
import { withSpecialStatistic } from './translate-special-statistic';

export { withPersistentBleed } from './translate-bleed';

export { withOwnRolls } from './translate-own-selectors';

/**
 * Foundry's `FlatModifier`, `AdjustModifier`, `DamageDice` and `Note`, and the predicate every element carries, in
 * Pioneer's spelling (ADR-0008): `selector`
 * becomes `selectors` in Pioneer's vocabulary, an unnamespaced roll option gets one, an omitted `type` is `untyped`,
 * and fields that only steer Foundry's UI are dropped. What this cannot carry over (a modifier's `removeAfterRoll`,
 * `requiresEquipped`, a damage category, a selector built from the item's id other than a weapon's own attack or damage) is left as it is, so the element fails
 * and is kept for the backlog.
 */

/** The namespace of a roll option Foundry writes bare: an item's toggle (`expanded-buckler`) or a trait (`poison`). */
const BARE_OPTION_NAMESPACE = 'option';
const SEPARATOR = ':';

const SAVES: ReadonlySet<string> = new Set(['fortitude', 'reflex', 'will']);

/** Foundry's `FlatModifier` fields that only decide whether its line shows, with no effect on the number. */
const DISPLAY_ONLY_FIELDS: ReadonlySet<string> = new Set(['hideIfDisabled']);

const COMPARISONS: ReadonlySet<string> = new Set(['eq', 'gt', 'gte', 'lt', 'lte']);

/** A comparison's operands: the option, then the number or option it is compared with. */
function isOperands(operand: unknown): operand is [string, ...Array<unknown>] {
  return Array.isArray(operand) && typeof operand[0] === 'string';
}

/** A roll option in a namespace: as it is when it names one, else under `option`. */
export function namespaced(option: string): string {
  const spelt = inflictedSpelling(option);

  return spelt.includes(SEPARATOR) ? spelt : `${BARE_OPTION_NAMESPACE}${SEPARATOR}${spelt}`;
}

/** A predicate statement with each bare roll option given a namespace; anything it does not recognise is as it was. */
export function namespacedStatement(statement: unknown): unknown {
  if (typeof statement === 'string') {
    return namespaced(statement);
  }

  if (typeof statement !== 'object' || statement === null || Array.isArray(statement)) {
    return statement;
  }

  return Object.fromEntries(
    Object.entries(statement).map(([operator, operand]) => {
      if (COMPARISONS.has(operator) && isOperands(operand)) {
        const [option, ...rest] = operand;

        return [operator, [namespaced(option), ...rest]];
      }

      return [
        operator,
        Array.isArray(operand)
          ? operand.map((each: unknown) => namespacedStatement(each))
          : namespacedStatement(operand),
      ];
    }),
  );
}

/** `raw` with each bare roll option in its predicate given a namespace, as every element reads one. */
export function withNamespacedOptions<Raw>(raw: Raw): Raw | Fields {
  if (typeof raw !== 'object' || raw === null || !('predicate' in raw) || !Array.isArray(raw.predicate)) {
    return raw;
  }

  return { ...raw, predicate: raw.predicate.map(namespacedStatement) };
}

/** A Foundry selector in Pioneer's: a skill or a save by its statistic, any other (a domain, `ac`) as it is. */
export function selectorOf(selector: string): string {
  if (SKILLS.has(selector)) {
    return `skill${SEPARATOR}${selector}`;
  }

  return SAVES.has(selector) ? `save${SEPARATOR}${selector}` : selector;
}

function selectorsOf(selector: unknown): ReadonlyArray<string> | undefined {
  if (typeof selector === 'string') {
    return [selectorOf(selector)];
  }

  const isList = Array.isArray(selector) && selector.every((each): each is string => typeof each === 'string');

  return isList ? selector.map((each) => selectorOf(each)) : undefined;
}

/** The elements that name what they reach by `selector`, which Pioneer spells `selectors`. */
const SELECTOR_KEYS: ReadonlySet<string> = new Set([
  RuleElementKey.FlatModifier,
  RuleElementKey.AdjustModifier,
  RuleElementKey.DamageDice,
  RuleElementKey.Note,
  RuleElementKey.AdjustDegreeOfSuccess,
  RuleElementKey.RollTwice,
  RuleElementKey.SubstituteRoll,
  RuleElementKey.MultipleAttackPenalty,
]);

/** The fields an `AdjustModifier` drops: `relabel` only renames the modifier line it changes, never its number. */
const ADJUST_DISPLAY_ONLY_FIELDS: ReadonlySet<string> = new Set(['relabel']);

/** The elements that drop `hideIfDisabled`: it only decides whether their line shows. */
const HIDEABLE_KEYS: ReadonlySet<string> = new Set([RuleElementKey.FlatModifier, RuleElementKey.DamageDice]);

/**
 * A `FlatModifier` or `AdjustModifier` as Pioneer's element; any other element, or a selector that is not text, as it
 * is. A `FlatModifier` also defaults to `untyped`, as Foundry does, and drops the fields that only steer its display.
 */
function withSelectors<Raw>(raw: Raw): Raw | Fields {
  if (typeof raw !== 'object' || raw === null || !('key' in raw) || typeof raw.key !== 'string') {
    return raw;
  }

  const selectors = SELECTOR_KEYS.has(raw.key) && 'selector' in raw ? selectorsOf(raw.selector) : undefined;

  if (selectors === undefined) {
    return raw;
  }

  if (raw.key === RuleElementKey.AdjustModifier && adjustsUnreachable(raw)) {
    return raw;
  }

  const flat = raw.key === RuleElementKey.FlatModifier;
  const hideable = HIDEABLE_KEYS.has(raw.key);
  const adjusting = raw.key === RuleElementKey.AdjustModifier;

  const kept = Object.entries(raw).filter(
    ([field]) =>
      field !== 'selector' &&
      !(hideable && DISPLAY_ONLY_FIELDS.has(field)) &&
      !(adjusting && ADJUST_DISPLAY_ONLY_FIELDS.has(field)),
  );

  return { ...present({ type: flat ? 'untyped' : undefined }), ...Object.fromEntries(kept), selectors };
}

const AGILE_OPTION = `${BARE_OPTION_NAMESPACE}${SEPARATOR}agile`;
const AGILE_TRAIT = 'item:trait:agile';

/** A predicate statement with the bare `agile` Foundry's penalty reads (as `option:agile`) as the weapon's trait. */
function agileTrait<Statement>(statement: Statement): Statement | string | Fields {
  if (statement === AGILE_OPTION) {
    return AGILE_TRAIT;
  }

  if (typeof statement !== 'object' || statement === null || Array.isArray(statement)) {
    return statement;
  }

  return Object.fromEntries(
    Object.entries(statement).map(([operator, operand]) => [
      operator,
      Array.isArray(operand) ? operand.map((each: unknown) => agileTrait(each)) : agileTrait(operand),
    ]),
  );
}

/**
 * A `MultipleAttackPenalty` with the `agile` of its predicate as the weapon's trait, which is what a Strike's facts
 * supply (`item:trait:agile`); any other element as it is. Run after the options are namespaced.
 */
function withAgileTrait<Raw>(raw: Raw): Raw | Fields {
  if (
    typeof raw !== 'object' ||
    raw === null ||
    !('key' in raw) ||
    raw.key !== RuleElementKey.MultipleAttackPenalty ||
    !('predicate' in raw) ||
    !Array.isArray(raw.predicate)
  ) {
    return raw;
  }

  return { ...raw, predicate: raw.predicate.map((statement: unknown) => agileTrait(statement)) };
}

/** Foundry's `DexterityModifierCap`, which Pioneer spells `DexterityCap`; any other element as it is. */
function withDexterityCap<Raw>(raw: Raw): Raw | Fields {
  if (typeof raw !== 'object' || raw === null || !('key' in raw) || raw.key !== 'DexterityModifierCap') {
    return raw;
  }

  return { ...raw, key: RuleElementKey.DexterityCap };
}

/** An element's fields in Pioneer's spelling where a modifier-like or creature element differs from Foundry's. */
export function withModifierFields(raw: unknown): unknown {
  const sized = withFastHealing(withCreatureSize(raw));
  const capped = withSpecialStatistic(withAgileTrait(withDexterityCap(sized)), namespacedStatement);

  return withSourceTraits(withBaseSpeed(withModifierSelectors(capped)));
}

/** Where a Foundry predicate reads a trait of the item a roll is made with or against: `item:trait:fear`. */
const ITEM_TRAIT = /^item:trait:(?<trait>[a-z0-9-]+)$/u;

/** The selectors that are no Strike's: a roll the character makes or suffers against a source, whose traits are `option:`. */
const SOURCE_ROLLS: ReadonlySet<string> = new Set([
  'all',
  'ac',
  'check',
  'counteract-check',
  'damage-received',
  'healing-received',
  'initiative',
  'lore-skill-check',
  'perception',
  'saving-throw',
  'skill-check',
]);

const SOURCE_ROLL_PREFIXES = ['save:', 'skill:', 'spell-'];

/** Whether `selector` is a roll against a source (a save, a skill check, AC, a spell's DC) rather than a weapon's. */
export function isSourceRoll(selector: string): boolean {
  return (
    SOURCE_ROLLS.has(selector) ||
    SOURCE_ROLL_PREFIXES.some((prefix) => selector.startsWith(prefix)) ||
    /^[a-z]+-dc$/u.test(selector)
  );
}

/** A predicate statement with each `item:trait:<x>` as the source trait `option:<x>`; anything else as it was. */
function sourceTraitStatement(statement: unknown): unknown {
  if (typeof statement === 'string') {
    const trait = ITEM_TRAIT.exec(statement)?.groups?.['trait'];

    return trait === undefined ? statement : `${BARE_OPTION_NAMESPACE}${SEPARATOR}${trait}`;
  }

  if (typeof statement !== 'object' || statement === null || Array.isArray(statement)) {
    return statement;
  }

  return Object.fromEntries(
    Object.entries(statement).map(([operator, operand]) => [
      operator,
      Array.isArray(operand)
        ? operand.map((each: unknown) => sourceTraitStatement(each))
        : sourceTraitStatement(operand),
    ]),
  );
}

/**
 * An element whose every selector is a roll against a source (`saving-throw`, `perception`, `skill:*`, `ac`) with
 * each `item:trait:<x>` of its predicate as `option:<x>` (E4). Foundry puts the traits of what the roll is against
 * (the fear effect, the poison) under `item:` there; Pioneer files a source's traits under `option:` (`RollContext`),
 * and its `item:` is the character's own weapon, which no save has, so the predicate never held. An element on a
 * Strike's rolls keeps `item:`, which is its weapon's. Any other element as it is.
 */
export function withSourceTraits<Raw>(raw: Raw): Raw | Fields {
  if (
    typeof raw !== 'object' ||
    raw === null ||
    !('selectors' in raw) ||
    !Array.isArray(raw.selectors) ||
    raw.selectors.length === 0 ||
    !raw.selectors.every((selector: unknown) => typeof selector === 'string' && isSourceRoll(selector)) ||
    !('predicate' in raw) ||
    !Array.isArray(raw.predicate)
  ) {
    return raw;
  }

  return { ...raw, predicate: raw.predicate.map((statement: unknown) => sourceTraitStatement(statement)) };
}

/** A modifier-like element with its `selector` as `selectors`, and a check-shaping one with its fields renamed too. */
function withModifierSelectors(raw: unknown): unknown {
  return withSelectors(withRollFields(raw));
}

/**
 * A `DamageDice` with a formula `diceNumber` in Pioneer's reference spelling; any other element as it is. A selector
 * built from the item (`{item|id}-damage`), a damage type or dice read from a pick, and a formula Pioneer cannot read
 * are left as they are, so the element fails and is kept for the backlog.
 */
export function withDiceFormula<Raw>(raw: Raw): Raw | Fields {
  if (typeof raw !== 'object' || raw === null || !('key' in raw) || raw.key !== RuleElementKey.DamageDice) {
    return raw;
  }

  if (!('diceNumber' in raw) || typeof raw.diceNumber !== 'string') {
    return raw;
  }

  return { ...raw, diceNumber: fromFoundryFormula(raw.diceNumber) };
}

const BASE_SPEED_KEY = 'BaseSpeed';

/** The movement types Foundry names in a `BaseSpeed` selector; a selector built from the item is none of them. */
const MOVEMENT_TYPES: ReadonlySet<string> = new Set(['land', 'burrow', 'climb', 'fly', 'swim']);

/** Foundry also spells a movement type with its `-speed` suffix (`fly-speed`). */
const SPEED_SUFFIX = /-speed$/u;

/**
 * The fields a `BaseSpeed` replaces: `force` (set the speed even when it is lower) picks the `override` mode, and the
 * `slug` only names the element for Foundry's modifier adjustments, which a `Change` has none of.
 */
const BASE_SPEED_REPLACED: ReadonlySet<string> = new Set(['key', 'selector', 'force', 'slug']);

/**
 * A Foundry `BaseSpeed` as a `Change` on the `speed:<type>` statistic, keeping its base fields: it raises a movement
 * speed to its value, or sets it outright when `force` is set. The type may carry a `-speed` suffix. A selector that is no movement type (one built from a pick) is
 * left as it is, so the element fails and is kept for the backlog; any other element as it is.
 */
function withBaseSpeed<Raw>(raw: Raw): Raw | Fields {
  if (typeof raw !== 'object' || raw === null || !('key' in raw) || raw.key !== BASE_SPEED_KEY) {
    return raw;
  }

  if (!('selector' in raw) || typeof raw.selector !== 'string') {
    return raw;
  }

  const movement = raw.selector.replace(SPEED_SUFFIX, '');

  if (!MOVEMENT_TYPES.has(movement)) {
    return raw;
  }

  const rest = Object.entries(raw).filter(([field]) => !BASE_SPEED_REPLACED.has(field));

  return {
    ...Object.fromEntries(rest),
    key: RuleElementKey.Change,
    selector: `speed${SEPARATOR}${movement}`,
    mode: 'force' in raw && raw.force === true ? 'override' : 'upgrade',
  };
}

const CREATURE_SIZE_KEY = 'CreatureSize';

/** Foundry's size codes in Pioneer's names (`size.ts`); `tiny` and `huge` are spelled the same. */
const SIZES: ReadonlyMap<string, string> = new Map([
  ['tiny', 'tiny'],
  ['sm', 'small'],
  ['med', 'medium'],
  ['lg', 'large'],
  ['huge', 'huge'],
  ['grg', 'gargantuan'],
]);

/** A size field of Foundry's: a code in Pioneer's name, a number of steps as it is, any other (a pick) as it is. */
export function sizeOf(size: unknown): unknown {
  return typeof size === 'string' ? (SIZES.get(size) ?? size) : size;
}

/**
 * A `CreatureSize` with its `value` and `maximumSize` in Pioneer's size names; any other element as it is. A size read
 * from a pick (`{item|flags.system.rulesSelections.enlarge.size}`) stays as written, so the element fails and is kept
 * for the backlog.
 */
function withCreatureSize(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || !('key' in raw) || raw.key !== CREATURE_SIZE_KEY) {
    return raw;
  }

  const sized = Object.entries(raw).map(([field, value]) => [
    field,
    field === 'value' || field === 'maximumSize' ? sizeOf(value) : value,
  ]);

  return Object.fromEntries(sized.map(([field, value]) => [field, field === 'reach' ? withFeetReach(value) : value]));
}

/** A number written as text (`"10"`), as the number; anything else as it is. */
function numeric(value: unknown): unknown {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;

  return Number.isFinite(number) ? number : value;
}

/** A `CreatureSize` `reach` whose feet are written as text, with the feet as numbers; any other as it is. */
function withFeetReach(reach: unknown): unknown {
  if (typeof reach !== 'object' || reach === null) {
    return reach;
  }

  return Object.fromEntries(Object.entries(reach).map(([mode, feet]) => [mode, numeric(feet)]));
}

/**
 * A `FastHealing` without the fields Foundry writes empty: a blank `details` (a note it shows beside the amount) and no
 * `deactivatedBy`. A `details` with text stays, so the element fails and is kept for the backlog; any other element as
 * it is.
 */
function withFastHealing(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || !('key' in raw) || raw.key !== RuleElementKey.FastHealing) {
    return raw;
  }

  const kept = Object.entries(raw).filter(
    ([field, value]) =>
      !(field === 'details' && value === '') &&
      !(field === 'deactivatedBy' && Array.isArray(value) && value.length === 0),
  );

  return Object.fromEntries(kept);
}
