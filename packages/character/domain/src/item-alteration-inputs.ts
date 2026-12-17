import { adjustStrike, alterItem } from '@pioneer/rules/engine';
import type { AlteredItem, ItemNumbers, ModifierInputs } from '@pioneer/rules/engine';
import { FormulaValue } from '@pioneer/rules/formula';
import { NumericItemProperty, WeaponCategory } from '@pioneer/rules/rule-elements';
import type { RuleSlug } from '@pioneer/rules/rule-elements';
import { ContentKind, DieSize, Feet, RollOptionTail, RUNE_GRADE_MAX, RuneGrade, slugName, Trait } from '@pioneer/rules/sdk';
import type { DamageType, InventoryItemId, ItemBonus, Slug } from '@pioneer/rules/sdk';

import type { ItemEntry } from './inventory-content';

/** Every item `ItemAlteration` elements reach is equipped: `item:equipped` holds. */
const EQUIPPED = RollOptionTail.parse('equipped');

/** The trait of a weapon made to be thrown. */
const THROWN = Trait.parse('thrown');

/** The trait of a magical item. */
const MAGICAL = Trait.parse('magical');

/** A number of an item that may be missing, by the property an alteration names it by. */
type Candidates = ReadonlyArray<readonly [NumericItemProperty, number | undefined]>;

/** The numbers among `candidates` the item has. */
function numbers(candidates: Candidates): ItemNumbers {
  return new Map(
    candidates.flatMap(([property, value]) => (value === undefined ? [] : [[property, FormulaValue.parse(value)]])),
  );
}

/** The numbers an item's content gives that an alteration can change; a number it lacks is absent. */
function numbersOf(entry: ItemEntry): ItemNumbers {
  const { AcBonus, CheckPenalty, DexCap, Hardness, HitPointsMax, RangeIncrement, SpeedPenalty, Strength } =
    NumericItemProperty;

  switch (entry.kind) {
    case ContentKind.Armor: {
      const { data } = entry;

      return numbers([
        [AcBonus, data.acBonus],
        [CheckPenalty, data.checkPenalty],
        [DexCap, data.dexCap],
        [Hardness, data.hardness],
        [HitPointsMax, data.hitPoints],
        [SpeedPenalty, data.speedPenalty],
        [Strength, data.strength],
      ]);
    }

    case ContentKind.Shield: {
      const { data } = entry;

      return numbers([
        [AcBonus, data.acBonus],
        [Hardness, data.hardness],
        [HitPointsMax, data.hitPoints],
        [SpeedPenalty, data.speedPenalty],
      ]);
    }

    case ContentKind.Weapon: {
      const { data } = entry;

      return numbers([
        [Hardness, data.hardness],
        [HitPointsMax, data.hitPoints],
        [RangeIncrement, data.range],
        [NumericItemProperty.DamageDiceFaces, facesOf(data.damage.die)],
      ]);
    }

    case ContentKind.Consumable:
    case ContentKind.Equipment:
    case ContentKind.Treasure: {
      return numbers([]);
    }

    default: {
      return entry satisfies never;
    }
  }
}

function damageTypeOf(entry: ItemEntry): DamageType | undefined {
  return entry.kind === ContentKind.Weapon ? entry.data.damage.damageType : undefined;
}

function materialsOf(entry: ItemEntry): ReadonlyArray<Slug> {
  const material = 'material' in entry.data ? entry.data.material : undefined;

  return material === undefined ? [] : [material.type];
}

/** The roll options a weapon adds to an item's: its category, group and base, its range increment, how it is used, and whether its deity favours it. */
function weaponRollOptions(
  entry: Extract<ItemEntry, { readonly kind: typeof ContentKind.Weapon }>,
  favored: boolean,
): ReadonlyArray<RollOptionTail> {
  const { category, group, baseItem, range, tags = [] } = entry.data;
  const thrown = entry.traits.includes(THROWN);

  return [
    ...tags.map((tag) => `tag:${tag}`),
    `category:${category}`,
    ...(group === undefined ? [] : [`group:${group}`]),
    ...(baseItem === undefined ? [] : [`base:${baseItem}`]),
    ...(range === undefined ? ['melee'] : ['ranged', `range-increment:${range}`]),
    ...(thrown ? ['thrown'] : []),
    ...(entry.traits.includes(MAGICAL) ? ['magical'] : []),
    ...(category === WeaponCategory.Unarmed ? ['unarmed'] : []),
    ...(favored ? ['deity-favored'] : []),
  ].map((option) => RollOptionTail.parse(option));
}

/** The roll options of an equipped item that a predicate over `item:` reads: `type:armor`, `trait:shield`, `slug:…`; a weapon's too. */
function rollOptionsOf(entry: ItemEntry, favored: boolean): ReadonlyArray<RollOptionTail> {
  return [
    RollOptionTail.parse(`type:${entry.kind}`),
    RollOptionTail.parse(`slug:${slugName(entry.slug)}`),
    ...entry.traits.map((trait) => RollOptionTail.parse(`trait:${trait}`)),
    ...(entry.kind === ContentKind.Weapon ? weaponRollOptions(entry, favored) : []),
    EQUIPPED,
  ];
}

