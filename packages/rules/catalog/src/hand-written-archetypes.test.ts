import { describe, expect, test } from 'bun:test';

import { ContentRegistry } from '@pioneer/rules/rule-elements';
import type { ContentEntry } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';

import { contentCatalog } from './official-packs';

/** The archetypes and deities written by hand from Archives of Nethys, which Foundry has no page for. */

const registry = new ContentRegistry();

await Promise.all(contentCatalog.map(async (loader) => registry.load(loader)));

const entries: ReadonlyArray<ContentEntry> = registry.packs.flatMap((pack) => pack.otherEntries);

const ARCHETYPES: ReadonlyArray<readonly [pack: string, name: string, page: number]> = [
  ['war-of-immortals', 'Apocalypse Rider', 106],
  ['war-of-immortals', 'Archfiend', 110],
  ['war-of-immortals', 'Ascended Celestial', 114],
  ['war-of-immortals', 'Beast Lord', 118],
  ['war-of-immortals', 'Broken Chain', 122],
  ['war-of-immortals', 'Eternal Legend', 126],
  ['war-of-immortals', 'Godling', 130],
  ['war-of-immortals', 'Prophesied Monarch', 134],
  ['war-of-immortals', 'Wildspell', 138],
  ['cheliax-infernal-inheritance', 'Hellbound Aspirant', 78],
  ['cheliax-infernal-inheritance', 'Infernal Pactbreaker', 126],
  ['cheliax-infernal-inheritance', 'Midnight Illusionist', 150],
  ['rage-of-elements', 'Elementalist', 58],
];

const DEITIES: ReadonlyArray<readonly [name: string, page: number]> = [
  ['Kugaptee', 292],
  ['Musagani', 292],
  ['Sigek', 293],
];

function inPack(pack: string, kind: ContentKind, name: string): ContentEntry | undefined {
  return entries.find((entry) => entry.kind === kind && entry.name === name && String(entry.pack) === pack);
}

describe('Archetypes written from Archives of Nethys', () => {
  test.each(ARCHETYPES)('%s: %s opens with its dedication feat and cites its page', (pack, name, page) => {
    const found = inPack(pack, ContentKind.Archetype, name);

    const dedication = entries.find(
      (entry) => found?.kind === ContentKind.Archetype && entry.id === found.data.dedication,
    );

    expect(String(dedication?.name)).toBe(`${name} Dedication`);
    expect(found?.sources.map((source) => (source.kind === 'book' ? Number(source.page) : undefined))).toEqual([page]);
  });

  test.each(ARCHETYPES)('%s: %s is the archetype of its dedication feat', (pack, name) => {
    const found = inPack(pack, ContentKind.Archetype, name);

    const dedication = entries.find(
      (entry) => found?.kind === ContentKind.Archetype && entry.id === found.data.dedication,
    );

    expect(found?.id).toBeDefined();
    expect(dedication?.kind === ContentKind.Feat ? dedication.data.archetype : undefined).toBe(found?.id);
  });
});

describe('Deities of Season of Ghosts', () => {
  test.each(DEITIES)('%s is a deity of the unholy cited at page %d', (name, page) => {
    const found = inPack('season-of-ghosts', ContentKind.Deity, name);

    expect(found?.kind === ContentKind.Deity ? found.data.sanctification : undefined).toEqual({
      modal: 'must',
      what: ['unholy'],
    });
    expect(found?.sources.map((source) => (source.kind === 'book' ? Number(source.page) : undefined))).toEqual([page]);
  });
});
