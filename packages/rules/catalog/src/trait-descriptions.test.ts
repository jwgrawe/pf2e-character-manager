import { describe, expect, test } from 'bun:test';

import { Glob } from 'bun';
import * as z from 'zod';

const PACKS = `${import.meta.dir}/../../../../content/packs`;

const NO_AON_TEXT = 'pf2e-8.6.0 has no description for it, and Archives of Nethys notes it has none either';

const NO_LEGACY_TEXT = 'a legacy-only trait: the pre-remaster pin (5.16.1) has no description for it';

/** The traits with no text in Foundry or on Archives of Nethys (ADR-0087), each with why. */
const WITHOUT_DESCRIPTION: ReadonlyMap<string, string> = new Map([
  ['graveknight', NO_AON_TEXT],
  ['kaiju', NO_AON_TEXT],
  ['pervasive-magic', NO_AON_TEXT],
  ['siktempora', NO_AON_TEXT],
  ['spellshot', NO_AON_TEXT],
  ['wraithvine', NO_AON_TEXT],
  ['chaotic', NO_LEGACY_TEXT],
  ['evil', NO_LEGACY_TEXT],
  ['good', NO_LEGACY_TEXT],
  ['lawful', NO_LEGACY_TEXT],
  ['open', NO_LEGACY_TEXT],
  ['abjuration', NO_LEGACY_TEXT],
  ['conjuration', NO_LEGACY_TEXT],
  ['divination', NO_LEGACY_TEXT],
  ['enchantment', NO_LEGACY_TEXT],
  ['evocation', NO_LEGACY_TEXT],
  ['half-elf', NO_LEGACY_TEXT],
  ['half-orc', NO_LEGACY_TEXT],
  ['metamagic', NO_LEGACY_TEXT],
  ['necromancy', NO_LEGACY_TEXT],
  ['transmutation', NO_LEGACY_TEXT],
]);

const Block = z.unknown();
const Trait = z.object({ slug: z.string(), description: z.array(Block) });
const Traits = z.array(Trait);

type Traits = z.infer<typeof Traits>;

async function traitEntries(): Promise<Traits> {
  const files = await Array.fromAsync(new Glob('**/trait.json').scan({ cwd: PACKS, onlyFiles: true }));

  const parsed = await Promise.all(
    files.map(async (file): Promise<Traits> => {
      const json: unknown = await Bun.file(`${PACKS}/${file}`).json();

      return Traits.parse(json);
    }),
  );

  return parsed.flat();
}

describe('trait descriptions', () => {
  test('every trait has a description unless it is listed with a reason', async () => {
    const traits = await traitEntries();
    const empty = traits.filter(({ description }) => description.length === 0);
    const slugs = empty.map(({ slug }) => slug.replace('trait:', ''));

    expect(slugs.toSorted().filter((slug) => !WITHOUT_DESCRIPTION.has(slug))).toEqual([]);
  });

  test('a listed trait without a description still has none, so the list shrinks', async () => {
    const traits = await traitEntries();

    const described = traits
      .filter(({ description }) => description.length > 0)
      .map(({ slug }) => slug.replace('trait:', ''));

    expect(described.filter((slug) => WITHOUT_DESCRIPTION.has(slug))).toEqual([]);
  });

  test('every listed trait is in the vocabulary', async () => {
    const traits = await traitEntries();
    const known = new Set(traits.map(({ slug }) => slug.replace('trait:', '')));

    expect([...WITHOUT_DESCRIPTION.keys()].filter((slug) => !known.has(slug))).toEqual([]);
  });
});
