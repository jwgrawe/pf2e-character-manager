import { describe, expect, test } from 'bun:test';

import { BookId } from '@pioneer/rules/sdk';

import { readFoundryRelease } from './foundry-release';
import type { FoundryRelease } from './foundry-release';
import { selectEntries, SkipReason } from './select-entries';
import { LEGACY } from './testing/legacy';
import type { Fields } from './translate-choice-reads';

const ROOT = 'pf2e-pf2e-8.6.0';
const guide = BookId.parse('advanced-players-guide');

const manifest = {
  packs: [
    { name: 'feats-srd', path: 'packs/feats', type: 'Item' },
    { name: 'spells-srd', path: 'packs/spells', type: 'Item' },
  ],
  languages: [{ lang: 'en', name: 'Main (English)', path: 'lang/en.json' }],
};

/** A feat of the Advanced Player's Guide, which Foundry marks OGL and pre-remaster. */
function feat(name: string): Fields {
  const publication = { title: "Pathfinder Advanced Player's Guide", license: 'OGL', remaster: false };

  return { _id: `${name}Id`, name, type: 'feat', img: 'icon.webp', system: { publication, rules: [] } };
}

function release(path: string, name: string): FoundryRelease {
  const files = {
    'system.pf2e.json': manifest,
    'static/lang/en.json': { PF2E: {} },
    [`packs/pf2e/feats/skill/${path}`]: feat(name),
  };

  return readFoundryRelease(
    new Map(Object.entries(files).map(([file, json]) => [`${ROOT}/${file}`, JSON.stringify(json)] as const)),
  );
}

describe('an OGL item printed only in a pre-remaster book', () => {
  test('is kept in its book with no licence of its own, the pack being OGL', () => {
    const { selected } = selectEntries(release('eye-for-numbers.json', 'Eye for Numbers'), new Set([guide]), LEGACY);

    expect(selected.map(({ book, license }) => [book, license])).toEqual([[guide, undefined]]);
  });

  test('leaves the rest of the book out', () => {
    const { selected, skipped } = selectEntries(release('other.json', 'Other Feat'), new Set([guide]), LEGACY);

    expect(selected).toEqual([]);
    expect(skipped.map(({ reason }) => reason)).toEqual([SkipReason.Legacy]);
  });
});

describe('a registered OGL book the registry does not flag legacy', () => {
  test('is skipped as legacy', () => {
    const publication = { title: 'Pathfinder Secrets of Magic', license: 'OGL', remaster: false };

    const wellspring = {
      _id: 'w',
      name: 'Wellspring Mage',
      type: 'feat',
      img: 'i.webp',
      system: { publication, rules: [] },
    };

    const files = {
      'system.pf2e.json': manifest,
      'static/lang/en.json': { PF2E: {} },
      'packs/pf2e/feats/wellspring.json': wellspring,
    };

    const loaded = readFoundryRelease(
      new Map(Object.entries(files).map(([file, json]) => [`${ROOT}/${file}`, JSON.stringify(json)] as const)),
    );

    const { selected, skipped } = selectEntries(loaded, new Set([BookId.parse('secrets-of-magic')]), LEGACY);

    expect(selected).toEqual([]);
    expect(skipped.map(({ reason }) => reason)).toEqual([SkipReason.Legacy]);
  });
});

const trance = (license: string): Fields => ({
  _id: 'trance',
  name: 'Beastmaster Trance',
  type: 'spell',
  img: 'icon.webp',
  system: {
    slug: 'beastmaster-trance',
    publication: { title: "Pathfinder Advanced Player's Guide", license, remaster: false },
    rules: [],
  },
});

function readTrance(license: string): FoundryRelease {
  const files = {
    'system.pf2e.json': manifest,
    'static/lang/en.json': { PF2E: {} },
    'packs/pf2e/spells/focus/beastmaster-trance.json': trance(license),
  };

  return readFoundryRelease(
    new Map(Object.entries(files).map(([file, json]) => [`${ROOT}/${file}`, JSON.stringify(json)] as const)),
  );
}

describe("Beastmaster Trance, an Advanced Player's Guide spell Player Core 2 reprints", () => {
  const playerCore2 = BookId.parse('player-core-2');

  test.each([
    { label: 'Player Core 2 targeted', license: 'OGL', targets: [playerCore2], books: ['player-core-2:OGL'] },
    { label: 'only the Advanced Player Guide targeted', license: 'OGL', targets: [guide], books: [] },
    { label: 'Foundry no longer marking it OGL', license: 'ORC', targets: [playerCore2], books: [] },
  ])('is read into Player Core 2 as OGL only with $label', ({ license, targets, books }) => {
    const { selected } = selectEntries(readTrance(license), new Set(targets), LEGACY);

    expect(selected.map(({ book, license: entryLicense }) => `${book}:${entryLicense}`)).toEqual([...books]);
  });
});
