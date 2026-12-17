import { FormulaValue } from '@pioneer/rules/formula';
import { Truth } from '@pioneer/rules/predicate';
import { DamageProperty, RuleElementKey, RuleNumber } from '@pioneer/rules/rule-elements';
import type {
  DamageAlterationElement,
  DamageDiceCategory,
  DamageDiceElement,
  ModifierValue,
  RuleValue,
} from '@pioneer/rules/rule-elements';
import { DiceCount, RollOptionNamespace } from '@pioneer/rules/sdk';
import type { DamageType, DieSize, Origin } from '@pioneer/rules/sdk';

import type { StatisticContent } from './derive-statistics';
import { proficiencyBonuses } from './proficiency-bonuses';
import { itemScopeOf, ruleIdOf } from './rule-in-play';
import type { ModifierInputs, RuleId, RuleInPlay } from './rule-in-play';
import { changed, truthOf, valueOf } from './rule-value';
import { resolverFor } from './statistic-inputs';
import type { StatisticInputs } from './statistic-inputs';
import { attackPenalizedBy } from './strike-attack-penalty';
import type { AttackPenalty } from './strike-attack-penalty';
import { criticallyAffectedBy } from './strike-critical-effects';
import type { CriticalEffect } from './strike-critical-effects';
import { criticallyRangedBy } from './strike-critical-range';
import type { CriticalRange } from './strike-critical-range';
import { hitAffectedBy } from './strike-hit-effects';
import type { HitEffect } from './strike-hit-effects';
import { notedBy } from './strike-notes';
import type { StrikeNote } from './strike-notes';
import { isFlatSplash, splashFor } from './strike-splash';
import type { PendingSplash, RuleSplash } from './strike-splash';
import { ownsStrike, reaches } from './strike-targets';
import type { StrikeTargets } from './strike-targets';
import { weakenedBy } from './strike-weaknesses';
import type { CriticalWeakness } from './strike-weaknesses';

export { NoteRoll } from './strike-notes';

export type { StrikeNote } from './strike-notes';

export type { RuleSplash } from './strike-splash';

export type { CriticalEffect } from './strike-critical-effects';

export type { CriticalRange } from './strike-critical-range';

export type { CriticalWeakness } from './strike-weaknesses';

export type { StrikeTargets } from './strike-targets';

/** Dice a `DamageDice` element adds to a Strike's damage, on top of the weapon's. */
export interface ExtraDice {
  readonly count: DiceCount;
  readonly die: DieSize;
  readonly damageType: DamageType;
  /** `precision`, `persistent` or `splash`; undefined for ordinary damage. */
  readonly category: DamageDiceCategory | undefined;
  /** Rolled only on a critical hit. */
  readonly critical: boolean;
  /** The damage of its type ignores the target's resistance to it. */
  readonly ignoresResistance: boolean;
  readonly origin: Origin;
}

/** What a Strike's rule elements change about its dice, and the notes on its rolls. */
export interface StrikeRules {
  /** The weapon's dice after `DamageDice` and `DamageAlteration` elements change their number. */
  readonly dice: DiceCount;
  /** The weapon's damage type after elements override it. */
  readonly damageType: DamageType;
  readonly extra: ReadonlyArray<ExtraDice>;
  /** The flat splash damage the elements give, with the dice the Strike ends up rolling counted. */
  readonly splash: ReadonlyArray<RuleSplash>;
  /** The weaknesses a critical hit gives its target. */
  readonly weaknesses: ReadonlyArray<CriticalWeakness>;
  /** What a critical hit does besides its damage: conditions on the target, damage to others or to its armor. */
  readonly criticalEffects: ReadonlyArray<CriticalEffect>;
  readonly hitEffects: ReadonlyArray<HitEffect>;
  /** The natural roll from which a successful attack is a critical hit, when a rule lowers it (a keen weapon's 19). */
  readonly criticalRange: CriticalRange | undefined;
  /** The multiple attack penalty a `MultipleAttackPenalty` element sets, when one reaches the Strike (Flurry's -3). */
  readonly attackPenalty: AttackPenalty | undefined;
  readonly notes: ReadonlyArray<StrikeNote>;
  /**
   * The elements that would change the Strike if their situation held (the target is undead) and that no roll has
   * claimed; the player can claim them for a roll (`ModifierInputs.situation`).
   */
  readonly conditional: ReadonlyArray<RuleId>;
}

/** What a Strike's rule elements are read against, besides the rules and their facts. */
export interface StrikeScope {
  readonly statistics: StatisticContent;
  readonly character: StatisticInputs;
}

/** Where a predicate reads a weapon's own roll options (`item:group:sword`). */
const ITEM_NAMESPACE = RollOptionNamespace.parse('item');