/**
 * An equipped item's content as the `ItemAlteration` elements in play change it (`alterItem`): its numbers (armour's
 * bonus, Dexterity cap, check penalty and Strength, a shield's Hardness and Hit Points, a weapon's range increment),
 * its traits and damage type, and the materials and property runes the elements add to what its content names. A
 * weapon's Strike is then adjusted by the `AdjustStrike` elements in play (`adjustStrike`).
 */
/** What else an item's roll options say: the picks of owned items that name it, and whether its deity favours it. */
export interface AlteredContext {
  readonly picked?: ReadonlyArray<RuleSlug> | undefined;
  readonly favored?: boolean;
  /** The inventory line the item is, which an `etched` adjustment of its Strike is read against. */
  readonly item?: InventoryItemId | undefined;
  /** The grade of potency the item's runes give, which an `etched` potency alteration raises; absent for none. */
  readonly potency?: ItemBonus | RuneGrade | undefined;
  /** The grade of striking rune on a weapon; absent for none. */
  readonly striking?: RuneGrade | undefined;
  /** The grade of resilient rune on armour; absent for none. */
  readonly resilient?: RuneGrade | undefined;
}

/** The die sizes by their faces: 6 is a d6. */
const DIE_BY_FACES: ReadonlyMap<number, DieSize> = new Map(
  Object.values(DieSize).map((die) => [Number(die.slice(1)), die] as const),
);

/** The faces of a damage die (6 for a d6), which `damage-dice-faces` alters; undefined for a weapon with no die. */
export function facesOf(die: DieSize | undefined): number | undefined {
  return die === undefined ? undefined : Number(die.slice(1));
}

/**
 * The damage die an altered weapon rolls: the die its `damage-dice-faces` names (Powerful Fist's d6 fist), or `die` when
 * no alteration changed it. An alteration to faces that name no die size never reaches the numbers: `alterItem` keeps
 * the die and lists it among the item's problems, which the weapon's inputs carry as `alterationProblems`.
 */
export function dieOf(item: AlteredItem, die: DieSize | undefined): DieSize | undefined {
  const faces = item.numbers.get(NumericItemProperty.DamageDiceFaces);

  return die === undefined || faces === undefined ? die : (DIE_BY_FACES.get(faces) ?? die);
}

/** The length in feet an altered weapon has for `property` (its range increment, its reach); none when it has none. */
export function feetOf(item: AlteredItem, property: NumericItemProperty): Feet | undefined {
  const feet = item.numbers.get(property);

  return feet === undefined ? undefined : Feet.parse(feet);
}

export function alteredItem(
  rules: ModifierInputs,
  entry: ItemEntry,
  { picked = [], favored = false, item, potency, striking, resilient }: AlteredContext = {},
): AlteredItem {
  const altered = alterItem(rules, {
    rollOptions: [...rollOptionsOf(entry, favored), ...picked.map((flag) => RollOptionTail.parse(`picked:${flag}`))],
    numbers: withRunes(numbersOf(entry), { potency, striking, resilient }),
    traits: entry.traits,
    damageType: damageTypeOf(entry),
    materials: materialsOf(entry),
    propertyRunes: [],
    inventoryItem: item,
  });

  return entry.kind === ContentKind.Weapon ? adjustStrike(rules, altered) : altered;
}

/** The grades the runes on an item give, by what each is a grade of. */
interface RuneGrades {
  readonly potency: ItemBonus | RuneGrade | undefined;
  readonly striking: RuneGrade | undefined;
  readonly resilient: RuneGrade | undefined;
}

/** `held` with the grades of the item's runes among its numbers, those it has. */
function withRunes(held: ItemNumbers, { potency, striking, resilient }: RuneGrades): ItemNumbers {
  return new Map([
    ...held,
    ...numbers([
      [NumericItemProperty.Potency, potency],
      [NumericItemProperty.Striking, striking],
      [NumericItemProperty.Resilient, resilient],
    ]),
  ]);
}

/** The grade a rune property of an altered item has, held to the highest a rune gives; undefined when it has none. */
export function gradeOf({ numbers: held }: AlteredItem, property: NumericItemProperty): RuneGrade | undefined {
  const grade = held.get(property);

  return grade === undefined || grade < 1 ? undefined : RuneGrade.parse(Math.min(grade, RUNE_GRADE_MAX));
}

/** The grade of potency an altered item has, held to the highest a rune gives; undefined when it has none. */
export function potencyOf(altered: AlteredItem): RuneGrade | undefined {
  return gradeOf(altered, NumericItemProperty.Potency);
}
