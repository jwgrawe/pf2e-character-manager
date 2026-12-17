import { FAVORED_WEAPON, WeaponCategory } from '@pioneer/rules/rule-elements';
import { Domain, Proficiency, RollOptionTail, Selector } from '@pioneer/rules/sdk';
import type { Attribute } from '@pioneer/rules/sdk';

import type { WeaponInputs } from './source-inputs';

/** The two rolls of a Strike. */
export const WeaponRoll = { Attack: 'attack', Damage: 'damage' } as const;

export type WeaponRoll = (typeof WeaponRoll)[keyof typeof WeaponRoll];

/** A weapon's own roll option naming its item's slug (`slug:longsword`), which a weapon's line slug may differ from. */
const ITEM_SLUG_OPTION = /^slug:(?<slug>[a-z0-9-]+)$/u;

/** A weapon's own roll option naming its base weapon (`base:longsword`). */
const BASE_OPTION = /^base:(?<base>[a-z0-9-]+)$/u;

function optionValue(weapon: WeaponInputs, pattern: RegExp, group: string): string | undefined {
  for (const option of weapon.rollOptions ?? []) {
    const found = pattern.exec(option)?.groups?.[group];

    if (found !== undefined) {
      return found;
    }
  }

  return undefined;
}

/**
 * The domains a weapon's attack or damage roll is in besides its family's own, as Foundry pf2e names them for a
 * character's Strike, so a rule element written for Foundry reaches it:
 * - `weapon-damage` or `unarmed-damage` (Weapon Specialization), `weapon-attack-roll` or `unarmed-attack-roll`;
 * - `melee-damage`, `melee-strike-damage`, `melee-attack-roll`, `melee-strike-attack-roll` (or `ranged-…`);
 * - `<slug>-damage` and `<slug>-attack` for the weapon's line and for its item and base weapon (`fist-damage`);
 * - `<group>-weapon-group-damage` and `<group>-weapon-group-attack`, `<base>-base-type-damage` and `-attack`;
 * - for the attack roll, `<attribute>-attack` for the attribute it is made with (`dex-attack`);
 * - `picked:<flag>-damage` or `picked:<flag>-attack` for each `ChoiceSet` that picked it (ADR-0075).
 * Duplicates are removed; the order is fixed so a definition's domains are stable.
 */
export function weaponDomains(weapon: WeaponInputs, roll: WeaponRoll, attribute?: Attribute): ReadonlyArray<Domain> {
  const unarmedOrWeapon = weapon.category === WeaponCategory.Unarmed ? 'unarmed' : 'weapon';
  const meleeOrRanged = weapon.range === undefined ? 'melee' : 'ranged';
  const itemSlug = optionValue(weapon, ITEM_SLUG_OPTION, 'slug');
  const base = optionValue(weapon, BASE_OPTION, 'base');
  const slugs = [weapon.slug, itemSlug, base].filter((each) => each !== undefined);
  const picked = weapon.picked ?? [];

  const names =
    roll === WeaponRoll.Damage
      ? [
          `${unarmedOrWeapon}-damage`,
          `${meleeOrRanged}-damage`,
          `${meleeOrRanged}-strike-damage`,
          ...slugs.map((slug) => `${slug}-damage`),
          ...(weapon.group === undefined ? [] : [`${weapon.group}-weapon-group-damage`]),
          ...(base === undefined ? [] : [`${base}-base-type-damage`]),
          ...picked.map((flag) => `picked:${flag}-damage`),
        ]
      : [
          `${unarmedOrWeapon}-attack-roll`,
          `${meleeOrRanged}-attack-roll`,
          `${meleeOrRanged}-strike-attack-roll`,
          ...slugs.map((slug) => `${slug}-attack`),
          ...(weapon.group === undefined ? [] : [`${weapon.group}-weapon-group-attack`]),
          ...(base === undefined ? [] : [`${base}-base-type-attack`]),
          ...(attribute === undefined ? [] : [`${attribute}-attack`]),
          ...picked.map((flag) => `picked:${flag}-attack`),
        ];

  return [...new Set(names)].flatMap((name) => {
    const parsed = Domain.safeParse(name);

    return parsed.success ? [parsed.data] : [];
  });
}

const RANKS: ReadonlyArray<Proficiency> = Object.values(Proficiency);

/**
 * The roll option of the character's proficiency with the weapon (`proficiency:rank:2`, which a predicate reads as
 * `item:proficiency:rank`, untrained 0 to legendary 4): its category's rank, or the best of that, the favoured weapon
 * rank for a favoured weapon and the rank of each `MartialProficiency` that covers it. Weapon Specialization reads it.
 */
export function weaponProficiencyOption(
  weapon: WeaponInputs,
  ranks: ReadonlyMap<Selector, Proficiency>,
): RollOptionTail {
  const selectors = [
    Selector.parse(`attack:${weapon.category}`),
    ...(weapon.favored === true ? [FAVORED_WEAPON] : []),
    ...(weapon.proficiencies ?? []),
  ];

  const reached = selectors.map((selector) => RANKS.indexOf(ranks.get(selector) ?? Proficiency.Untrained));

  return RollOptionTail.parse(`proficiency:rank:${Math.max(...reached)}`);
}
