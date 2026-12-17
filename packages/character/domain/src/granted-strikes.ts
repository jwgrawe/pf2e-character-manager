import { alterItem, FIST_DAMAGE, FIST_TRAITS, NO_MODIFIERS } from '@pioneer/rules/engine';
import { FormulaValue } from '@pioneer/rules/formula';
import type { ModifierInputs, WeaponInputs } from '@pioneer/rules/engine';
import type { GrantResolution } from '@pioneer/rules/grants';
import { evaluatePredicate, Truth } from '@pioneer/rules/predicate';
import { NumericItemProperty, RuleElementKey, WeaponCategory } from '@pioneer/rules/rule-elements';
import type { StrikeElement } from '@pioneer/rules/rule-elements';
import { BaseWeapon, OriginHopKind, RollOptionTail, Slug, WeaponGroup } from '@pioneer/rules/sdk';
import type { Origin } from '@pioneer/rules/sdk';

import { dieOf, facesOf, gradeOf } from './item-alteration-inputs';

/** A fist's base, which a deity may favour (Irori's). */
const FIST = BaseWeapon.parse('fist');

/** A Strike element in play and where it came from. */
interface GivenStrike {
  readonly element: StrikeElement;
  readonly origin: Origin;
}

function fistStrike(origin: Origin, favored: ReadonlySet<BaseWeapon>): WeaponInputs {
  return {
    slug: Slug.parse(FIST),
    category: WeaponCategory.Unarmed,
    // Player Core, "Unarmed Attacks": unarmed attacks are in the brawling group.
    group: WeaponGroup.Brawling,
    traits: FIST_TRAITS,
    damage: FIST_DAMAGE,
    favored: favored.has(FIST),
    origin,
  };
}

/** The attack an element of its own gives; undefined while it lacks what makes one (the schema rules that out). */
function ownStrike({ element, origin }: GivenStrike): WeaponInputs | undefined {
  const { slug, category, group, damage, traits = [], range, display } = element;

  return slug === undefined || category === undefined
    ? undefined
    : { slug, category, group, traits, range, damage, label: display?.label, origin };
}

/**
 * The roll options of a granted Strike, as a held weapon's are, so an alteration of weapons reaches it and a predicate
 * on the Strike reads its traits (`item:trait:finesse`).
 */
function strikeRollOptions(strike: WeaponInputs): ReadonlyArray<RollOptionTail> {
  const { slug, category, group, range, traits, damage } = strike;

  return [
    'type:weapon',
    `slug:${slug}`,
    `category:${category}`,
    ...(group === undefined ? [] : [`group:${group}`]),
    range === undefined ? 'melee' : 'ranged',
    ...(category === WeaponCategory.Unarmed ? ['unarmed'] : []),
    ...traits.map((trait) => `trait:${trait}`),
    'equipped',
    ...(damage === undefined ? [] : [`damage:type:${damage.damageType}`]),
  ].map((option) => RollOptionTail.parse(option));
}

/**
 * `strike` with the potency and striking grades the `ItemAlteration` elements in play give it (Automatic Bonus
 * Progression), and the damage die they make it roll (Powerful Fist's d6 fist).
 */
function altered(strike: WeaponInputs, rules: ModifierInputs): WeaponInputs {
  const faces = facesOf(strike.damage?.die);
  const item = alterItem(rules, {
    rollOptions: strikeRollOptions(strike),
    numbers: new Map(faces === undefined ? [] : [[NumericItemProperty.DamageDiceFaces, FormulaValue.parse(faces)]]),
    traits: strike.traits,
    damageType: undefined,
    materials: [],
    propertyRunes: [],
  });

  return {
    ...strike,
    rollOptions: item.rollOptions,
    potency: gradeOf(item, NumericItemProperty.Potency),
    striking: gradeOf(item, NumericItemProperty.Striking),
    ...(strike.damage === undefined ? {} : { damage: { ...strike.damage, die: dieOf(item, strike.damage.die) } }),
    ...(item.problems === undefined || item.problems.length === 0 ? {} : { alterationProblems: item.problems }),
  };
}

/** The slot of the build's root every character has; the basic fist is put down to it when no element gives one. */
const ANCESTRY_ROOT = 'ancestry';

/**
 * Where the fist every character has comes from when no `Strike` element gives it (Player Core, "Unarmed Attacks"):
 * the ancestry the build starts from, or else its first root pick. Undefined for a build with no root picked yet.
 */
function basicUnarmedOrigin(items: GrantResolution['items']): Origin | undefined {
  const roots = items.filter(({ origin }) => origin.hops.length === 1 && origin.hops[0]?.kind === OriginHopKind.Choice);
  const ancestry = roots.find(({ origin }) => {
    const [hop] = origin.hops;

    return hop?.kind === OriginHopKind.Choice && String(hop.slot) === ANCESTRY_ROOT;
  });

  return (ancestry ?? roots[0])?.origin;
}

/**
 * The Strikes the character's grants give (ADR-0048): the fist every character has (Foundry pf2e's basic unarmed
 * attack), once however many `Strike` elements in their fist form give one, with the origin of the first the grants
 * list whose predicate holds, or else the build's ancestry (`basicUnarmedOrigin`); and an attack of its own for each
 * element that defines one, the first of a slug winning. A favoured weapon when the deity favours the fist. Each goes
 * through the `ItemAlteration` elements of `rules`.
 */
export function grantedStrikes(
  { items, facts }: GrantResolution,
  favored: ReadonlySet<BaseWeapon>,
  rules: () => ModifierInputs = () => NO_MODIFIERS,
): ReadonlyArray<WeaponInputs> {
  const given = items.flatMap(({ entry, origin }): Array<GivenStrike> =>
    entry.rules.flatMap((element) =>
      element.key === RuleElementKey.Strike &&
      (element.predicate === undefined || evaluatePredicate(element.predicate, facts) === Truth.True)
        ? [{ element, origin }]
        : [],
    ),
  );

  const fistOrigin = given.find(({ element }) => element.fist === true)?.origin ?? basicUnarmedOrigin(items);
  const own = given.flatMap((strike) => ownStrike(strike) ?? []);
  const taken = new Set<Slug>();

  const fist = fistOrigin === undefined ? [] : [fistStrike(fistOrigin, favored)];

  const strikes = [...fist, ...own].filter(({ slug }) => {
    const fresh = !taken.has(slug);
    taken.add(slug);

    return fresh;
  });

  if (strikes.length === 0) {
    return strikes;
  }

  const inPlay = rules();

  return strikes.map((strike) => altered(strike, inPlay));
}
