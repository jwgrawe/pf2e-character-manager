import {
  BACKGROUND_SLOT,
  CLASS_SLOT,
  characterSlots,
  DEITY_SLOT,
  dedicationWait,
  dedicationWaits,
  featContent,
  hasSecondClass,
  HERITAGE_SLOT,
  rootSlotOptions,
  SECOND_CLASS_SLOT,
} from '@pioneer/character/domain';
import type { Character, CharacterDocument, SlotContent, UnplacedPicks } from '@pioneer/character/domain';
import {
  ImportKind,
  PathbuilderProblem,
  placeApparitions,
  placeBoosts,
  placeFeats,
  placeFlaws,
  placeFocus,
  placeSpecials,
  placeLanguages,
  placeSkillPotency,
  placeSkills,
  placeSpells,
  readPathbuilderExport,
} from '@pioneer/interop/pathbuilder';
import type {
  BoostChoices,
  ContentLookup,
  ImportedName,
  PathbuilderFileJson,
  PathbuilderImport,
  PathbuilderName,
  PathbuilderReadFailure,
  SkillGap,
  SkillPlacement,
  SpellGap,
  UnplacedBoost,
} from '@pioneer/interop/pathbuilder';
import { ChoiceValue } from '@pioneer/rules/rule-elements';
import type { ContentRegistry, VariantRuleEntry } from '@pioneer/rules/rule-elements';
import { AncestryId, ContentId, VariantStructure } from '@pioneer/rules/sdk';
import type { SlotKey } from '@pioneer/rules/sdk';
import { fieldIssues, message, ValidationError } from '@pioneer/shared/kernel';
import type { FieldIssue } from '@pioneer/shared/kernel';
import { foldName } from '@pioneer/shared/utils';

import { keptPicks } from './pathbuilder-unplaced';

const PROBLEM_MESSAGES = {
  [PathbuilderProblem.Malformed]: 'character.import.problem.malformed',
  [PathbuilderProblem.ExportFailed]: 'character.import.problem.exportFailed',
} as const satisfies Record<PathbuilderProblem, string>;

/**
 * The Dual Class variant rule an export with a second class needs, from the loaded packs; undefined for an export
 * without one, or content that doesn't define the variant.
 */
export function dualClassVariant(value: PathbuilderImport, registry: ContentRegistry): VariantRuleEntry | undefined {
  return value.identity.classes.length < 2
    ? undefined
    : registry
        .variantRules()
        .find((entry) => entry.definition.structure?.includes(VariantStructure.SecondClass) === true);
}

/** The slug of the variant rule that lifts the dedication lock. */
const NO_DEDICATION_LOCK_SLUG = 'variant-rule:no-dedication-lock';

/**
 * The No Dedication Lock variant rule an export that breaks the lock needs, from the loaded packs: a dedication taken
 * while an earlier one still waits on feats of its archetype, the feats read in level order. Undefined for an export
 * that keeps the lock, or content that doesn't define the variant. Pathbuilder allows what the rules don't, and
 * the variant is how the character holds it.
 */
export function noDedicationLockVariant(
  value: PathbuilderImport,
  registry: ContentRegistry,
  lookup: ContentLookup,
): VariantRuleEntry | undefined {
  const feats = featContent(registry);

  const taken = value.feats
    .filter(({ slotted }) => slotted)
    .toSorted((left, right) => left.level - right.level)
    .flatMap(({ name }) => {
      const match = lookup.resolve(ImportKind.Feat, name);

      return match === undefined ? [] : [ContentId.parse(match.id)];
    });

  const broken = taken.some(
    (id, at) => dedicationWait(feats, dedicationWaits(feats, taken.slice(0, at)), id) !== undefined,
  );

  return broken
    ? registry.variantRules().find(({ definition }) => definition.slug === NO_DEDICATION_LOCK_SLUG)
    : undefined;
}

/** The label Pathbuilder gives the feat slots of Free Archetype: "Free Archetype 2", "Free Archetype 4"…. */
const FREE_ARCHETYPE_LABEL = 'free archetype';

const FREE_ARCHETYPE_SLUG = 'variant-rule:free-archetype';

/**
 * The Free Archetype variant rule an export with feats in "Free Archetype N" slots needs, from the loaded packs;
 * undefined for an export without any, or content that doesn't define the variant. Ancestry Paragon also adds slots
 * (`extraSlots`), so the slug picks Free Archetype out.
 */
export function freeArchetypeVariant(
  value: PathbuilderImport,
  registry: ContentRegistry,
): VariantRuleEntry | undefined {
  const free = value.feats.some(({ slot }) => slot !== undefined && foldName(slot).startsWith(FREE_ARCHETYPE_LABEL));

  return free ? registry.variantRules().find((entry) => entry.definition.slug === FREE_ARCHETYPE_SLUG) : undefined;
}

/**
 * The background, class and deity an export names, in their slots, when each matches loaded content: its second class
 * too when the character has a slot for one. The deity's domains and font are what a cleric's choices read.
 */
