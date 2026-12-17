import { SlotRank, SpellPreparation } from '@pioneer/rules/rule-elements';

import { PathbuilderName } from './import-kind';
import type { PathbuilderBuild } from './pathbuilder-export';

/** How a caster casts, as far as the character can hold: prepared or spontaneous slots; anything else (innate) is neither. */
type CasterPreparation = typeof SpellPreparation.Prepared | typeof SpellPreparation.Spontaneous | undefined;

/** The spells a caster has at one rank; Pathbuilder's rank 0 is the cantrips. */
export interface ImportedSpellRank {
  readonly rank: number | typeof SlotRank.Cantrip;
  readonly spells: ReadonlyArray<PathbuilderName>;
}

/** One `spellCasters` row: a class's casting, or an archetype's, a feat's or a heritage's. */
export interface ImportedCaster {
  /** "Oracle", "Archetype Sorcerer", "Grown of Oak": the class, or the feat or heritage that gives the casting. */
  readonly name: PathbuilderName;
  /** The tradition as Pathbuilder wrote it ("divine"). */
  readonly tradition: PathbuilderName;
  /** Undefined for innate casting, which has no slots to fill. */
  readonly preparation: CasterPreparation;
  readonly innate: boolean;
  /** The ranks that list a spell, lowest first. */
  readonly ranks: ReadonlyArray<ImportedSpellRank>;
  /** Pathbuilder's spell slots per rank, cantrips first; compared with the engine's, never imported. */
  readonly perDay: ReadonlyArray<number>;
}

const PREPARATION_BY_WORD: ReadonlyMap<string, CasterPreparation> = new Map([
  ['prepared', SpellPreparation.Prepared],
  ['spontaneous', SpellPreparation.Spontaneous],
]);

function named(raw: string): PathbuilderName | undefined {
  const trimmed = raw.trim();

  return trimmed === '' ? undefined : PathbuilderName.parse(trimmed);
}

/** The export's casters in order; a caster with no name or tradition is left out. */
export function importedCasters(build: PathbuilderBuild): Array<ImportedCaster> {
  return build.spellCasters.flatMap((caster): Array<ImportedCaster> => {
    const name = named(caster.name);
    const tradition = named(caster.magicTradition);

    if (name === undefined || tradition === undefined) {
      return [];
    }

    const ranks = caster.spells
      .toSorted((left, right) => left.spellLevel - right.spellLevel)
      .flatMap(({ spellLevel, list }): Array<ImportedSpellRank> => {
        const spells = list.flatMap((spell) => named(spell) ?? []);

        return spells.length === 0 ? [] : [{ rank: spellLevel === 0 ? SlotRank.Cantrip : spellLevel, spells }];
      });

    return [
      {
        name,
        tradition,
        preparation: caster.innate ? undefined : PREPARATION_BY_WORD.get(caster.spellcastingType.trim().toLowerCase()),
        innate: caster.innate,
        ranks,
        perDay: caster.perDay,
      },
    ];
  });
}
