// oxlint-disable max-lines -- every vitals element is read here against one shared reading, and the amount reader is exported for the effect summary
import { Truth } from '@pioneer/rules/predicate';
import { FastHealingType, RuleElementKey, SizeSteps } from '@pioneer/rules/rule-elements';
import type {
  CreatureSizeElement,
  FastHealingElement,
  HealingBonusElement,
  LoseHitPointsElement,
  ModifierValue,
  RuleValue,
  TempHPElement,
  TurnStartSaveElement,
} from '@pioneer/rules/rule-elements';
import { Feet, HitPoints, Size, SizeSchema } from '@pioneer/rules/sdk';
import type { DamageType, Origin } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';

import { battleFormInPlay } from './battle-form';
import type { FormInPlay } from './battle-form';
import type { StatisticContent } from './derive-statistics';
import { proficiencyBonuses } from './proficiency-bonuses';
import { itemScopeOf, NO_ITEM } from './rule-in-play';
import type { ItemScope, ModifierInputs, RuleInPlay } from './rule-in-play';
import { truthOf, valueOf } from './rule-value';
import { resolverFor } from './statistic-inputs';
import type { StatisticInputs } from './statistic-inputs';

/** Hit Points regained at the start of each turn, from the highest `FastHealing` element of one kind. */
export interface RecoveryInPlay {
  readonly type: ValueOf<typeof FastHealingType>;
  readonly amount: HitPoints;
  /** Damage of these types switches it off until the next turn; empty when nothing does. */
  readonly deactivatedBy: ReadonlyArray<DamageType>;
  /** Every element that gives this amount of this kind, in the order found. */
  readonly origins: ReadonlyArray<Origin>;
}

/** Temporary Hit Points elements give: the most any gives. */
export interface TemporaryHitPointsInPlay {
  readonly amount: HitPoints;
  /** Every element that gives this amount, in the order found. */
  readonly origins: ReadonlyArray<Origin>;
}

/** Hit Points a spell or effect adds to the first healing it gives: the most any element gives. */
interface HealingBonusInPlay {
  readonly amount: HitPoints;
  /** Every element that gives this amount, in the order found. */
  readonly origins: ReadonlyArray<Origin>;
}

/** A new save the character may attempt at the start of each turn against a hostile spell: what gives it. */
interface TurnStartSaveInPlay {
  /** Every element that gives it, in the order found. */
  readonly origins: ReadonlyArray<Origin>;
}

/** The character's size after its `CreatureSize` elements. */
export interface SizeInPlay {
  readonly size: Size;
  /** The size the character had before any element changed it. */
  readonly base: Size;
  readonly reach: Feet;
  /** Whether the gear grows or shrinks with the character: some element says so. */
  readonly resizeEquipment: boolean;
  /** Every element that changes the size, in the order found. */
  readonly origins: ReadonlyArray<Origin>;
  /** The battle form that sets the size the elements start from; absent when none does. */
  readonly form?: Origin;
}

/** Hit Points `LoseHitPoints` elements take: what they cost in all, and how much of it healing can't restore. */
export interface LostHitPointsInPlay {
  /** What every element costs, so what an effect costs when applied is the difference this makes. */
  readonly lost: HitPoints;
  /** The part of it that is not recoverable while the elements last: healing cannot lower damage below it. */
  readonly unrecoverable: HitPoints;
  /** Every element that costs Hit Points, in the order found. */
  readonly origins: ReadonlyArray<Origin>;
}

/** The size the worn and held gear takes: the character's size when an element resizes the gear with it and the size changed. */
export function gearSize(size: SizeInPlay | undefined): Size | undefined {
  return size?.resizeEquipment === true && size.size !== size.base ? size.size : undefined;
}

