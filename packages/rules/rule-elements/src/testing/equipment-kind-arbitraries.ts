import {
  Attribute,
  ATTRIBUTE_MODIFIER_MAX,
  ATTRIBUTE_MODIFIER_MIN,
  BulkWeight,
  Coin,
  CONTENT_LEVEL_MAX,
  ContentKind,
  DieSize,
  FundamentalRune,
  MaterialGrade,
  RunedItem,
  RuneType,
  SPELL_RANK_MAX,
  UsageHands,
  UsageType,
  WeaponGroup,
} from '@pioneer/rules/core';
import {
  contentIdJson,
  damageFormulaText,
  damageType,
  LIST_MAX,
  positive,
  size,
  slugText,
  smallint,
  withOptional,
} from '@pioneer/rules/core/testing';
import type { JsonObject, JsonValue } from '@pioneer/rules/core/testing';
import { ArmorGroup, ArmorItemCategory, ConsumableCategory, DamageKind, TreasureCategory } from '@pioneer/rules/sdk';
import {
  array,
  boolean,
  constant,
  constantFrom,
  integer,
  oneof,
  record,
  subarray,
  tuple,
  uniqueArray,
} from 'fast-check';
import type { Arbitrary } from 'fast-check';

import { WeaponCategory } from '../rule-element-proficiency';

const RUNE_GRADE_MAX = 4;
const REINFORCING_GRADE_MAX = 6;
const PROPERTY_RUNES_MAX = RUNE_GRADE_MAX + 1;
const COIN_COUNT_MAX = 100_000;

const runeGrade: Arbitrary<number> = integer({ min: 1, max: RUNE_GRADE_MAX });
const coinCount: Arbitrary<number> = integer({ min: 1, max: COIN_COUNT_MAX });

/** One or more coins, each given once. */
const coins: Arbitrary<JsonObject> = subarray(Object.values(Coin), { minLength: 1 }).chain((picked) =>
  record(Object.fromEntries(picked.map((coin) => [coin, coinCount]))),
);

const price: Arbitrary<JsonObject> = withOptional(record({ coins }), { per: positive });
const bulk: Arbitrary<JsonValue> = oneof(constantFrom(...Object.values(BulkWeight)), positive);

const material: Arbitrary<JsonObject> = withOptional(record({ type: slugText }), {
  grade: constantFrom(...Object.values(MaterialGrade)),
});

const usageHands: Arbitrary<string> = constantFrom(...Object.values(UsageHands));

/** Every usage shape: held, worn in a slot or not, affixed or the like to something, or on its own. */
const usage: Arbitrary<JsonObject> = oneof(
  record({ type: constant(UsageType.Held), hands: usageHands }),
  withOptional(constant({ type: UsageType.Worn }), { slot: slugText }),
  record({
    type: constantFrom(UsageType.Affixed, UsageType.Attached, UsageType.Applied, UsageType.Installed),
    to: slugText,
  }),
  record({ type: constantFrom(UsageType.Tattooed, UsageType.Implanted, UsageType.Carried, UsageType.Other) }),
);

/** An item's `data`: the physical fields, `required` and `optional` beside them. */
function physical(
  required: Readonly<Record<string, Arbitrary<JsonValue>>>,
  optional: Readonly<Record<string, Arbitrary<JsonValue>>> = {},
): Arbitrary<JsonObject> {
  return withOptional(record({ bulk, ...required }), {
    price,
    size,
    hardness: smallint,
    hitPoints: smallint,
    bulkPer: positive,
    material,
    ...optional,
  });
}

/** A specific item's runes, property runes up to a potency rune's highest grade and one for orichalcum. */
function runesWith(secondary: string): Arbitrary<JsonObject> {
  return withOptional(record({ property: uniqueArray(contentIdJson, { maxLength: PROPERTY_RUNES_MAX }) }), {
    potency: runeGrade,
    [secondary]: runeGrade,
  });
}

const dieSize: Arbitrary<string> = constantFrom(...Object.values(DieSize));

const weaponDamage: Arbitrary<JsonObject> = withOptional(record({ dice: smallint, damageType }), {
  die: dieSize,
  persistent: record({ formula: damageFormulaText, damageType }),
});

const weaponData: Arbitrary<JsonObject> = physical(
  { category: constantFrom(...Object.values(WeaponCategory)), damage: weaponDamage, usage },
  {
    group: constantFrom(...Object.values(WeaponGroup)),
    baseItem: slugText,
    splash: positive,
    itemBonus: integer({ min: 1, max: RUNE_GRADE_MAX }),
    range: smallint,
    reload: smallint,
    ammunition: withOptional(constant({}), { type: slugText, builtIn: boolean(), capacity: positive }),
    runes: runesWith('striking'),
  },
);

