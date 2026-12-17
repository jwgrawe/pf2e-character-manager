import { FAVORED_WEAPON, ModifierTarget } from '@pioneer/rules/rule-elements';
import {
  DamageException,
  DamageType,
  DiceCount,
  Modifier,
  Proficiency,
  RollOptionTail,
  Selector,
  Trait,
} from '@pioneer/rules/sdk';
import type { DamageAmount, DieSize, PersistentDamage } from '@pioneer/rules/sdk';

import { strikesUnderForm } from './battle-form-strikes';
import type { ModifierInputs, RuleId } from './rule-in-play';
import type { WeaponInputs } from './source-inputs';
import type { StatisticResult } from './statistic-result';
import type { AttackPenalty } from './strike-attack-penalty';
import type { CriticalEffect } from './strike-critical-effects';
import type { CriticalRange } from './strike-critical-range';
import type { HitEffect } from './strike-hit-effects';
import { strikeRules } from './strike-rules';
import type { ExtraDice, RuleSplash, StrikeNote, StrikeRules, StrikeScope } from './strike-rules';
import type { CriticalWeakness } from './strike-weaknesses';

/** The family each weapon's attack roll is derived under: `strike:<weapon slug>`. */
const ATTACK = 'strike';

/** The family each weapon's flat damage is derived under: `strike-damage:<weapon slug>`. */
const DAMAGE = 'strike-damage';

/**
 * A Strike's damage before its roll: the dice its weapon rolls (a striking rune adds more), their type, and the flat
 * bonus the weapon's `strike-damage` statistic gives, with its breakdown. A weapon with no die does flat damage:
 * `dice` is that amount and `die` is absent (a blowgun's 1 piercing).
 */
export interface StrikeDamage {
  readonly dice: DiceCount;
  readonly die: DieSize | undefined;
  readonly damageType: DamageType;
  /** A bomb's persistent damage ("1d6 fire"), which neither the flat bonus nor a striking rune changes. */
  /** Dice that `DamageDice` elements add on top of the weapon's, each with its type and category. */
  readonly extra: ReadonlyArray<ExtraDice>;
  readonly persistent: PersistentDamage | undefined;
  /** A bomb's splash damage, of the damage's type, dealt to creatures near its target; no bonus adds to it. */
  readonly splash: DamageAmount | undefined;
  /** Flat splash damage that `DamageDice` elements give (a shockwave rune's), each of its own type. */
  readonly ruleSplash: ReadonlyArray<RuleSplash>;
  /**
   * The materials and property runes the damage counts as (the Strike's, after item alterations and adjustments), which
   * a weakness or resistance with exceptions reads (`applyDamage`'s `counts`).
   */
  readonly counts: ReadonlyArray<DamageException>;
  /** The `strike-damage:<slug>` statistic: Strength and whatever else adds to damage. Undefined if not derived. */
  readonly bonus: StatisticResult | undefined;
}

/** The multiple attack penalty on a second and a third attack in a turn, as modifiers (-5 and -10; -4 and -8 agile). */
export interface MultipleAttackPenalty {
  readonly second: Modifier;
  readonly third: Modifier;
}

/** One Strike: its weapon, its attack roll, its damage and its multiple attack penalty. */
export interface Strike {
  readonly weapon: WeaponInputs;
  /** The `strike:<slug>` statistic; undefined when the definition is not in the registry. */
  readonly attack: StatisticResult | undefined;
  /** Undefined for a weapon that does no damage (a glue bomb). */
  readonly damage: StrikeDamage | undefined;
  /** The `Note` elements that reach the attack or damage roll. */
  readonly notes: ReadonlyArray<StrikeNote>;
  /** The weaknesses a critical hit with this Strike gives its target (`CriticalWeakness` elements). */
  readonly weaknesses: ReadonlyArray<CriticalWeakness>;
  /** What a critical hit with this Strike does besides its damage (`CriticalEffect` elements). */
  readonly criticalEffects: ReadonlyArray<CriticalEffect>;
  /** What a hit with this Strike does to its target (`HitEffect` elements). */
  readonly hitEffects: ReadonlyArray<HitEffect>;
  /** The natural roll from which a successful attack is a critical hit, when a rule lowers it (`CriticalRange` elements). */
  readonly criticalRange: CriticalRange | undefined;
  /** The rule elements that would change this Strike if a roll claimed their situation (`StrikeRules.conditional`). */
  readonly conditional: ReadonlyArray<RuleId>;
  readonly map: MultipleAttackPenalty;
}

