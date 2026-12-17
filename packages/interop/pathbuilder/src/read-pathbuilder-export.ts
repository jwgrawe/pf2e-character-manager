import { CharacterLevel, CharacterName } from '@pioneer/character/domain';
import { Attribute, AttributeModifier, AttributeModifiers, Proficiency } from '@pioneer/rules/sdk';
import type { AttributeModifiersWire } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { ImportKind, PathbuilderName } from './import-kind';
import type { ImportedName } from './import-kind';
import { PathbuilderBuild, PathbuilderExport, PathbuilderFileJson } from './pathbuilder-export';
import { readBoosts, readFlaws } from './read-boosts';
import type { ImportedBoosts } from './read-boosts';
import { importedFeats } from './read-feats';
import type { ImportedFeat } from './read-feats';
import { importedCoins, importedContainers, importedItems } from './read-items';
import type { ImportedCoins, ImportedContainer, ImportedItem } from './read-items';
import { importedCasters } from './read-spells';
import type { ImportedCaster } from './read-spells';

/** Why an export could not be read. The UI maps each to a message key. */
export const PathbuilderProblem = {
  /** Not JSON, or JSON that isn't a Pathbuilder export. */
  Malformed: 'malformed',
  /** Pathbuilder wrote `success: false`: its own export failed. */
  ExportFailed: 'export-failed',
} as const;

export type PathbuilderProblem = ValueOf<typeof PathbuilderProblem>;

/** A lore skill and its rank. Lores are skills, not content entries, so they are carried, not matched. */
export interface ImportedLore {
  readonly name: PathbuilderName;
  readonly rank: Proficiency;
}

/** The parts of a character Pioneer's model can hold today, named as Pathbuilder named them. */
export interface PathbuilderIdentity {
  readonly ancestry: PathbuilderName;
  readonly heritage: PathbuilderName | undefined;
  readonly background: PathbuilderName | undefined;
  /** Class first, then the dual class when the build has one. */
  readonly classes: ReadonlyArray<PathbuilderName>;
}

/**
 * Values Pathbuilder computed. Kept apart and never imported (ADR-0004): the discrepancy report (#312) compares
 * them with the engine's.
 */
export type PathbuilderReported = Pick<
  PathbuilderBuild,
  'acTotal' | 'attributes' | 'focus' | 'focusPoints' | 'keyability' | 'mods' | 'proficiencies'
>;

/** A Pathbuilder export read into Pioneer's terms, before any content is matched. */
export interface PathbuilderImport {
  readonly name: CharacterName;
  readonly level: CharacterLevel;
  /** Pathbuilder's modifiers, from its scores: compared with what the boosts give, never stored (ADR-0004). */
  readonly attributes: AttributeModifiers;
  readonly boosts: ReadonlyArray<ImportedBoosts>;
  /** The attributes Pathbuilder flawed: voluntary flaws, and possibly the ancestry's own. */
  readonly flaws: ReadonlyArray<Attribute>;
  readonly identity: PathbuilderIdentity;
  /** Every reference to a content entry, in export order, repeats kept. */
  readonly names: ReadonlyArray<ImportedName>;
  readonly lores: ReadonlyArray<ImportedLore>;
  /** The ranks Pathbuilder gives its skills, by the lower-case names it uses ("athletics"), untrained ones too. */
  readonly skills: Readonly<Record<string, Proficiency>>;
  /** Equipment, then weapons, then armour, in export order. */
  readonly items: ReadonlyArray<ImportedItem>;
  /** Pathbuilder's gear containers, which equipment rows in `items` name. */
  readonly containers: ReadonlyArray<ImportedContainer>;
  /** Every feat row in export order, awarded and heritage feats too. */
  readonly feats: ReadonlyArray<ImportedFeat>;
  readonly coins: ImportedCoins;
  /** Every `spellCasters` row, in export order. */
  readonly casters: ReadonlyArray<ImportedCaster>;
  readonly reported: PathbuilderReported;
}

export interface PathbuilderRead {
  readonly ok: true;
  readonly value: PathbuilderImport;
}

