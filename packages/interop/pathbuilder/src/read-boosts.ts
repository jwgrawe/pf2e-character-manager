import { BoostSource } from '@pioneer/character/domain';
import { AttributeSchema, Level } from '@pioneer/rules/sdk';
import type { Attribute } from '@pioneer/rules/sdk';

import type { PathbuilderBuild } from './pathbuilder-export';

/**
 * Attributes Pathbuilder boosted together, in export order: the ancestry's boosts (its own and any free ones, as one
 * set), the background's or class's at 1st level, or a free set. Gradual boosts taken between free levels join the
 * next free set.
 */
export interface ImportedBoosts {
  readonly source: BoostSource;
  readonly level: Level;
  readonly attributes: ReadonlyArray<Attribute>;
  /**
   * The level each of `attributes` was taken at, for a set of Gradual Attribute Boosts, where the free boosts come one
   * a level; absent for a set whose boosts all come at `level`.
   */
  readonly taken?: ReadonlyArray<Level> | undefined;
}

/** Whether any of `boosts` was taken at its own level: the export uses Gradual Attribute Boosts. */
export function usesGradualBoosts(boosts: ReadonlyArray<ImportedBoosts>): boolean {
  return boosts.some(({ taken }) => taken !== undefined);
}

const FIRST_LEVEL = Level.parse(1);

/** Free boosts come every fifth level; a gradual boost below one belongs to its set. */
const FREE_BOOST_INTERVAL = 5;

/** Pathbuilder's attribute abbreviations ("Str", "Dex") as attributes; anything else is left out. */
function namedAttributes(names: ReadonlyArray<string>): Array<Attribute> {
  return names.flatMap((name) => {
    const parsed = AttributeSchema.safeParse(name.trim().toLowerCase());

    return parsed.success ? [parsed.data] : [];
  });
}

/** The free set a boost taken at `level` belongs to: 1st level's, or the next fifth level's. */
function freeSetLevel(level: Level): Level {
  return level <= FIRST_LEVEL ? FIRST_LEVEL : Level.parse(Math.ceil(level / FREE_BOOST_INTERVAL) * FREE_BOOST_INTERVAL);
}

/** Whether a free boost at `level` is not at 1st or a fifth level: only Gradual Attribute Boosts takes one there. */
function isGradualLevel(level: Level): boolean {
  return level > FIRST_LEVEL && level % FREE_BOOST_INTERVAL !== 0;
}

function freeBoosts(levelled: Readonly<Record<string, ReadonlyArray<string>>>): Array<ImportedBoosts> {
  const levels = Object.entries(levelled)
    .flatMap(([key, names]) => {
      const level = Level.safeParse(Number(key));

      return level.success ? [{ level: level.data, names }] : [];
    })
    .toSorted((left, right) => left.level - right.level);

  const gradual = levels.some(({ level }) => isGradualLevel(level));
  const bySet = new Map<Level, Array<{ attribute: Attribute; taken: Level }>>();

  for (const { level, names } of levels) {
    const set = freeSetLevel(level);
    const boosts = namedAttributes(names).map((attribute) => ({ attribute, taken: level }));
    bySet.set(set, [...(bySet.get(set) ?? []), ...boosts]);
  }

  return [...bySet].map(([level, boosts]) => ({
    source: BoostSource.Free,
    level,
    attributes: boosts.map(({ attribute }) => attribute),
    taken: gradual && level > FIRST_LEVEL ? boosts.map(({ taken }) => taken) : undefined,
  }));
}

/**
 * The boosts Pathbuilder recorded, by set; none for an export without a breakdown. A dual class build records one
 * class boost for each class in `classBoosts`, the first class's then the second's, which are two sets here.
 */
export function readBoosts(build: PathbuilderBuild, dualClass: boolean): Array<ImportedBoosts> {
  const { breakdown } = build.abilities;

  if (breakdown === undefined) {
    return [];
  }

  const [firstClass = [], secondClass = []] = dualClass
    ? breakdown.classBoosts.map((name) => [name])
    : [breakdown.classBoosts];

  const firstLevel: Array<[BoostSource, ReadonlyArray<string>]> = [
    [BoostSource.Ancestry, [...breakdown.ancestryBoosts, ...breakdown.ancestryFree]],
    [BoostSource.Background, breakdown.backgroundBoosts],
    [BoostSource.Class, firstClass],
    [BoostSource.SecondClass, secondClass],
  ];

  return [
    ...firstLevel.flatMap(([source, names]): Array<ImportedBoosts> => {
      const attributes = namedAttributes(names);

      return attributes.length === 0 ? [] : [{ source, level: FIRST_LEVEL, attributes }];
    }),
    ...freeBoosts(breakdown.mapLevelledBoosts),
  ];
}

/**
 * The attributes Pathbuilder flawed at 1st level, in export order: voluntary flaws, and possibly the ancestry's own.
 * None for an export without a breakdown.
 */
export function readFlaws(build: PathbuilderBuild): Array<Attribute> {
  return namedAttributes(build.abilities.breakdown?.ancestryFlaws ?? []);
}
