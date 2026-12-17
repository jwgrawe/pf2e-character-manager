import * as z from 'zod';

/**
 * Wire shape of a Pathbuilder 2e JSON export (`{ success, build }`), as its "Export JSON" menu writes it.
 *
 * Pathbuilder publishes no schema, so this follows real exports: every object is loose (new fields are tolerated)
 * and anything an older export may lack defaults to empty. Only what a character can't be read without is
 * required: name, class, level, ancestry, heritage, background, attribute scores and feats.
 */

const PATHBUILDER_LEVEL_MIN = 1;
const PATHBUILDER_LEVEL_MAX = 20;

/** Attribute scores in a legal build; remaster modifiers run -5 to +7, so 0 to 25 covers every export. */
const SCORE_MIN = 0;
const SCORE_MAX = 25;

/** Pathbuilder's proficiency numbers: 0 untrained, 2 trained, 4 expert, 6 master, 8 legendary. */
const PROFICIENCY_MAX = 8;
const SPELL_RANK_MAX = 10;
const NAME_MAX = 500;

/** A potency rune runs +1 to +4. */
const RUNE_GRADE_MAX = 4;
const LIST_MAX = 500;

const Name = z.string().max(NAME_MAX);
const Names = z.array(Name).max(LIST_MAX).default([]);
const Count = z.int().nonnegative();

/** A formula row: Pathbuilder groups the formulas it knows by the kind of item (`type`), each by name in `known`. */
const FormulaRow = z.looseObject({ type: Name.optional(), known: Names });
const ProficiencyNumber = z.int().min(0).max(PROFICIENCY_MAX);
const Score = z.int().min(SCORE_MIN).max(SCORE_MAX);

/** Level (as text) to the attributes boosted at it. */
const LevelledBoosts = z.record(z.string(), Names).default({});
const ModsByType = z.record(z.string(), z.int());

/** Statistic name to its bonuses by type ("Potency Bonus": 2). */
const Mods = z.record(z.string(), ModsByType).default({});

const AbilityScores = z.looseObject({
  str: Score,
  dex: Score,
  con: Score,
  int: Score,
  wis: Score,
  cha: Score,
  breakdown: z
    .looseObject({
      ancestryFree: Names,
      ancestryBoosts: Names,
      ancestryFlaws: Names,
      backgroundBoosts: Names,
      classBoosts: Names,
      mapLevelledBoosts: LevelledBoosts,
    })
    .optional(),
});

/** `[name, choice, type, level, slotLabel?, choiceType?, parent?]`; "Awarded Feat" entries stop after `level`. */
const FeatTuple = z.tuple(
  [Name, Name.nullable(), Name, z.int().min(0).max(PATHBUILDER_LEVEL_MAX)],
  z.union([Name, z.null()]),
);

/** `[name, proficiency]`. */
const LoreTuple = z.tuple([Name, ProficiencyNumber]);

/** What a file is before it is read as an export: any JSON, which the reader judges. */
export const PathbuilderFileJson = z.json();

export type PathbuilderFileJson = z.infer<typeof PathbuilderFileJson>;

/** What trails an equipment row after its quantity: a container id, "Invested", or whatever else Pathbuilder adds. */
export const EquipmentFlag = z.json();

export type EquipmentFlag = z.infer<typeof EquipmentFlag>;

/** `[name, quantity, container id or "Invested"?]`. */
const EquipmentTuple = z.tuple([Name, Count], EquipmentFlag);

/** A potency or resilient/striking grade as Pathbuilder writes it: a number, or "" / null for none. */
const RuneNumber = z.int().min(0).max(RUNE_GRADE_MAX).nullish();

/** "resilient", "greaterResilient", "majorStriking"…; "" for none. */
const RuneWord = z.string().max(NAME_MAX).nullish();

const Armor = z.looseObject({
  name: Name,
  qty: Count.default(1),
  prof: Name.optional(),
  display: Name.optional(),
  worn: z.boolean().default(false),
  pot: RuneNumber,
  res: RuneWord,
  runes: Names,
});

const Weapon = z.looseObject({
  name: Name,
  qty: Count.default(1),
  display: Name.optional(),
  pot: RuneNumber,
  str: RuneWord,
  runes: Names,
});

/** Pathbuilder's own folders for gear ("Magic Items", a backpack), keyed by the id equipment rows name. */
const EquipmentContainer = z.looseObject({
  containerName: Name,
  backpack: z.boolean().default(false),
  bagOfHolding: z.boolean().default(false),
});

const SpellRankList = z.looseObject({
  spellLevel: z.int().min(0).max(SPELL_RANK_MAX),
  list: Names,
});

