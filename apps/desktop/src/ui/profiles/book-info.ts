/**
 * What the profile editor says about each book: a short description in our own words where we have one, and what the
 * book adds (counts per kind) for every book, from the bundle index.
 */
import type { PackBundleInfo } from '../../engine/content-index';

const DESCRIPTIONS: Readonly<Record<string, string>> = {
  'player-core': 'The Remaster core for players: ancestries, backgrounds, eight classes, feats, spells, gear and the twenty core deities.',
  'player-core-2': 'More Remaster ancestries and classes (alchemist, barbarian, champion, monk, sorcerer and others).',
  'gm-core': 'Remaster rules for GMs: magic items, treasure and the optional rules a profile can switch on.',
  'monster-core': 'Remaster creatures; for companions, summons and battle forms.',
  'monster-core-2': 'More Remaster creatures.',
  'npc-core': 'Ready-made people and their gear.',
  'treasure-vault': 'Magic items, alchemical items and runes, remastered.',
  'rage-of-elements': 'The kineticist class and elemental options.',
  'war-of-immortals': 'The animist and exemplar classes, and mythic options.',
  'divine-mysteries': 'Over 400 deities (the core twenty are also in Player Core) and divine options for any character.',
  'battlecry': 'The commander and guardian classes, and options for war.',
  'core-rulebook': 'The pre-Remaster core rulebook (legacy, OGL).',
  'advanced-players-guide': 'Legacy classes (investigator, oracle, swashbuckler, witch), archetypes and options.',
  'secrets-of-magic': 'Legacy: the magus and summoner classes and more spells.',
  'guns-and-gears': 'Legacy: the gunslinger and inventor classes, firearms and constructs.',
  'dark-archive': 'Legacy: the psychic and thaumaturge classes and occult options.',
};

/** The kinds a book's counts mention, in order, with how they read. */
const COUNTED: ReadonlyArray<readonly [ReadonlyArray<string>, string, string]> = [
  [['ancestry'], 'ancestry', 'ancestries'],
  [['heritage'], 'heritage', 'heritages'],
  [['class'], 'class', 'classes'],
  [['archetype'], 'archetype', 'archetypes'],
  [['background'], 'background', 'backgrounds'],
  [['feat'], 'feat', 'feats'],
  [['spell'], 'spell', 'spells'],
  [['weapon', 'armor', 'shield', 'equipment', 'consumable', 'treasure', 'rune'], 'item', 'items'],
  [['deity'], 'deity', 'deities'],
  [['creature'], 'creature', 'creatures'],
];

/** What a book adds, counted: "8 ancestries · 8 classes · 848 feats · 470 spells". */
export function bookCounts(book: Pick<PackBundleInfo, 'kinds'>): string {
  return COUNTED.flatMap(([kinds, one, many]) => {
    const count = kinds.reduce((sum, kind) => sum + (book.kinds[kind] ?? 0), 0);

    return count === 0 ? [] : [`${count} ${count === 1 ? one : many}`];
  }).join(' · ');
}

export function bookDescription(id: string): string | undefined {
  return DESCRIPTIONS[id];
}