/** What a number of dice or an amount of change is read as: its value, or why it has none. */
type Reader = (rule: RuleInPlay, value: DiceCount | ModifierValue | RuleValue) => RuleNumber | undefined;

function readerFor({ rules, facts }: ModifierInputs, { statistics, character }: StrikeScope): Reader {
  const proficiency = proficiencyBonuses(statistics.proficiencyBonus, { rules, facts, level: character.level });

  return (rule, value) => {
    const number = RuleNumber.safeParse(value);

    if (number.success) {
      return number.data;
    }

    const resolve = resolverFor({ inputs: character, proficiency }, (): undefined => undefined, {
      item: itemScopeOf(rule),
    });

    const outcome = valueOf(value, resolve);

    return outcome.ok ? outcome.value : undefined;
  };
}

function diceOf(read: Reader, rule: RuleInPlay, value: DiceCount | RuleValue): DiceCount | undefined {
  const given = read(rule, value);

  return given === undefined ? undefined : DiceCount.parse(Math.max(0, Math.floor(given)));
}

/** The dice and type of a weapon's damage, as elements change them. */
interface DiceAndType {
  readonly dice: DiceCount;
  readonly damageType: DamageType;
}

/** `current` as a `DamageAlteration` changes it; unchanged when its amount has no value or the result is out of range. */
function altered(
  current: DiceAndType,
  { element, rule }: { readonly element: DamageAlterationElement; readonly rule: RuleInPlay },
  read: Reader,
): DiceAndType {
  if (element.property === DamageProperty.DamageType) {
    return { ...current, damageType: element.value };
  }

  const amount = read(rule, element.value);

  const result =
    amount === undefined
      ? undefined
      : changed(element.mode, FormulaValue.parse(current.dice), RuleNumber.parse(amount));

  return result === undefined ? current : { ...current, dice: DiceCount.parse(Math.max(0, result)) };
}

/** The dice a `DamageDice` element adds of its own, when it names a die. */
function extraOf(
  { rule, element }: { readonly rule: RuleInPlay; readonly element: DamageDiceElement },
  damageType: DamageType,
  read: Reader,
): Array<ExtraDice> {
  if (element.dieSize === undefined) {
    return [];
  }

  const count = element.diceNumber === undefined ? DiceCount.parse(1) : diceOf(read, rule, element.diceNumber);

  return count === undefined
    ? []
    : [
        {
          count,
          die: element.dieSize,
          damageType: element.damageType ?? damageType,
          category: element.category,
          critical: element.critical === true,
          ignoresResistance: element.ignoreResistance === true,
          origin: rule.origin,
        },
      ];
}

/** The flat splash `element` gives, if its amount has a value. */
function splashOf(
  { rule, element }: { readonly rule: RuleInPlay; readonly element: DamageDiceElement },
  damageType: DamageType,
  read: Reader,
): Array<PendingSplash> {
  const count = element.diceNumber === undefined ? DiceCount.parse(1) : diceOf(read, rule, element.diceNumber);

  return count === undefined
    ? []
    : [
        {
          count,
          perDie: element.perWeaponDie === true,
          damageType: element.damageType ?? damageType,
          origin: rule.origin,
        },
      ];
}

/** A Strike's rules as far as read: its dice and type so far, the extra dice and the notes found. */
interface Reading extends DiceAndType {
  readonly extra: ReadonlyArray<ExtraDice>;
  readonly splash: ReadonlyArray<PendingSplash>;
  readonly weaknesses: ReadonlyArray<CriticalWeakness>;
  readonly criticalEffects: ReadonlyArray<CriticalEffect>;
  readonly hitEffects: ReadonlyArray<HitEffect>;
  /** The natural roll from which a successful attack is a critical hit, when a rule lowers it (a keen weapon's 19). */
  readonly criticalRange: CriticalRange | undefined;
  readonly attackPenalty: AttackPenalty | undefined;
  readonly notes: ReadonlyArray<StrikeNote>;
  readonly conditional: ReadonlyArray<RuleId>;
}

/** `reading`'s dice plus `more`, when the element rolls with the Strike's die and does not change its size. */
function addedDice(reading: Reading, more: DiceCount | undefined, changes: boolean): DiceCount {
  return changes && more !== undefined ? DiceCount.parse(reading.dice + more) : reading.dice;
}

/** The damage type of `reading`, or the one `element` overrides it with when the element changes the dice. */
function changedType(reading: Reading, element: DamageDiceElement, changes: boolean): DamageType {
  return changes ? (element.override?.damageType ?? reading.damageType) : reading.damageType;
}

