import { describe, expect, test } from 'bun:test';

import { SpellPreparation } from '@pioneer/rules/rule-elements';

import { pairCasters } from './caster-pairing';
import type { CasterHome } from './caster-pairing';
import { PathbuilderName } from './import-kind';
import type { ImportedCaster } from './read-spells';

function caster(name: string, tradition: string, preparation: ImportedCaster['preparation'] = SpellPreparation.Spontaneous): ImportedCaster {
  return {
    name: PathbuilderName.parse(name),
    tradition: PathbuilderName.parse(tradition),
    preparation,
    innate: false,
    ranks: [],
    perDay: [],
  };
}

function entry(slug: string, tradition: string, preparation: CasterHome['preparation'] = SpellPreparation.Spontaneous): CasterHome {
  return { slug, tradition, preparation };
}

/** The pairs as caster name → entry slug. */
function pairs(casters: ReadonlyArray<ImportedCaster>, entries: ReadonlyArray<CasterHome>): Record<string, string> {
  return Object.fromEntries([...pairCasters(casters, entries)].map(([each, home]) => [String(each.name), home.slug]));
}

describe('pairCasters', () => {
  test('pairs a caster with the entry of its name that casts the same way', () => {
    expect(pairs([caster('Oracle', 'divine')], [entry('oracle', 'divine')])).toEqual({ Oracle: 'oracle' });
  });

  test('a caster with no entry of its name takes one of its casting that no caster is named for', () => {
    expect(pairs([caster('Grown of Oak', 'primal')], [entry('nature-spells', 'primal')])).toEqual({
      'Grown of Oak': 'nature-spells',
    });
  });

  test("never takes the entry another caster is named for, whatever the export's order", () => {
    // The oracle dedication gives no entry in the content, so its spells have none; they never go in the sorcerer's.
    const casters = [caster('Oracle Dedication', 'divine'), caster('Sorcerer', 'divine')];

    expect(pairs(casters, [entry('sorcerer', 'divine')])).toEqual({ Sorcerer: 'sorcerer' });
  });

  test('a named caster whose entry another took gets none rather than a substitute', () => {
    const casters = [caster('Witch', 'occult', SpellPreparation.Prepared), caster('Witch Dedication', 'occult', SpellPreparation.Prepared)];
    const entries = [entry('witch', 'occult', SpellPreparation.Prepared), entry('bard', 'occult', SpellPreparation.Prepared)];

    expect(pairs(casters, entries)).toEqual({ Witch: 'witch' });
  });

  test('a different tradition or preparation is never paired', () => {
    expect(pairs([caster('Oracle', 'divine')], [entry('oracle', 'occult'), entry('oracle', 'divine', SpellPreparation.Prepared)])).toEqual({});
  });
});
