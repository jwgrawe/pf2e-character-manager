import { DamageType, DieSize, Trait, WeaponDamage } from '@pioneer/rules/sdk';

/** A fist's traits, as Foundry pf2e's `Strike` gives its fist. */
export const FIST_TRAITS: ReadonlyArray<Trait> = ['agile', 'finesse', 'nonlethal'].map((trait) => Trait.parse(trait));

/** A fist's damage, as Foundry pf2e's `Strike` gives its fist: 1d4 bludgeoning. */
export const FIST_DAMAGE: WeaponDamage = WeaponDamage.parse({
  dice: 1,
  die: DieSize.D4,
  damageType: DamageType.Bludgeoning,
});