function rootChoices(value: PathbuilderImport, { lookup, slots }: ImportContent): BoostChoices {
  const [first, second] = value.identity.classes;

  const picks: Array<[SlotKey, ImportKind, PathbuilderName | undefined]> = [
    [BACKGROUND_SLOT, ImportKind.Background, value.identity.background],
    [CLASS_SLOT, ImportKind.Class, first],
    [SECOND_CLASS_SLOT, ImportKind.Class, hasSecondClass(slots.rootSlots) ? second : undefined],
    [DEITY_SLOT, ImportKind.Deity, namesOf(value, ImportKind.Deity)[0]],
  ];

  return Object.fromEntries(
    picks.flatMap(([slot, kind, name]) => {
      const match = name === undefined ? undefined : lookup.resolve(kind, name);

      return match === undefined ? [] : [[slot, ChoiceValue.parse(match.id)]];
    }),
  );
}

/** Makes the character with `choices` picked, and the picks no slot took kept beside them. */
export type Create = (choices: BoostChoices, unplaced?: UnplacedPicks) => Character;

/** What an import is matched against: content by name, and what each slot offers, boosts included. */
export interface ImportContent {
  readonly lookup: ContentLookup;
  readonly slots: SlotContent;
}

/** The export's heritage in its slot, or the heritage named as not offered when the slot refuses it. */
interface HeritageChoice {
  readonly choices: BoostChoices;
  /** A loaded heritage the ancestry does not offer: kept on the character, flagged as breaking a rule. */
  readonly unplacedHeritage?: ContentId;
}

/**
 * The heritage an export names, in its slot when it matches a loaded heritage that `document`'s ancestry offers (one
 * of its own or a versatile one). A loaded heritage of another ancestry is kept as unplaced instead.
 */
function heritageChoice(
  value: PathbuilderImport,
  { lookup, slots }: ImportContent,
  document: CharacterDocument,
): HeritageChoice {
  const name = value.identity.heritage;
  const match = name === undefined ? undefined : lookup.resolve(ImportKind.Heritage, name);

  if (name === undefined || match === undefined) {
    return { choices: {} };
  }

  const selection = ChoiceValue.parse(match.id);
  const offered = rootSlotOptions(document, slots, HERITAGE_SLOT).some((option) => option.value === selection);

  return offered
    ? { choices: { [HERITAGE_SLOT]: selection } }
    : { choices: {}, unplacedHeritage: ContentId.parse(match.id) };
}

/**
 * The second class an export names that matched loaded content but has no slot to go in, because the character does
 * not use Dual Class: named as not offered.
 */
function secondClassNotOffered(
  value: PathbuilderImport,
  { lookup, slots }: ImportContent,
): ReadonlyArray<ImportedName> {
  const [, name] = value.identity.classes;
  const matched = name !== undefined && lookup.resolve(ImportKind.Class, name) !== undefined;

  return matched && !hasSecondClass(slots.rootSlots) ? [{ kind: ImportKind.Class, name }] : [];
}

/** A character an export makes, the export's boosts no slot took, and the matched names their slot refused. */
export interface ImportedCharacter {
  /** Whether the second class is picked, so the character needs the Dual Class variant rule. */
  readonly dualClass: boolean;
  readonly character: Character;
  readonly unplaced: ReadonlyArray<UnplacedBoost>;
  readonly skillGaps: ReadonlyArray<SkillGap>;
  readonly spellGaps: ReadonlyArray<SpellGap>;
  readonly notOffered: ReadonlyArray<ImportedName>;
}

/** What the feat, skill and language slots took from an export, on top of the choices already made. */
interface SlotFills {
  readonly choices: BoostChoices;
  /**
   * The matched feats and languages no slot offers, each once: the character keeps them, flagged as breaking a rule.
   * The Lores no content defines that the skill slots took come with it, for the names the export gave them.
   */
  readonly unplaced: UnplacedPicks;
  readonly skillGaps: ReadonlyArray<SkillGap>;
  readonly spellGaps: ReadonlyArray<SpellGap>;
}

/** The character `create` makes, and the choices already made in it. */
interface Build {
  readonly create: Create;
  readonly choices: BoostChoices;
}

/** The names of the `kind` an export lists. */
function namesOf({ names }: PathbuilderImport, kind: ImportKind): Array<PathbuilderName> {
  return names.filter((each) => each.kind === kind).map(({ name }) => name);
}

/** `choices` with the apparitions an Animist attunes (ADR-0092), whose Lores the skill slots then leave to them. */
function withApparitionPicks(
  value: PathbuilderImport,
  content: ImportContent,
  { create, choices }: Build,
): BoostChoices {
  return { ...choices, ...placeApparitions(create(choices).document, content, value).choices };
}