export interface VitalsInPlay {
  /** Fast healing, then regeneration; at most one of each. */
  readonly recovery: ReadonlyArray<RecoveryInPlay>;
  /** Absent when no element gives temporary Hit Points. */
  readonly temporaryHitPoints?: TemporaryHitPointsInPlay;
  /** Absent when no element gives temporary Hit Points again at the start of each turn (`events.onTurnStart`). */
  readonly renewedTemporaryHitPoints?: TemporaryHitPointsInPlay;
  /** Absent when no element adds Hit Points to healing from a spell or effect. */
  readonly healingBonus?: HealingBonusInPlay;
  /** Absent when no element gives a new save against a hostile spell at the start of a turn. */
  readonly turnStartSave?: TurnStartSaveInPlay;
  /** Absent when no element costs Hit Points. */
  readonly lostHitPoints?: LostHitPointsInPlay;
  /** Absent when no element changes the size. */
  readonly size?: SizeInPlay;
}

/** What an amount of Hit Points is read against. */
interface AmountScope {
  readonly statistics: StatisticContent;
  readonly character: StatisticInputs;
}

/** What the elements are read against besides the rules and facts. */
export interface VitalsScope extends AmountScope {
  /** The size the character has before any element: its ancestry's. */
  readonly size: Size;
}

const SIZES: ReadonlyArray<Size> = [Size.Tiny, Size.Small, Size.Medium, Size.Large, Size.Huge, Size.Gargantuan];

/** The reach a size gives a creature of normal build. */
const SIZE_REACH: Readonly<Record<Size, number>> = {
  [Size.Tiny]: 0,
  [Size.Small]: 5,
  [Size.Medium]: 5,
  [Size.Large]: 10,
  [Size.Huge]: 15,
  [Size.Gargantuan]: 20,
};

type Kind<Element extends RuleInPlay['element']> = RuleInPlay & { readonly element: Element };

/** The rules whose element `isKind` and whose predicate holds. */
function active<Element extends RuleInPlay['element']>(
  { rules, facts }: ModifierInputs,
  isKind: (element: RuleInPlay['element']) => element is Element,
): ReadonlyArray<Kind<Element>> {
  return rules.filter(
    (rule): rule is Kind<Element> => isKind(rule.element) && truthOf(rule.element.predicate, facts) === Truth.True,
  );
}

const isFastHealing = (element: RuleInPlay['element']): element is FastHealingElement =>
  element.key === RuleElementKey.FastHealing;

const isTempHp = (element: RuleInPlay['element']): element is TempHPElement => element.key === RuleElementKey.TempHP;

const isLoseHitPoints = (element: RuleInPlay['element']): element is LoseHitPointsElement =>
  element.key === RuleElementKey.LoseHitPoints;

const isHealingBonus = (element: RuleInPlay['element']): element is HealingBonusElement =>
  element.key === RuleElementKey.HealingBonus;

const isTurnStartSave = (element: RuleInPlay['element']): element is TurnStartSaveElement =>
  element.key === RuleElementKey.TurnStartSave;

const isCreatureSize = (element: RuleInPlay['element']): element is CreatureSizeElement =>
  element.key === RuleElementKey.CreatureSize;

/** `current` moved by `steps`, never below tiny, and never past `maximum` when growing. */
function stepped(current: Size, steps: SizeSteps, maximum: Size | undefined): Size {
  const from = SIZES.indexOf(current);
  const ceiling = maximum === undefined ? SIZES.length - 1 : Math.max(SIZES.indexOf(maximum), from);
  const to = steps < 0 ? Math.max(from + steps, 0) : Math.min(from + steps, ceiling);

  return SIZES[to] ?? current;
}

function reachOf(size: Size, reach: CreatureSizeElement['reach']): Feet {
  const given = SIZE_REACH[size];

  if (reach === undefined) {
    return Feet.parse(given);
  }

  if ('override' in reach) {
    return Feet.parse(reach.override);
  }

  return Feet.parse('upgrade' in reach ? Math.max(given, reach.upgrade) : given + reach.add);
}

interface Given {
  readonly amount: HitPoints;
  readonly origin: Origin;
  readonly deactivatedBy: ReadonlyArray<DamageType>;
}

/** The highest amount given, and every origin that gives it. */
interface Highest {
  readonly top: Given;
  readonly origins: ReadonlyArray<Origin>;
}