const armorData: Arbitrary<JsonObject> = physical(
  { category: constantFrom(...Object.values(ArmorItemCategory)), acBonus: smallint },
  {
    group: constantFrom(...Object.values(ArmorGroup)),
    baseItem: slugText,
    dexCap: smallint,
    checkPenalty: positive,
    speedPenalty: smallint,
    strength: integer({ min: ATTRIBUTE_MODIFIER_MIN, max: ATTRIBUTE_MODIFIER_MAX }),
    runes: runesWith('resilient'),
  },
);

const shieldData: Arbitrary<JsonObject> = physical(
  { acBonus: smallint, hardness: smallint, hitPoints: smallint },
  {
    baseItem: slugText,
    speedPenalty: smallint,
    runes: record({ reinforcing: integer({ min: 1, max: REINFORCING_GRADE_MAX }) }),
    integratedRunes: runesWith('striking'),
  },
);

const equipmentData: Arbitrary<JsonObject> = physical(
  {},
  {
    usage,
    container: withOptional(constant({}), { capacity: positive, ignored: positive, heldBulk: bulk }),
    apex: constantFrom(...Object.values(Attribute)),
  },
);

const NOT_AMMUNITION = Object.values(ConsumableCategory).filter(
  (category) => category !== ConsumableCategory.Ammunition,
);

const consumableUse = {
  uses: positive,
  kept: boolean(),
  damage: record({ formula: damageFormulaText, damageType, kind: constantFrom(...Object.values(DamageKind)) }),
  spell: record({ spell: contentIdJson, rank: integer({ min: 1, max: SPELL_RANK_MAX }) }),
  usage,
};

/** Only ammunition names the ammunition it can be fired as. */
const consumableData: Arbitrary<JsonObject> = oneof(
  physical({ category: constantFrom(...NOT_AMMUNITION) }, consumableUse),
  physical(
    { category: constant(ConsumableCategory.Ammunition) },
    { ...consumableUse, ammunition: uniqueArray(slugText, { minLength: 1, maxLength: LIST_MAX }) },
  ),
);

const etchedOnto = (items: ReadonlyArray<string>): Arbitrary<JsonObject> =>
  withOptional(record({ item: constantFrom(...items) }), { restriction: slugText });

/** The items each fundamental rune goes on, and its highest grade. */
const FUNDAMENTALS: ReadonlyArray<readonly [string, ReadonlyArray<string>, number]> = [
  [FundamentalRune.Potency, [RunedItem.Weapon, RunedItem.Armor], RUNE_GRADE_MAX],
  [FundamentalRune.Striking, [RunedItem.Weapon], RUNE_GRADE_MAX],
  [FundamentalRune.Resilient, [RunedItem.Armor], RUNE_GRADE_MAX],
  [FundamentalRune.Reinforcing, [RunedItem.Shield], REINFORCING_GRADE_MAX],
];

const fundamentalRune: Arbitrary<JsonObject> = constantFrom(...FUNDAMENTALS).chain(([rune, items, max]) =>
  physical({
    type: constant(RuneType.Fundamental),
    rune: constant(rune),
    grade: integer({ min: 1, max }),
    etchedOnto: etchedOnto(items),
  }),
);

const anyRunedItem: Arbitrary<JsonObject> = etchedOnto(Object.values(RunedItem));
const propertyRune: Arbitrary<JsonObject> = physical({ type: constant(RuneType.Property), etchedOnto: anyRunedItem });

const runeData: Arbitrary<JsonObject> = oneof(fundamentalRune, propertyRune);

const treasureData: Arbitrary<JsonObject> = physical(
  {},
  { category: constantFrom(...Object.values(TreasureCategory)) },
);

const kitItem: Arbitrary<JsonObject> = record({ item: contentIdJson, quantity: positive });

/** A kit item, holding others when it is a container. */
function kitEntryOf([item, contents]: readonly [JsonObject, Array<JsonObject>]): Arbitrary<JsonObject> {
  return withOptional(constant(item), { contents: constant(contents) });
}

const kitEntry: Arbitrary<JsonObject> = tuple(kitItem, array(kitItem, { maxLength: LIST_MAX })).chain(kitEntryOf);

const kitData: Arbitrary<JsonObject> = withOptional(
  record({ items: array(kitEntry, { minLength: 1, maxLength: LIST_MAX }) }),
  { price },
);

const itemLevel: Arbitrary<number> = integer({ min: 0, max: CONTENT_LEVEL_MAX });

/** Valid `data` for each equipment kind, with the level an item always has; a kit has none. */
export const EQUIPMENT_KIND_ARBITRARIES = {
  [ContentKind.Armor]: { data: armorData, level: itemLevel },
  [ContentKind.Consumable]: { data: consumableData, level: itemLevel },
  [ContentKind.Equipment]: { data: equipmentData, level: itemLevel },
  [ContentKind.Kit]: { data: kitData, levelless: true },
  [ContentKind.Rune]: { data: runeData, level: itemLevel },
  [ContentKind.Shield]: { data: shieldData, level: itemLevel },
  [ContentKind.Treasure]: { data: treasureData, level: itemLevel },
  [ContentKind.Weapon]: { data: weaponData, level: itemLevel },
} as const;