/** `reading` after a damage dice `element` of `rule` that reaches the Strike's damage. */
function withDamageDice(
  reading: Reading,
  { rule, element }: { readonly rule: RuleInPlay; readonly element: DamageDiceElement },
  using: { readonly targets: StrikeTargets; readonly read: Reader },
): Reading {
  const rolls = using.targets.die !== undefined;
  const more = element.diceNumber === undefined ? undefined : diceOf(using.read, rule, element.diceNumber);

  if (isFlatSplash(element)) {
    return rolls
      ? { ...reading, splash: [...reading.splash, ...splashOf({ rule, element }, reading.damageType, using.read)] }
      : reading;
  }

  const changes = rolls && element.dieSize === undefined;

  return {
    ...reading,
    dice: addedDice(reading, more, changes),
    damageType: changedType(reading, element, changes),
    extra: [...reading.extra, ...extraOf({ rule, element }, reading.damageType, using.read)],
  };
}

/** `reading` after `rule`, which applies when its predicate holds and its selectors reach the Strike's rolls. */
function applied(
  reading: Reading,
  rule: RuleInPlay,
  using: { readonly targets: StrikeTargets; readonly read: Reader },
): Reading {
  const { element } = rule;
  const { targets } = using;
  const rolls = targets.die !== undefined;

  if (
    element.key === RuleElementKey.DamageDice &&
    reaches(element.selectors, targets.damage, ownsStrike(rule, targets))
  ) {
    return withDamageDice(reading, { rule, element }, using);
  }

  if (
    element.key === RuleElementKey.DamageAlteration &&
    rolls &&
    reaches(element.selectors, targets.damage, ownsStrike(rule, targets))
  ) {
    return { ...reading, ...altered(reading, { element, rule }, using.read) };
  }

  return {
    ...reading,
    notes: notedBy(reading.notes, rule, targets),
    weaknesses: weakenedBy(reading.weaknesses, rule, targets),
    criticalEffects: criticallyAffectedBy(reading.criticalEffects, rule, targets),
    hitEffects: hitAffectedBy(reading.hitEffects, rule, targets),
    criticalRange: criticallyRangedBy(reading.criticalRange, rule, targets),
    attackPenalty: attackPenalizedBy(reading.attackPenalty, rule, using),
  };
}

/** What the Strike's rules add to a Reading: extra dice, splash, notes, weaknesses and critical effects. */
const GIVEN = ['extra', 'splash', 'notes', 'weaknesses', 'criticalEffects', 'hitEffects'] as const;

/** Whether `after` differs from `before` in what the Strike's rules give: rules only add to those, so more of them is a change. */
function changedBy(before: Reading, after: Reading): boolean {
  return (
    after.dice !== before.dice ||
    after.damageType !== before.damageType ||
    after.criticalRange?.natural !== before.criticalRange?.natural ||
    after.attackPenalty?.second !== before.attackPenalty?.second ||
    GIVEN.some((given) => after[given].length !== before[given].length)
  );
}

/**
 * What the rule elements in play change about one Strike. An element whose predicate holds applies. One that depends
 * on the situation (the target is undead) applies when a roll has claimed it (`ModifierInputs.situation`); otherwise
 * it gives nothing, and is listed in `conditional` if it would have changed the Strike. `DamageDice` with a `dieSize` adds dice of its
 * own; without one it adds to the weapon's dice, or overrides their type. `DamageAlteration` changes the weapon's dice
 * number or type. Elements apply in the order found. A weapon with no die rolls flat damage, which neither changes.
 * A `Note` comes back with the roll it reaches, a `CriticalSpecialization` as the group's critical hit note, and a
 * `CriticalWeakness` or `CriticalEffect` as what a critical hit does, a `HitEffect` as what a hit does to its target.
 */
export function strikeRules(inputs: ModifierInputs, scope: StrikeScope, targets: StrikeTargets): StrikeRules {
  const using = { targets, read: readerFor(inputs, scope) };

  const start: Reading = {
    dice: targets.dice,
    damageType: targets.damageType,
    extra: [],
    splash: [],
    notes: [],
    weaknesses: [],
    criticalEffects: [],
    hitEffects: [],
    criticalRange: undefined,
    attackPenalty: undefined,
    conditional: [],
  };

  let reading = start;
  // Every element is read against the Strike's weapon under `item:` (`item:trait:finesse`), as Foundry reads a Strike's.
  const facts = inputs.facts.withNamespace(ITEM_NAMESPACE, targets.rollOptions ?? []);

  for (const rule of inputs.rules) {
    const truth = truthOf(rule.element.predicate, facts);
    const claimed = truth === Truth.Unknown && inputs.situation?.has(ruleIdOf(rule)) === true;

    if (truth === Truth.True || claimed) {
      reading = applied(reading, rule, using);
    } else if (truth === Truth.Unknown) {
      const would = applied(reading, rule, using);
      reading = changedBy(reading, would)
        ? { ...reading, conditional: [...reading.conditional, ruleIdOf(rule)] }
        : reading;
    }
  }

  return { ...reading, splash: reading.splash.flatMap((pending) => splashFor(pending, reading.dice)) };
}