const SpellCaster = z.looseObject({
  name: Name,
  magicTradition: Name,
  spellcastingType: Name,
  innate: z.boolean().default(false),
  perDay: z
    .array(Count)
    .max(SPELL_RANK_MAX + 1)
    .default([]),
  spells: z
    .array(SpellRankList)
    .max(SPELL_RANK_MAX + 1)
    .default([]),
});

/** Per tradition, per attribute: the focus spells cast with it. */
const FocusTradition = z.record(
  z.string(),
  z.looseObject({
    focusCantrips: Names,
    focusSpells: Names,
    proficiency: ProficiencyNumber.optional(),
    abilityBonus: z.int().optional(),
    itemBonus: z.int().optional(),
  }),
);

const Familiar = z.looseObject({ name: Name, abilities: Names });

const AcTotal = z.looseObject({
  acProfBonus: z.int(),
  acAbilityBonus: z.int(),
  acItemBonus: z.int(),
  acTotal: z.int(),
});

const Money = z.looseObject({
  cp: Count.default(0),
  sp: Count.default(0),
  gp: Count.default(0),
  pp: Count.default(0),
});

export const PathbuilderBuild = z.looseObject({
  name: Name.min(1),
  class: Name.min(1),
  dualClass: Name.nullable().optional(),
  level: z.int().min(PATHBUILDER_LEVEL_MIN).max(PATHBUILDER_LEVEL_MAX),
  ancestry: Name.min(1),
  heritage: Name,
  background: Name,
  deity: Name.optional(),
  keyability: Name.optional(),
  languages: Names,
  rituals: Names,
  formula: z.array(FormulaRow).max(LIST_MAX).default([]),
  abilities: AbilityScores,
  attributes: z
    .looseObject({
      ancestryhp: z.int(),
      classhp: z.int(),
      bonushp: z.int(),
      bonushpPerLevel: z.int(),
      speed: z.int(),
      speedBonus: z.int(),
    })
    .partial()
    .optional(),
  proficiencies: z.record(z.string(), ProficiencyNumber).default({}),
  mods: Mods,
  feats: z.array(FeatTuple).max(LIST_MAX),
  specials: Names,
  lores: z.array(LoreTuple).max(LIST_MAX).default([]),
  equipment: z.array(EquipmentTuple).max(LIST_MAX).default([]),
  equipmentContainers: z.record(z.string(), EquipmentContainer).default({}),
  weapons: z.array(Weapon).max(LIST_MAX).default([]),
  armor: z.array(Armor).max(LIST_MAX).default([]),
  money: Money.optional(),
  spellCasters: z.array(SpellCaster).max(LIST_MAX).default([]),
  focusPoints: Count.optional(),
  focus: z.record(z.string(), FocusTradition).default({}),
  acTotal: AcTotal.optional(),
  familiars: z.array(Familiar).max(LIST_MAX).default([]),
});

export type PathbuilderBuild = z.output<typeof PathbuilderBuild>;

/**
 * The fields of an export's build that the reader leaves out on purpose, each with why. Every other field is in
 * `PathbuilderBuild`: read, and carried onto the character or compared in the discrepancy report (`mods` carries the
 * Potency Bonus and custom bonuses only that report reads). A test fails on a field of a fixture that is in neither, so
 * a field Pathbuilder adds is decided here, not dropped by accident.
 */
export const IGNORED_BUILD_FIELDS = {
  age: 'The character has no field for it; the appearance and personality notes are free text the player writes.',
  gender: 'The character has no field for it; the appearance and personality notes are free text the player writes.',
  alignment: 'The remaster dropped alignment (Player Core), and the character has no field for it.',
  xp: "The character stores its level, not experience points; the export's level is read.",
  size: "A character's size comes from its ancestry's content, so the export's would only repeat it.",
  sizeName: "A character's size comes from its ancestry's content, so the export's would only repeat it.",
  resistances:
    "Resistances come from the rules of the feats, features and items the character holds; the export's list is a computed total, and the discrepancy report does not compare it yet.",
  specificProficiencies:
    'A list of weapons and armor ranked by name, empty in both fixtures; proficiencies come from rules, and the discrepancy report compares the ranks.',
  inventorMods:
    "An Inventor's innovation modifications, empty in both fixtures; no class feature of that shape is imported yet.",
  pets: 'Pets are carried by #2166 feat(interop): import a Pathbuilder pet.',
} as const satisfies Readonly<Record<string, string>>;

/** The file as exported. `success: false` is how Pathbuilder marks a failed export. */
export const PathbuilderExport = z.looseObject({
  success: z.boolean(),
  build: PathbuilderBuild.optional(),
});

export type PathbuilderExport = z.input<typeof PathbuilderExport>;