export interface PathbuilderReadFailure {
  readonly ok: false;
  readonly problem: PathbuilderProblem;
  readonly issues: ReadonlyArray<z.core.$ZodIssue>;
}

export type PathbuilderReadResult = PathbuilderRead | PathbuilderReadFailure;

/** Pathbuilder's placeholders for "nothing chosen". */
const UNSET_NAMES: ReadonlySet<string> = new Set(['', 'Not set', 'None']);

const SCORE_BASE = 10;
const SCORE_STEP = 2;

const EXPERT_SCORE = 4;
const MASTER_SCORE = 6;
const LEGENDARY_SCORE = 8;

export const RANK_BY_NUMBER: ReadonlyMap<number, Proficiency> = new Map([
  [0, Proficiency.Untrained],
  [SCORE_STEP, Proficiency.Trained],
  [EXPERT_SCORE, Proficiency.Expert],
  [MASTER_SCORE, Proficiency.Master],
  [LEGENDARY_SCORE, Proficiency.Legendary],
]);

function failure(problem: PathbuilderProblem, issues: ReadonlyArray<z.core.$ZodIssue> = []): PathbuilderReadFailure {
  return { ok: false, problem, issues };
}

function chosen(name: string | null | undefined): PathbuilderName | undefined {
  const trimmed = name?.trim() ?? '';

  return UNSET_NAMES.has(trimmed) ? undefined : PathbuilderName.parse(trimmed);
}

/** Remaster modifier from a legacy score: (score - 10) / 2, rounded down (ADR-0014). */
function modifier(score: number): AttributeModifier {
  return AttributeModifier.parse(Math.floor((score - SCORE_BASE) / SCORE_STEP));
}

function attributeModifiers(build: PathbuilderBuild): AttributeModifiers {
  const { abilities } = build;

  const wire: AttributeModifiersWire = {
    [Attribute.Strength]: modifier(abilities.str),
    [Attribute.Dexterity]: modifier(abilities.dex),
    [Attribute.Constitution]: modifier(abilities.con),
    [Attribute.Intelligence]: modifier(abilities.int),
    [Attribute.Wisdom]: modifier(abilities.wis),
    [Attribute.Charisma]: modifier(abilities.cha),
  };

  return new AttributeModifiers(wire);
}

function named(kind: ImportKind, names: ReadonlyArray<string | null | undefined>): Array<ImportedName> {
  return names.flatMap((raw) => {
    const name = chosen(raw);

    return name === undefined ? [] : [{ kind, name }];
  });
}

function spellNames(build: PathbuilderBuild): Array<string | undefined> {
  const casters = build.spellCasters.flatMap((caster) => caster.spells.flatMap((rank) => rank.list));
  const focus = Object.values(build.focus).flatMap((byAttribute) => Object.values(byAttribute));

  return [...casters, ...focus.flatMap((entry) => entry.focusCantrips), ...focus.flatMap((entry) => entry.focusSpells)];
}

/** The names of the formulas Pathbuilder lists, across its groups. */
function formulaNames(build: PathbuilderBuild): Array<string> {
  return build.formula.flatMap((row) => row.known);
}

function contentNames(build: PathbuilderBuild): Array<ImportedName> {
  return [
    ...named(ImportKind.Ancestry, [build.ancestry]),
    ...named(ImportKind.Heritage, [build.heritage]),
    ...named(ImportKind.Background, [build.background]),
    ...named(ImportKind.Class, [build.class, build.dualClass]),
    ...named(ImportKind.Deity, [build.deity]),
    ...named(
      ImportKind.Feat,
      build.feats.map(([name]) => name),
    ),
    ...named(ImportKind.ClassFeature, build.specials),
    ...named(ImportKind.Spell, spellNames(build)),
    ...named(ImportKind.Ritual, build.rituals),
    ...named(
      ImportKind.Item,
      importedItems(build).map((item) => item.name),
    ),
    ...named(ImportKind.Formula, formulaNames(build)),
    ...named(ImportKind.Language, build.languages),
  ];
}