const AGILE = Trait.parse('agile');

const NORMAL_SECOND = Modifier.parse(-5);
const NORMAL_THIRD = Modifier.parse(-10);
const AGILE_SECOND = Modifier.parse(-4);
const AGILE_THIRD = Modifier.parse(-8);

const NORMAL_MAP: MultipleAttackPenalty = { second: NORMAL_SECOND, third: NORMAL_THIRD };
const AGILE_MAP: MultipleAttackPenalty = { second: AGILE_SECOND, third: AGILE_THIRD };

/** The penalty a weapon's later attacks take: -5 and -10, or -4 and -8 for an agile weapon (Player Core). */
export function multipleAttackPenalty(weapon: WeaponInputs): MultipleAttackPenalty {
  return weapon.traits.includes(AGILE) ? AGILE_MAP : NORMAL_MAP;
}

/** `weapon`'s penalty, or the gentler one a `MultipleAttackPenalty` element gives (Flurry's -3 and -6); the third takes twice the second. */
function penaltyWith(weapon: WeaponInputs, given: AttackPenalty | undefined): MultipleAttackPenalty {
  const normal = multipleAttackPenalty(weapon);

  return given === undefined || given.second <= normal.second
    ? normal
    : { second: Modifier.parse(given.second), third: Modifier.parse(given.second * 2) };
}

/** The dice a weapon rolls: its own, and a striking rune's grade more when it rolls a die at all. */
export function damageDice(weapon: WeaponInputs): DiceCount | undefined {
  const { damage, striking = 0 } = weapon;

  if (damage === undefined || (damage.dice === 0 && damage.die === undefined)) {
    return undefined;
  }

  return DiceCount.parse(damage.die === undefined ? damage.dice : damage.dice + striking);
}

/** The rule elements in play and what they are read against, so a Strike takes the dice and notes they give. */
export interface StrikeRulesInput {
  readonly inputs: ModifierInputs;
  readonly scope: StrikeScope;
  /** The situations claimed for each Strike's next roll, by its attack selector (`strike:<slug>`), counted on top of `inputs.situation`. */
  readonly situations?: ReadonlyMap<Selector, ReadonlySet<RuleId>> | undefined;
}

/** The selectors and domains of a weapon's attack roll, as Foundry names them, and `picked:<flag>-attack` for each pick of it. */
function attackTargets(weapon: WeaponInputs): ReadonlySet<ModifierTarget> {
  const { slug, picked = [] } = weapon;
  const picks = picked.map((flag) => `picked:${flag}-attack`);

  return new Set(
    [`${ATTACK}:${slug}`, ATTACK, `${slug}-attack`, 'attack', 'attack-roll', 'strike-attack-roll', ...picks].map(
      (target) => ModifierTarget.parse(target),
    ),
  );
}

/** The selectors and domains of a weapon's damage roll, as Foundry names them. */
function damageTargets(weapon: WeaponInputs): ReadonlySet<ModifierTarget> {
  const { slug, picked = [] } = weapon;
  const picks = picked.map((flag) => `picked:${flag}-damage`);

  return new Set(
    [`${DAMAGE}:${slug}`, DAMAGE, `${slug}-damage`, 'damage', ...picks].map((target) => ModifierTarget.parse(target)),
  );
}

const RANKS: ReadonlyArray<Proficiency> = Object.values(Proficiency);

/**
 * The roll option of the character's proficiency with the weapon (`proficiency:rank:2`, which a predicate reads as
 * `item:proficiency:rank`, untrained 0 to legendary 4): its category's rank, or the best of that, the favoured weapon rank
 * for a favoured weapon and the rank of each `MartialProficiency` that covers it.
 */
