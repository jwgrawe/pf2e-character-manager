import { ContentPack } from '@pioneer/rules/rule-elements';
import type { ContentEntry } from '@pioneer/rules/rule-elements';
import { ContentId, contentId, ContentKind, ContentLicense, EntrySlug, PackId } from '@pioneer/rules/sdk';
import type * as z from 'zod';

import entries from './player-core-classes.json';

/**
 * Player Core's eight classes as the importer translates them from `pf2e-8.6.0` (`content/import/player-core.json`):
 * each class with its starting ranks, every rule element the import translates, and the class features it grants at
 * 1st level, with the Expert, Master and Legendary Spellcaster features that raise a caster's rank later (a class's
 * grants of features left out are dropped); each subclass feature with the Player Core options its tag query offers.
 * Descriptions are left out, and every source is page 1 of Player Core, a placeholder the import tests'
 * `contentEntry` gives to pass the source check: test data only, never a pack's source. Regenerate it with the
 * importer rather than editing it by hand; domain tests use it because they cannot load the committed `player-core`
 * pack.
 */
export const PLAYER_CORE_CLASS_PACK = PackId.parse('player-core');

/** Bard, cleric, druid, fighter, ranger, rogue, witch and wizard. */
export type PlayerCoreClass = 'bard' | 'cleric' | 'druid' | 'fighter' | 'ranger' | 'rogue' | 'witch' | 'wizard';

export const PLAYER_CORE_CLASSES: ReadonlyArray<PlayerCoreClass> = [
  'bard',
  'cleric',
  'druid',
  'fighter',
  'ranger',
  'rogue',
  'witch',
  'wizard',
];

const ALL = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

/** Player Core's human, the ancestry `CharacterBuilder` gives a character unless told otherwise. */
const HUMAN = {
  slug: 'ancestry:human',
  name: 'Human',
  hitPoints: 8,
  size: 'medium',
  speed: 25,
  traits: ['human', 'humanoid'],
  boosts: [ALL, ALL],
  flaws: [],
  sources: [{ kind: 'book', book: 'player-core', page: 62 }],
} as const;

type PackEntries = ReadonlyArray<z.input<typeof ContentEntry>>;

/** The entries with the bard's Signature Spells naming every repertoire spell a signature spell, as the Animist's are. */
function everySignatureEntries(): PackEntries {
  return entries.map((entry) =>
    entry.name === 'Signature Spells'
      ? { ...entry, rules: [{ key: 'SignatureSpells', entry: 'bard', every: true }] }
      : entry,
  );
}

/**
 * The pack: Player Core's human, and the classes with their 1st-level class features. `everySignature` makes the bard's
 * every repertoire spell a signature spell, to test that form of the element.
 */
export function playerCoreClasses({ everySignature = false }: { readonly everySignature?: boolean } = {}): ContentPack {
  return ContentPack.define({
    manifest: {
      id: PLAYER_CORE_CLASS_PACK,
      title: 'Player Core classes (test)',
      publisher: 'Paizo',
      license: ContentLicense.Orc,
    },
    ancestries: [HUMAN],
    creatures: [],
    statistics: [],
    rollOptionNamespaces: {},
    otherEntries: everySignature ? everySignatureEntries() : entries,
  });
}

/** The id of the pack's entry of `kind` named `name` (`class`, `cleric`). */
export function playerCoreId(kind: ContentKind, name: string): ContentId {
  return ContentId.parse(contentId(PLAYER_CORE_CLASS_PACK, EntrySlug.parse(`${kind}:${name}`)));
}

/** The id of a Player Core class. */
export function playerCoreClassId(name: PlayerCoreClass): ContentId {
  return playerCoreId(ContentKind.Class, name);
}
