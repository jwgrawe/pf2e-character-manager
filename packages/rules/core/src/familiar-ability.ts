import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { EntrySlug } from './content-id';
import { Proficiency, ProficiencySchema } from './proficiency';
import { SkillSelector } from './selector';
import { SpellRank } from './spell-rank';
import { MagicTraditionSchema } from './spellcasting-tradition';
import { Level } from './units';

/** Which of the two lists a familiar ability is picked from (Player Core pg. 212). */
export const FamiliarAbilityType = { Familiar: 'familiar', Master: 'master' } as const;

export type FamiliarAbilityType = ValueOf<typeof FamiliarAbilityType>;

/** What a familiar is, for the abilities only some kinds of familiar may take (Animated, Kinspeech, Versatile Form). */
export const FamiliarKind = {
  Animal: 'animal',
  Object: 'object',
  Construct: 'construct',
  Plant: 'plant',
  Homunculus: 'homunculus',
} as const;

export type FamiliarKind = ValueOf<typeof FamiliarKind>;

/** A feature of the master an ability needs, named for what the master has rather than the class that grants it. */
export const FamiliarFeature = {
  HexCantrips: 'hex-cantrips',
  FocusPool: 'focus-pool',
  /** Prepares cantrips or has them in a repertoire. */
  Cantrips: 'cantrips',
  InfusedReagents: 'infused-reagents',
  QuickAlchemy: 'quick-alchemy',
  AdvancedAlchemy: 'advanced-alchemy',
  VersatileVials: 'versatile-vials',
} as const;

export type FamiliarFeature = ValueOf<typeof FamiliarFeature>;

/** What kinds of thing a familiar ability can need. */
export const FamiliarPrerequisiteType = {
  Level: 'level',
  Class: 'class',
  Tradition: 'tradition',
  Feature: 'feature',
  SpellSlotRank: 'spell-slot-rank',
  SkillRank: 'skill-rank',
  FamiliarKind: 'familiar-kind',
  Ability: 'ability',
} as const;

export type FamiliarPrerequisiteType = ValueOf<typeof FamiliarPrerequisiteType>;

/** One thing a familiar ability needs, so the builder offers it only to a character and familiar that meet it. */
export const FamiliarAbilityPrerequisite = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal(FamiliarPrerequisiteType.Level), level: Level }),
  /** The master's class, by its entry slug (`class:witch`). */
  z.strictObject({ type: z.literal(FamiliarPrerequisiteType.Class), class: EntrySlug }),
  z.strictObject({ type: z.literal(FamiliarPrerequisiteType.Tradition), tradition: MagicTraditionSchema }),
  z.strictObject({ type: z.literal(FamiliarPrerequisiteType.Feature), feature: z.enum(FamiliarFeature) }),
  /** The master can cast spells of at least this rank from spell slots. */
  z.strictObject({ type: z.literal(FamiliarPrerequisiteType.SpellSlotRank), rank: SpellRank }),
  z.strictObject({
    type: z.literal(FamiliarPrerequisiteType.SkillRank),
    skill: SkillSelector,
    rank: ProficiencySchema,
  }),
  z.strictObject({ type: z.literal(FamiliarPrerequisiteType.FamiliarKind), kind: z.enum(FamiliarKind) }),
  /** Another ability the familiar must already carry, by its action slug. */
  z.strictObject({ type: z.literal(FamiliarPrerequisiteType.Ability), ability: EntrySlug }),
]);

export type FamiliarAbilityPrerequisite = z.infer<typeof FamiliarAbilityPrerequisite>;

/**
 * An action's `familiarAbility`: it is picked each day from the familiar's or the master's abilities. A familiar
 * ability mostly changes the familiar; a master ability changes the master or the magic between them. It is offered
 * only when every one of its `prerequisites` holds.
 */
export const FamiliarAbilityData = z.strictObject({
  type: z.enum(FamiliarAbilityType),
  prerequisites: z.array(FamiliarAbilityPrerequisite).min(1).readonly().optional(),
});

export type FamiliarAbilityData = z.infer<typeof FamiliarAbilityData>;

/**
 * The master abilities, by slug. Foundry files both lists under the `familiar` category and has no master flag, so
 * the importer reads this curated list (docs/architecture/familiars.md, "Familiar and master abilities in content").
 * Every other ability of that category is a familiar ability.
 */