function lores(build: PathbuilderBuild): Array<ImportedLore> {
  return build.lores.flatMap(([raw, number]) => {
    const name = chosen(raw);
    const rank = RANK_BY_NUMBER.get(number);

    return name === undefined || rank === undefined ? [] : [{ name, rank }];
  });
}

function skillRanks(build: PathbuilderBuild): Record<string, Proficiency> {
  return Object.fromEntries(
    Object.entries(build.proficiencies).flatMap(([name, number]) => {
      const rank = RANK_BY_NUMBER.get(number);

      return rank === undefined ? [] : [[name, rank]];
    }),
  );
}

function identity(build: PathbuilderBuild, ancestry: PathbuilderName): PathbuilderIdentity {
  return {
    ancestry,
    heritage: chosen(build.heritage),
    background: chosen(build.background),
    classes: [chosen(build.class), chosen(build.dualClass)].filter((name) => name !== undefined),
  };
}

function toImport(build: PathbuilderBuild): PathbuilderReadResult {
  const name = CharacterName.safeParse(build.name);
  const ancestry = chosen(build.ancestry);

  if (!name.success) {
    return failure(
      PathbuilderProblem.Malformed,
      name.error.issues.map((issue) => ({ ...issue, path: ['build', 'name', ...issue.path] })),
    );
  }

  if (ancestry === undefined) {
    const issue: z.core.$ZodIssue = {
      code: 'custom',
      path: ['build', 'ancestry'],
      message: 'Pathbuilder export has no ancestry',
      input: build.ancestry,
    };

    return failure(PathbuilderProblem.Malformed, [issue]);
  }

  const classes = identity(build, ancestry);

  const value: PathbuilderImport = {
    name: name.data,
    level: CharacterLevel.parse(build.level),
    attributes: attributeModifiers(build),
    boosts: readBoosts(build, classes.classes.length > 1),
    flaws: readFlaws(build),
    identity: classes,
    names: contentNames(build),
    lores: lores(build),
    skills: skillRanks(build),
    items: importedItems(build),
    containers: importedContainers(build),
    feats: importedFeats(build),
    coins: importedCoins(build),
    casters: importedCasters(build),
    reported: {
      acTotal: build.acTotal,
      attributes: build.attributes,
      focus: build.focus,
      focusPoints: build.focusPoints,
      keyability: build.keyability,
      mods: build.mods,
      proficiencies: build.proficiencies,
    },
  };

  return { ok: true, value };
}

/** An export as it arrives: its text, or JSON already parsed. */
export type PathbuilderInput =
  | string
  | number
  | boolean
  | null
  | undefined
  | ReadonlyArray<PathbuilderInput>
  | { readonly [key: string]: PathbuilderInput };

const NOT_JSON = Symbol('not JSON');

function parseJson(text: string): PathbuilderInput | typeof NOT_JSON {
  try {
    return PathbuilderFileJson.parse(JSON.parse(text));
  } catch {
    return NOT_JSON;
  }
}

/** The export's JSON: a string is its text, parsed; anything else is JSON already. */
function jsonOf(input: PathbuilderInput): PathbuilderInput | typeof NOT_JSON {
  const text = z.string().safeParse(input);

  return text.success ? parseJson(text.data) : input;
}

/**
 * Read a Pathbuilder 2e export: the parsed JSON object, or its text. Never throws; a file that isn't a usable
 * export comes back as a problem with the zod issues that explain it.
 */
export function readPathbuilderExport(input: PathbuilderInput): PathbuilderReadResult {
  const json = jsonOf(input);

  if (json === NOT_JSON) {
    return failure(PathbuilderProblem.Malformed);
  }

  const parsed = PathbuilderExport.safeParse(json);

  if (!parsed.success) {
    return failure(PathbuilderProblem.Malformed, parsed.error.issues);
  }

  const { success, build } = parsed.data;

  if (!success) {
    return failure(PathbuilderProblem.ExportFailed);
  }

  if (build === undefined) {
    return failure(PathbuilderProblem.Malformed, PathbuilderBuild.safeParse(undefined).error?.issues ?? []);
  }

  return toImport(build);
}
