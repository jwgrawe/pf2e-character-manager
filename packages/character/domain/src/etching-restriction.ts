import { ArmorCategory } from '@pioneer/rules/rule-elements';
import { ArmorGroup, ContentKind, DamageType, entrySlug, Slug } from '@pioneer/rules/sdk';
import type { ArmorItemCategory, EntrySlug, EtchingRestriction } from '@pioneer/rules/sdk';

import type { ItemEntry } from './inventory-content';

type WeaponEntry = Extract<ItemEntry, { readonly kind: typeof ContentKind.Weapon }>;

type ArmorEntry = Extract<ItemEntry, { readonly kind: typeof ContentKind.Armor }>;

type WeaponCheck = (weapon: WeaponEntry) => boolean;

type ArmorCheck = (armor: ArmorEntry) => boolean;

/** Versatile traits, by the damage type each adds. */
const VERSATILE: ReadonlyMap<string, DamageType> = new Map([
  ['versatile-b', DamageType.Bludgeoning],
  ['versatile-p', DamageType.Piercing],
  ['versatile-s', DamageType.Slashing],
]);

/** The damage types a weapon deals: its own, and any its versatile traits add. */
function damageTypes(weapon: WeaponEntry): ReadonlySet<DamageType> {
  const added = weapon.traits.flatMap((trait) => {
    const type = VERSATILE.get(trait);

    return type === undefined ? [] : [type];
  });

  return new Set([weapon.data.damage.damageType, ...added]);
}

/** A ranged weapon has a range increment; a thrown melee weapon has its range in its `thrown-<n>` trait instead. */
function isMelee(weapon: WeaponEntry): boolean {
  return weapon.data.range === undefined;
}

function deals(weapon: WeaponEntry, ...types: ReadonlyArray<DamageType>): boolean {
  const dealt = damageTypes(weapon);

  return types.some((type) => dealt.has(type));
}

const WEAPON_CHECKS: ReadonlyMap<string, WeaponCheck> = new Map<string, WeaponCheck>([
  ['melee', isMelee],
  ['thrown', (weapon) => weapon.traits.some((trait) => trait === 'thrown' || trait.startsWith('thrown-'))],
  ['bludgeoning', (weapon) => deals(weapon, DamageType.Bludgeoning)],
  ['slashing-melee', (weapon) => isMelee(weapon) && deals(weapon, DamageType.Slashing)],
  [
    'piercing-or-slashing-melee',
    (weapon) => isMelee(weapon) && deals(weapon, DamageType.Piercing, DamageType.Slashing),
  ],
  ['piercing-or-slashing', (weapon) => deals(weapon, DamageType.Piercing, DamageType.Slashing)],
  ['clan-dagger', (weapon) => weapon.data.baseItem === 'clan-dagger'],
]);

/** The armour groups made of metal. */
const METAL: ReadonlySet<ArmorGroup> = new Set([ArmorGroup.Chain, ArmorGroup.Composite, ArmorGroup.Plate]);

function isMetal(armor: ArmorEntry): boolean {
  return armor.data.group !== undefined && METAL.has(armor.data.group);
}

function isCategory(armor: ArmorEntry, ...categories: ReadonlyArray<ArmorItemCategory>): boolean {
  return categories.includes(armor.data.category);
}

const ARMOR_CHECKS: ReadonlyMap<string, ArmorCheck> = new Map<string, ArmorCheck>([
  ['light', (armor) => isCategory(armor, ArmorCategory.Light)],
  ['heavy', (armor) => isCategory(armor, ArmorCategory.Heavy)],
  ['metal', isMetal],
  ['medium-or-heavy', (armor) => isCategory(armor, ArmorCategory.Medium, ArmorCategory.Heavy)],
  ['medium-or-heavy-metal', (armor) => isCategory(armor, ArmorCategory.Medium, ArmorCategory.Heavy) && isMetal(armor)],
  [
    'light-or-medium-nonmetal',
    (armor) => isCategory(armor, ArmorCategory.Light, ArmorCategory.Medium) && !isMetal(armor),
  ],
]);

/** "without-unholy-rune": the item must lack the property rune whose entry slug is `rune:unholy`. */
const WITHOUT_RUNE = /^without-(?<rune>[a-z0-9-]+)-rune$/u;

/**
 * Whether `entry` meets a property rune's etching restriction, for each restriction the content importer writes:
 * melee or thrown weapons, weapons by damage type (versatile traits count), a clan dagger, and armour by category
 * and metal (chain, composite and plate), and a weapon without a given rune (`without-<rune>-rune`, read against
 * `etched`, the entry slugs of the property runes already on it). A restriction with no check here is not refused.
 */
export function meetsRestriction(
  entry: ItemEntry | undefined,
  restriction: EtchingRestriction | undefined,
  etched: ReadonlySet<EntrySlug> = new Set(),
): boolean {
  if (restriction === undefined) {
    return true;
  }

  const lacked = WITHOUT_RUNE.exec(restriction)?.groups?.['rune'];

  if (lacked !== undefined) {
    return !etched.has(entrySlug(ContentKind.Rune, Slug.parse(lacked)));
  }

  if (entry?.kind === ContentKind.Weapon) {
    return WEAPON_CHECKS.get(restriction)?.(entry) ?? true;
  }

  if (entry?.kind === ContentKind.Armor) {
    return ARMOR_CHECKS.get(restriction)?.(entry) ?? true;
  }

  return true;
}