const MASTER_ABILITY_SLUGS: ReadonlySet<EntrySlug> = new Set(
  [
    'action:cantrip-connection',
    'action:extra-alchemy',
    'action:extra-reagents',
    'action:extra-vial',
    'action:familiar-focus',
    'action:focused-rejuvenation',
    'action:innate-surge',
    'action:item-delivery',
    'action:lifelink',
    'action:recall-familiar',
    'action:restorative-familiar',
    'action:share-senses',
    'action:spell-battery',
    'action:spell-delivery',
  ].map((slug) => EntrySlug.parse(slug)),
);

const LEVEL_SIX = Level.parse(6);
const LEVEL_EIGHT = Level.parse(8);
const RANK_TWO = SpellRank.parse(2);
const RANK_THREE = SpellRank.parse(3);
const RANK_FOUR = SpellRank.parse(4);
const RANK_SIX = SpellRank.parse(6);
const CRAFTING = SkillSelector.parse('skill:crafting');

/** The abilities another ability can need the familiar to carry. */
const ABILITY = {
  ManualDexterity: EntrySlug.parse('action:manual-dexterity'),
  Resistance: EntrySlug.parse('action:resistance'),
  Skilled: EntrySlug.parse('action:skilled'),
  SpellDelivery: EntrySlug.parse('action:spell-delivery'),
  Speech: EntrySlug.parse('action:speech'),
} as const;

function level(at: Level): FamiliarAbilityPrerequisite {
  return { type: FamiliarPrerequisiteType.Level, level: at };
}

function feature(name: FamiliarFeature): FamiliarAbilityPrerequisite {
  return { type: FamiliarPrerequisiteType.Feature, feature: name };
}

function slotRank(rank: SpellRank): FamiliarAbilityPrerequisite {
  return { type: FamiliarPrerequisiteType.SpellSlotRank, rank };
}

function kind(name: FamiliarKind): FamiliarAbilityPrerequisite {
  return { type: FamiliarPrerequisiteType.FamiliarKind, kind: name };
}

function carries(slug: EntrySlug): FamiliarAbilityPrerequisite {
  return { type: FamiliarPrerequisiteType.Ability, ability: slug };
}

function skillRank(skill: z.output<typeof SkillSelector>, rank: Proficiency): FamiliarAbilityPrerequisite {
  return { type: FamiliarPrerequisiteType.SkillRank, skill, rank };
}

/** The Familiar of ... abilities, which a hex's Cast or Sustain sets off (Player Core, Witch). */
const HEX_FAMILIAR_SLUGS: ReadonlyArray<EntrySlug> = [
  'action:familiar-of-bolstering-aid',
  'action:familiar-of-enticing-negotiation',
  'action:familiar-of-obscuring-snowfall',
  'action:familiar-of-paired-perplexity',
  'action:familiar-of-swarms-heart',
  'action:familiar-of-nimble-flight',
  'action:familiar-of-overwhelming-tides',
  'action:familiar-of-parasitic-might',
  'action:familiar-of-balanced-luck',
  'action:familiar-of-flowing-script',
  'action:familiar-of-freezing-rime',
  'action:familiar-of-keen-senses',
  'action:familiar-of-ongoing-misery',
  'action:familiar-of-restored-spirit',
  'action:familiar-of-stalking-night',
  'action:familiar-of-insightful-observation',
].map((slug) => EntrySlug.parse(slug));

const HEX_CANTRIPS: ReadonlyArray<FamiliarAbilityPrerequisite> = [feature(FamiliarFeature.HexCantrips)];

type Needs = readonly [EntrySlug, ReadonlyArray<FamiliarAbilityPrerequisite>];

function needs(slug: `action:${string}`, ...prerequisites: ReadonlyArray<FamiliarAbilityPrerequisite>): Needs {
  return [EntrySlug.parse(slug), prerequisites];
}

/**
 * What each ability needs, read from its wording by hand because the wording varies too much to parse
 * (docs/architecture/familiars.md). An ability that is not here states no requirement the data can hold. Where the
 * import dropped a link that named an ability (Lab Assistant, Extra Vial), the one the wording points to is used.
 */