/** The highest of `given`, with the origin of every one that gives as much. */
function highest(given: ReadonlyArray<Given>): Highest | undefined {
  let top: Given | undefined = undefined;

  for (const each of given) {
    if (top === undefined || each.amount > top.amount) {
      top = each;
    }
  }

  const amount = top?.amount;

  return top === undefined
    ? undefined
    : {
        top,
        origins: given
          .values()
          .filter((each) => each.amount === amount)
          .map(({ origin }) => origin)
          .toArray(),
      };
}

/** The amount, origin and deactivators a rule gives, none when its formula has no value or the value is below 1. */
function givenBy(
  rule: Kind<FastHealingElement | HealingBonusElement | TempHPElement>,
  scope: AmountScope,
  rules: ModifierInputs,
): Array<Given> {
  const deactivatedBy = rule.element.key === RuleElementKey.FastHealing ? (rule.element.deactivatedBy ?? []) : [];
  const source = { value: rule.element.value, origin: rule.origin, item: itemScopeOf(rule), deactivatedBy };

  return givenFrom(source, { scope, rules });
}

/** What an amount is read against: the character and the rules in play. */
interface VitalsReading {
  readonly scope: AmountScope;
  readonly rules: ModifierInputs;
}

/** Where an amount comes from: its formula, what it is read against and the origin it is credited to. */
interface AmountSource {
  readonly value: ModifierValue | RuleValue;
  readonly origin: Origin;
  readonly item: ItemScope;
  readonly deactivatedBy: ReadonlyArray<DamageType>;
}

function givenFrom(
  { value, origin, item, deactivatedBy }: AmountSource,
  { scope, rules }: VitalsReading,
): Array<Given> {
  const proficiency = proficiencyBonuses(scope.statistics.proficiencyBonus, {
    rules: rules.rules,
    facts: rules.facts,
    level: scope.character.level,
  });

  const resolve = resolverFor({ inputs: scope.character, proficiency }, (): undefined => undefined, { item });
  const outcome = valueOf(value, resolve);

  if (!outcome.ok || outcome.value < 1) {
    return [];
  }

  return [{ amount: HitPoints.parse(outcome.value), origin, deactivatedBy }];
}

/** What the `LoseHitPoints` among the active rules cost, with the unrecoverable part; none when they cost nothing. */
function lostHitPoints(
  losing: ReadonlyArray<Kind<LoseHitPointsElement>>,
  reading: VitalsReading,
): LostHitPointsInPlay | undefined {
  const costs = losing.flatMap((rule) => {
    const source = { value: rule.element.value, origin: rule.origin, item: itemScopeOf(rule), deactivatedBy: [] };

    return givenFrom(source, reading).map(({ amount, origin }) => ({
      amount,
      origin,
      recoverable: rule.element.recoverable !== false,
    }));
  });

  const total = (pick: (cost: (typeof costs)[number]) => boolean): HitPoints =>
    HitPoints.parse(costs.filter((cost) => pick(cost)).reduce((sum, { amount }) => sum + amount, 0));

  return costs.length === 0
    ? undefined
    : {
        lost: total(() => true),
        unrecoverable: total(({ recoverable }) => !recoverable),
        origins: costs.map(({ origin }) => origin),
      };
}

/** What an amount of Hit Points is read against: the character and the rules in play. */
export interface AmountReading {
  readonly scope: AmountScope;
  readonly modifiers: ModifierInputs;
}

/** The Hit Points a rule's formula gives (fast healing, temporary Hit Points); none when it has no value or is below 1. */
export function hitPointsOf(rule: RuleInPlay, value: ModifierValue, reading: AmountReading): HitPoints | undefined {
  const source = { value, origin: rule.origin, item: itemScopeOf(rule), deactivatedBy: [] };

  return givenFrom(source, { scope: reading.scope, rules: reading.modifiers })[0]?.amount;
}