function proficiencyOption(weapon: WeaponInputs, scope: StrikeScope): RollOptionTail {
  const { ranks } = scope.character;

  const selectors = [
    Selector.parse(`attack:${weapon.category}`),
    ...(weapon.favored === true ? [FAVORED_WEAPON] : []),
    ...(weapon.proficiencies ?? []),
  ];

  const reached = selectors.map((selector) => RANKS.indexOf(ranks.get(selector) ?? Proficiency.Untrained));

  return RollOptionTail.parse(`proficiency:rank:${Math.max(...reached)}`);
}

/** What the rule elements in play change about the weapon's Strike: its dice, extra dice and notes. */
function rulesOf(weapon: WeaponInputs, rules: StrikeRulesInput | undefined): StrikeRules | undefined {
  if (rules === undefined) {
    return undefined;
  }

  const { damage } = weapon;
  const claimed = rules.situations?.get(Selector.parse(`${ATTACK}:${weapon.slug}`));

  const inputs: ModifierInputs =
    claimed === undefined
      ? rules.inputs
      : { ...rules.inputs, situation: new Set([...(rules.inputs.situation ?? []), ...claimed]) };

  return strikeRules(inputs, rules.scope, {
    dice: damageDice(weapon) ?? DiceCount.parse(0),
    die: damage?.die,
    damageType: damage?.damageType ?? DamageType.Bludgeoning,
    attack: attackTargets(weapon),
    damage: damageTargets(weapon),
    origin: weapon.origin,
    group: weapon.group,
    rollOptions: [...(weapon.rollOptions ?? []), proficiencyOption(weapon, rules.scope)],
  });
}

function damageOf(
  weapon: WeaponInputs,
  results: ReadonlyMap<Selector, StatisticResult>,
  changes: StrikeRules | undefined,
): StrikeDamage | undefined {
  const dice = damageDice(weapon);

  if (dice === undefined || weapon.damage === undefined) {
    return undefined;
  }

  const { die, damageType, persistent } = weapon.damage;

  return {
    dice: changes?.dice ?? dice,
    die,
    damageType: changes?.damageType ?? damageType,
    extra: changes?.extra ?? [],
    persistent,
    splash: weapon.splash,
    ruleSplash: changes?.splash ?? [],
    counts: [...(weapon.materials ?? []), ...(weapon.propertyRunes ?? [])].map((each) => DamageException.parse(each)),
    bonus: results.get(Selector.parse(`${DAMAGE}:${weapon.slug}`)),
  };
}

/**
 * Each weapon's Strike (rules-engine.md, step 7), in the weapons' order: the attack and flat damage statistics
 * `deriveStatistics` made for it, its dice and its multiple attack penalty. With `rules`, the dice and notes that
 * `DamageDice`, `DamageAlteration` and `Note` elements in play give (`strikeRules`). A battle form in force replaces the weapons' Strikes with its own (`strikesUnderForm`).
 */
export function deriveStrikes(
  derivedWeapons: ReadonlyArray<WeaponInputs>,
  derivedResults: ReadonlyMap<Selector, StatisticResult>,
  rules?: StrikeRulesInput,
): ReadonlyArray<Strike> {
  const { weapons, results } =
    rules === undefined
      ? { weapons: derivedWeapons, results: derivedResults }
      : strikesUnderForm({ weapons: derivedWeapons, results: derivedResults }, rules);

  return weapons.map((weapon): Strike => {
    const changes = rulesOf(weapon, rules);

    return {
      weapon,
      attack: results.get(Selector.parse(`${ATTACK}:${weapon.slug}`)),
      damage: damageOf(weapon, results, changes),
      notes: changes?.notes ?? [],
      weaknesses: changes?.weaknesses ?? [],
      criticalEffects: changes?.criticalEffects ?? [],
      hitEffects: changes?.hitEffects ?? [],
      criticalRange: changes?.criticalRange,
      conditional: changes?.conditional ?? [],
      map: penaltyWith(weapon, changes?.attackPenalty),
    };
  });
}
