import type { SpellPreparation } from '@pioneer/rules/rule-elements';
import { foldName } from '@pioneer/shared/utils';

import type { ImportedCaster } from './read-spells';

/** Where a spellcasting entry of the character is: its slug, how it casts and its tradition. */
export interface CasterHome {
  readonly slug: string;
  readonly preparation: SpellPreparation;
  readonly tradition: string;
}

function sameCasting(caster: ImportedCaster, entry: CasterHome): boolean {
  return caster.preparation === entry.preparation && foldName(caster.tradition) === foldName(entry.tradition);
}

/** Whether the caster's name is the entry's (the Oracle's `oracle`), either way round. */
function sameName(caster: ImportedCaster, entry: CasterHome): boolean {
  const casterKey = foldName(caster.name);
  const entryKey = foldName(entry.slug);

  return casterKey.includes(entryKey) || entryKey.includes(casterKey);
}

/**
 * Each caster's entry, of those that cast the same way (prepared or spontaneous, the same tradition). The casters that
 * share an entry's name take theirs first, in export order; then a caster no entry is named for takes the first entry
 * of its casting that no caster is named for. So a caster is never paired with an entry another caster names (an Oracle
 * Dedication listed before the Sorcerer would otherwise take the sorcerer's divine repertoire), and a caster with no
 * entry of its own (innate casting, a class or archetype the character lacks or whose entry the content doesn't give)
 * is left out: its spells are reported as having no entry.
 */
export function pairCasters<Entry extends CasterHome>(
  casters: ReadonlyArray<ImportedCaster>,
  entries: ReadonlyArray<Entry>,
): Map<ImportedCaster, Entry> {
  const namesOf = (caster: ImportedCaster): Array<Entry> =>
    entries.filter((entry) => sameCasting(caster, entry) && sameName(caster, entry));
  const named = new Set(casters.flatMap(namesOf));
  const taken = new Set<Entry>();
  const byName = new Map<ImportedCaster, Entry>();

  for (const caster of casters) {
    const entry = namesOf(caster).find((each) => !taken.has(each));

    if (entry !== undefined) {
      byName.set(caster, entry);
      taken.add(entry);
    }
  }

  const paired = new Map<ImportedCaster, Entry>();

  for (const caster of casters) {
    const unnamed = namesOf(caster).length === 0;
    const entry =
      byName.get(caster) ??
      (unnamed ? entries.find((each) => !taken.has(each) && !named.has(each) && sameCasting(caster, each)) : undefined);

    if (entry !== undefined) {
      paired.set(caster, entry);
      taken.add(entry);
    }
  }

  return paired;
}