const PREREQUISITES: ReadonlyMap<EntrySlug, ReadonlyArray<FamiliarAbilityPrerequisite>> = new Map([
  ...HEX_FAMILIAR_SLUGS.map((slug): Needs => [slug, HEX_CANTRIPS]),
  needs('action:animated', kind(FamiliarKind.Object)),
  needs('action:augury', level(LEVEL_EIGHT)),
  needs('action:cantrip-connection', feature(FamiliarFeature.Cantrips)),
  needs('action:elemental', carries(ABILITY.Resistance)),
  needs('action:extra-alchemy', feature(FamiliarFeature.AdvancedAlchemy)),
  needs('action:extra-reagents', feature(FamiliarFeature.InfusedReagents)),
  needs('action:extra-vial', feature(FamiliarFeature.VersatileVials)),
  needs('action:familiar-focus', feature(FamiliarFeature.FocusPool)),
  needs('action:item-delivery', carries(ABILITY.ManualDexterity)),
  needs('action:kinspeech', kind(FamiliarKind.Animal), carries(ABILITY.Speech), level(LEVEL_SIX)),
  needs('action:lab-assistant', feature(FamiliarFeature.QuickAlchemy), carries(ABILITY.ManualDexterity)),
  needs('action:major-resistance', carries(ABILITY.Resistance), level(LEVEL_EIGHT)),
  needs('action:masters-form', carries(ABILITY.ManualDexterity), carries(ABILITY.Speech)),
  needs('action:medic', slotRank(RANK_THREE)),
  needs('action:plant-form', kind(FamiliarKind.Plant)),
  needs('action:poison-reservoir', kind(FamiliarKind.Homunculus)),
  needs('action:second-opinion', carries(ABILITY.Skilled)),
  needs('action:spell-battery', slotRank(RANK_FOUR)),
  needs('action:spirit-touch', carries(ABILITY.SpellDelivery)),
  needs('action:spellcasting', slotRank(RANK_SIX)),
  needs('action:toolbearer', carries(ABILITY.ManualDexterity)),
  needs('action:verdant-burst', slotRank(RANK_TWO)),
  needs('action:versatile-form', kind(FamiliarKind.Construct), skillRank(CRAFTING, Proficiency.Trained)),
]);

const TIAN_XIA_UNIQUE = 'Belongs to a unique familiar; unique familiars are a familiar-model matter.';
const LINK_DROPPED = 'Its prerequisite sits behind a link the import dropped.';

/**
 * Abilities whose wording states a restriction the data cannot hold yet, with why, so the gap is recorded rather than
 * missing. They are offered without it (or with only the part that is mapped) until the reason is resolved.
 */
export const UNMAPPED_PREREQUISITES: ReadonlyMap<EntrySlug, string> = new Map(
  (
    [
      ['action:construct', 'Names a "pet" ability as its prerequisite, but the import dropped the link and the name.'],
      ['action:darkeater', 'A shadow familiar takes it, and so does a shadowcaster for any familiar: an either-or.'],
      ['action:grasping-tendrils', LINK_DROPPED],
      ['action:purify-air', LINK_DROPPED],
      ['action:verdant-burst', `The slot rank is mapped. ${LINK_DROPPED}`],
      ['action:dazzling-show', TIAN_XIA_UNIQUE],
      ['action:vina-song', TIAN_XIA_UNIQUE],
      ['action:soul-bond', TIAN_XIA_UNIQUE],
      ['action:kindling', TIAN_XIA_UNIQUE],
      ['action:seal-bearer', TIAN_XIA_UNIQUE],
      ['action:mass-produced', TIAN_XIA_UNIQUE],
      ['action:pot-of-tea', TIAN_XIA_UNIQUE],
      ['action:shadow-projection', TIAN_XIA_UNIQUE],
      ['action:stunning-flare', TIAN_XIA_UNIQUE],
      ['action:kick-up-dust', TIAN_XIA_UNIQUE],
    ] as const
  ).map(([slug, reason]): [EntrySlug, string] => [EntrySlug.parse(slug), reason]),
);

/** The list the action `slug` is picked from and what it needs; call it for an action of the `familiar` category. */
export function familiarAbilityOf(slug: EntrySlug): FamiliarAbilityData {
  const type = MASTER_ABILITY_SLUGS.has(slug) ? FamiliarAbilityType.Master : FamiliarAbilityType.Familiar;
  const prerequisites = PREREQUISITES.get(slug);

  return prerequisites === undefined ? { type } : { type, prerequisites };
}
