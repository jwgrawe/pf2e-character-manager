import { PredicateFacts } from '@pioneer/rules/predicate';
import { RuleElement } from '@pioneer/rules/rule-elements';
import { ConditionValue, Level, Origin, OriginHopKind, RollOption, RuleIndex } from '@pioneer/rules/sdk';
import type { InventoryItemId, Slug, Trait } from '@pioneer/rules/sdk';
import * as z from 'zod';

/**
 * A rule element on the character: the element, where it came from, its position in its entry's `rules`, the level of
 * the item it sits on when it is on an item (`@item.level`), and the value of the condition it sits on when that
 * condition carries one (`@item.value`, 2 on Frightened 2), and the level of what applied it when it is on an effect
 * (`@item.origin.level`). Grant resolution (Epic 1.4) will produce these; for now
 * they are supplied directly.
 */
export const RuleInPlay = z.strictObject({
  element: RuleElement,
  origin: Origin,
  rule: RuleIndex,
  itemLevel: Level.optional(),
  conditionValue: ConditionValue.optional(),
  originLevel: Level.optional(),
});

export type RuleInPlay = z.output<typeof RuleInPlay>;

/**
 * What `@item` references read: the level of the item a rule element is on, the value of the condition it is on, and
 * the level of what applied it.
 */
export interface ItemScope {
  readonly level: Level | undefined;
  readonly value: ConditionValue | undefined;
  readonly originLevel: Level | undefined;
}

/** The scope of a rule element on no item: a statistic's own formula, or a line the engine makes itself. */
export const NO_ITEM: ItemScope = { level: undefined, value: undefined, originLevel: undefined };

export function itemScopeOf({ itemLevel, conditionValue, originLevel }: RuleInPlay): ItemScope {
  return { level: itemLevel, value: conditionValue, originLevel };
}

/** A rule element in play, named by its entry and its position there: `<entry>#<rule>`. Stable across derivations. */
export const RuleId = z.string().brand<'RuleId'>();

export type RuleId = z.infer<typeof RuleId>;

export function ruleIdOf({ origin, rule }: RuleInPlay): RuleId {
  return RuleId.parse(`${origin.entry}#${rule}`);
}

/**
 * What a roll is made against: the traits of the spell, effect, hazard or action it resists. Each trait is a roll
 * option (`option:disease`, `option:fear`), so a line that reads one applies without the player claiming it.
 */
export interface RollContext {
  readonly traits: ReadonlyArray<Trait>;
  /** Roll options the source states outright, such as the `inflicts:frightened` a check in text carries. */
  readonly options?: ReadonlyArray<RollOption> | undefined;
  /** The spellshape feats applied to the cast, by slug, each making `spellshape:<slug>` present. */
  readonly applied?: ReadonlyArray<Slug> | undefined;
  /** The kind of finisher the Strike is, such as `perfect`, which makes `finisher:<kind>` present. */
  readonly finisher?: Slug | undefined;
  /** How the source reaches the roller (a melee Strike, a spell, a trap), each an `option:<delivery>`. None when absent. */
  readonly delivery?: ReadonlyArray<Delivery> | undefined;
}

/** How an attack or effect reaches the one rolling against it; each is the bare roll option packs read. */
export const Delivery = {
  Melee: 'melee',
  Ranged: 'ranged',
  Unarmed: 'unarmed',
  Bomb: 'bomb',
  Spell: 'spell',
  Trap: 'trap',
  Snare: 'snare',
  Attack: 'attack',
  DamagingEffect: 'damaging-effect',
  ForcedMovement: 'forced-movement',
} as const;

export type Delivery = (typeof Delivery)[keyof typeof Delivery];

/** The namespace a pack's bare Foundry roll options are filed under (`option:disease`), where source traits land. */
const CONTEXT_NAMESPACE = 'option';

/** The namespace of the roll option a Strike made as a finisher has: `finisher:perfect`. */
const FINISHER = 'finisher';

/** The namespace of the roll option each spellshape applied to a cast has: `spellshape:consecrate-spell`. */
const CAST_FEAT = 'spellshape';

/** The roll options `context` makes present: its traits, deliveries, spellshapes and finisher, and those stated. */
export function contextOptions({
  traits,
  delivery = [],
  applied = [],
  finisher,
  options = [],
}: RollContext): ReadonlyArray<RollOption> {
  const named = [...traits, ...delivery].map((name) => `${CONTEXT_NAMESPACE}:${name}`);
  const spells = applied.map((slug) => `${CAST_FEAT}:${slug}`);
  const finishing = finisher === undefined ? [] : [`${FINISHER}:${finisher}`];

  return [...[...named, ...spells, ...finishing].map((option) => RollOption.parse(option)), ...options];
}

/** The rule elements in play and the roll options their predicates are tested against. */
export interface ModifierInputs {
  readonly rules: ReadonlyArray<RuleInPlay>;
  readonly facts: PredicateFacts;
  /**
   * The rules whose situation a roll says holds: a modifier or adjustment whose predicate depends on facts nobody
   * supplied counts as holding when it is here. One whose predicate is known to be false stays out. None when absent.
   */
  readonly situation?: ReadonlySet<RuleId>;
  /** What the roll is made against; its options are present for modifier lines and roll effects. None when absent. */
  readonly context?: RollContext | undefined;
}

/** No rule's situation is chosen: every predicate that depends on the situation stays conditional. */
export const NO_SITUATION: ReadonlySet<RuleId> = new Set();

/** No rules, so no predicate reads the facts or their namespace table. */
export const NO_MODIFIERS: ModifierInputs = { rules: [], facts: new PredicateFacts([], new Map()) };

/** The inventory item an origin starts at, when it starts at one. */
export function inventoryItemOf(origin: Origin | undefined): InventoryItemId | undefined {
  const [hop] = origin?.hops ?? [];

  return hop?.kind === OriginHopKind.Inventory ? hop.item : undefined;
}