/** The picks in the skill slots, then the skill potency picks the export's Potency Bonus mods name. */
function skillFills(value: PathbuilderImport, content: ImportContent, { create, choices }: Build): SkillPlacement {
  const skills = placeSkills(create(choices).document, content.slots, value);
  const potency = placeSkillPotency(create({ ...choices, ...skills.choices }).document, content, value);

  return { ...skills, choices: { ...skills.choices, ...potency.choices } };
}

/** The feats, then the apparitions, the skills and Lores, the languages and the spells in the slots `build` opens, each read after the last. */
function slotFills(value: PathbuilderImport, content: ImportContent, { create, choices: built }: Build): SlotFills {
  const features = namesOf(value, ImportKind.ClassFeature);
  const feats = placeFeats(create(built).document, { ...content, features }, value.feats);
  const withApparitions = withApparitionPicks(value, content, { create, choices: { ...built, ...feats.choices } });
  const skills = skillFills(value, content, { create, choices: withApparitions });
  const withSkills = { ...withApparitions, ...skills.choices };
  const languages = placeLanguages(create(withSkills).document, content, value.names);
  const withLanguages = { ...withSkills, ...languages.choices };
  const specials = placeSpecials(create(withLanguages).document, content, features);
  const withSpecials = { ...withLanguages, ...specials.choices };
  const focus = placeFocus(create(withSpecials).document, content, value);
  const withFocus = { ...withSpecials, ...focus.choices };
  const spells = placeSpells(create(withFocus).document, content, value.casters);
  const gaps = [...spells.gaps, ...focus.gaps];
  const { [DEITY_SLOT]: deity, ...withoutDeity } = { ...withFocus, ...spells.choices };
  // The deity sits in its slot only when the character has one (a cleric's, a champion's); kept beside the build always.
  const needsDeity = characterSlots(create(built).document, content.slots).some((slot) => slot.key === DEITY_SLOT);

  return {
    choices: needsDeity && deity !== undefined ? { ...withoutDeity, [DEITY_SLOT]: deity } : withoutDeity,
    unplaced: {
      ...keptPicks(
        {
          feats: feats.unplaced,
          languages: languages.unplaced,
          customLanguages: languages.custom,
          rituals: namesOf(value, ImportKind.Ritual),
          formulas: namesOf(value, ImportKind.Formula),
          classFeatures: features,
          deity: namesOf(value, ImportKind.Deity)[0],
          spells: gaps.map(({ name }) => name),
        },
        content.lookup,
      ),
      lores: skills.lores,
      spellAccess: [...spells.access],
    },
    skillGaps: skills.gaps,
    spellGaps: gaps,
  };
}

/**
 * The character `create` makes from an export: its background and class (and second class) picked, then the heritage
 * its ancestry offers, then each boost in the slots they open, the voluntary flaws (#550) and the feats in the slots
 * those open, the skills and Lores in the skill slots, the languages in the language slots (#308) and the spells in the
 * prepared and repertoire slots (#311); a matched feat, language or heritage no slot offers is kept on
 * the character as unplaced, flagged as breaking a rule rather than forced into a slot.
 */
export function importedCharacter(value: PathbuilderImport, content: ImportContent, create: Create): ImportedCharacter {
  const roots = rootChoices(value, content);
  const heritage = heritageChoice(value, content, create(roots).document);
  const picked = { ...roots, ...heritage.choices };
  const { document } = create(picked);
  const placement = placeBoosts(document, content.slots.boosts, value.boosts);
  const flaws = placeFlaws(document, content.slots.boosts, value.flaws);
  const built = { ...picked, ...placement.choices, ...flaws };
  const fills = slotFills(value, content, { create, choices: built });

  return {
    dualClass: SECOND_CLASS_SLOT in roots,
    character: create(fills.choices, { ...fills.unplaced, unplacedHeritage: heritage.unplacedHeritage }),
    unplaced: placement.unplaced,
    skillGaps: fills.skillGaps,
    spellGaps: fills.spellGaps,
    notOffered: secondClassNotOffered(value, content),
  };
}

/** The problem first, as the issue the UI shows, then the schema issues that explain it. */
function readIssues({ problem, issues }: PathbuilderReadFailure): Array<FieldIssue> {
  return [{ path: [], message: message(PROBLEM_MESSAGES[problem]) }, ...fieldIssues(issues)];
}

/** The export read again on the server; refused when it can't be read. */
export function readExport(raw: PathbuilderFileJson): PathbuilderImport {
  const read = readPathbuilderExport(raw);

  if (!read.ok) {
    throw new ValidationError(readIssues(read));
  }

  return read.value;
}

/** The loaded ancestry the export names; refused by name when there is none. */
export function matchedAncestry(value: PathbuilderImport, lookup: ContentLookup): AncestryId {
  const match = lookup.resolve(ImportKind.Ancestry, value.identity.ancestry);

  if (match === undefined) {
    throw new ValidationError([
      {
        path: ['build', 'ancestry'],
        message: message('character.validation.unmatchedAncestry', { ancestry: value.identity.ancestry }),
      },
    ]);
  }

  return AncestryId.parse(match.id);
}