/** The size after `resizes`, in order, with the reach the last element that names one gives. */
function resized(
  resizes: ReadonlyArray<Kind<CreatureSizeElement>>,
  base: Size,
  form: FormInPlay | undefined,
): SizeInPlay {
  let size = form?.form.size ?? base;
  let reach: CreatureSizeElement['reach'] = undefined;

  for (const { element } of resizes) {
    const named = SizeSchema.safeParse(element.value);
    size = named.success ? named.data : stepped(size, SizeSteps.parse(element.value), element.maximumSize);
    reach = element.reach ?? reach;
  }

  const inPlay: SizeInPlay = {
    size,
    base,
    reach: reachOf(size, reach),
    resizeEquipment: resizes.some(({ element }) => element.resizeEquipment === true),
    origins: [...(form?.form.size === undefined ? [] : [form.origin]), ...resizes.map(({ origin }) => origin)],
  };

  return form?.form.size === undefined ? inPlay : { ...inPlay, form: form.origin };
}

/** The temporary Hit Points a battle form gives, credited to the form; none when it gives none or its formula has no value. */
function formTempHp(form: FormInPlay | undefined, reading: VitalsReading): Array<Given> {
  const value = form?.form.tempHP;

  return form === undefined || value === undefined
    ? []
    : givenFrom({ value, origin: form.origin, item: NO_ITEM, deactivatedBy: [] }, reading);
}

/**
 * What the character's `FastHealing`, `TempHP`, `LoseHitPoints`, `HealingBonus`, `TurnStartSave` and `CreatureSize` elements give. An element whose predicate fails or
 * depends on the situation gives nothing on the sheet, and one whose formula has no value, or a value below 1, is
 * ignored. Recovery and temporary Hit Points do not add up (Player Core): of each kind the highest counts, with every
 * element that gives it as an origin. Sizes apply in the order found, a named size setting it and a number of steps
 * moving it, never past the `maximumSize` it names; the reach is the last element's that names one, else the size's.
 * A battle form that names a size sets it first, and the elements then apply to that. A battle form’s temporary Hit Points
 * join the others, with the form as their origin.
 */
export function vitalsInPlay(inputs: ModifierInputs, scope: VitalsScope): VitalsInPlay {
  const healing = active(inputs, isFastHealing);

  const recovery = Object.values(FastHealingType).flatMap((type): Array<RecoveryInPlay> => {
    const found = highest(
      healing
        .filter(({ element }) => (element.type ?? FastHealingType.FastHealing) === type)
        .flatMap((rule) => givenBy(rule, scope, inputs)),
    );

    return found === undefined
      ? []
      : [{ type, amount: found.top.amount, deactivatedBy: found.top.deactivatedBy, origins: found.origins }];
  });

  const form = battleFormInPlay(inputs);

  const tempRules = active(inputs, isTempHp);

  const renewed = highest(
    tempRules
      .filter(({ element }) => element.events?.onTurnStart === true)
      .flatMap((rule) => givenBy(rule, scope, inputs)),
  );

  const temp = highest([
    ...tempRules
      .filter(({ element }) => element.events?.onCreate !== false)
      .flatMap((rule) => givenBy(rule, scope, inputs)),
    ...formTempHp(form, { scope, rules: inputs }),
  ]);

  const bonus = highest(active(inputs, isHealingBonus).flatMap((rule) => givenBy(rule, scope, inputs)));

  const lost = lostHitPoints(active(inputs, isLoseHitPoints), { scope, rules: inputs });

  const spellSaves = active(inputs, isTurnStartSave);

  const resizes = active(inputs, isCreatureSize);

  const warmed: VitalsInPlay = {
    recovery,
    ...(temp !== undefined && { temporaryHitPoints: { amount: temp.top.amount, origins: temp.origins } }),
    ...(renewed !== undefined && {
      renewedTemporaryHitPoints: { amount: renewed.top.amount, origins: renewed.origins },
    }),
    ...(bonus !== undefined && { healingBonus: { amount: bonus.top.amount, origins: bonus.origins } }),
    ...(lost !== undefined && { lostHitPoints: lost }),
    ...(spellSaves.length > 0 && { turnStartSave: { origins: spellSaves.map(({ origin }) => origin) } }),
  };

  return resizes.length === 0 && form?.form.size === undefined
    ? warmed
    : { ...warmed, size: resized(resizes, scope.size, form) };
}
