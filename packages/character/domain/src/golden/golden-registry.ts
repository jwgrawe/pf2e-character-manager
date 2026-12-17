import { contentCatalog } from '@pioneer/rules/catalog/official-packs';
import { ContentRegistry } from '@pioneer/rules/rule-elements';

/**
 * The Remaster core books the golden characters are built from, by pack id; Guns & Gears for the gunslinger. Guns &
 * Gears and Rage of Elements also hold class features the core classes grant, as Foundry keeps one copy of a feature
 * several books print: Weapon Specialization, and Perception and Will Expertise.
 */
export const GOLDEN_PACKS: ReadonlyArray<string> = [
  'core-rules',
  'player-core',
  'player-core-2',
  'gm-core',
  'guns-and-gears',
  'rage-of-elements',
];

/**
 * A registry of the official `packs` (by id), loaded from `content/packs`. Throws when a pack is not in the catalog,
 * so a renamed pack fails the tests that read it rather than leaving them without its content.
 */
export async function officialRegistry(packs: ReadonlyArray<string> = GOLDEN_PACKS): Promise<ContentRegistry> {
  const registry = new ContentRegistry();
  const loaders = packs.map((id) => {
    const found = contentCatalog.find((loader) => String(loader.id) === id);

    if (found === undefined) {
      throw new Error(`${id} is not an official pack`);
    }

    return found;
  });

  await Promise.all(loaders.map(async (loader) => registry.load(loader)));

  return registry;
}
