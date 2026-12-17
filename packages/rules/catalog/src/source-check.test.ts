import { describe, expect, test } from 'bun:test';

import { ContentPack, contentPackFromFiles } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import { contentId, ContentLicense, EntrySlug, PackId, RulesMessage, SourceKind, SourceRef } from '@pioneer/rules/sdk';
import { message } from '@pioneer/shared/kernel';
import type { FieldIssue } from '@pioneer/shared/kernel';
import type * as z from 'zod';

import { bookRegistry } from './book-registry';
import { checkPackSources, SourceCheckError, sourceIssues } from './source-check';
import type { SourcedEntry } from './source-check';

const AUTHOR = '00000000-0000-4000-8000-000000000002';

/** The issues with `homebrew/sanity` citing `sources`. */
function issuesCiting(...sources: ReadonlyArray<z.input<typeof SourceRef>>): ReadonlyArray<FieldIssue> {
  const entry: SourcedEntry = {
    pack: PackId.parse('homebrew'),
    slug: EntrySlug.parse('statistic:sanity'),
    sources: sources.map((source) => SourceRef.parse(source)),
  };

  return sourceIssues(entry, bookRegistry);
}

function book(id: string): z.input<typeof SourceRef> {
  return { kind: SourceKind.Book, book: id, page: 1 };
}

function homebrew(pack: string): z.input<typeof SourceRef> {
  return { kind: SourceKind.Homebrew, author: AUTHOR, pack };
}

/** The entries `checkPackSources` rejects in `pack`. */
function rejected(pack: ContentPack): ReadonlyArray<string> {
  try {
    checkPackSources(pack, bookRegistry);

    return [];
  } catch (error) {
    if (error instanceof SourceCheckError) {
      return error.entries.map((missourced) => missourced.entry);
    }

    throw error;
  }
}

describe('source checks', () => {
  test('a registered book, a web page and the own pack as homebrew all pass', () => {
    const web = { kind: SourceKind.Web, url: 'https://example.com/sanity' } as const;
    expect(issuesCiting(book('player-core'), web, homebrew('homebrew'))).toStrictEqual([]);
  });

  test('names the entry, the source and the book that is not registered', () => {
    expect(issuesCiting(book('player-core'), book('bestiary'))).toStrictEqual([
      {
        path: ['sources', 1, 'book'],
        message: message(RulesMessage.SourceUnknownBook, {
          entry: 'homebrew/statistic:sanity',
          index: 1,
          book: 'bestiary',
        }),
      },
    ]);
  });

  test('rejects a homebrew source from another pack', () => {
    expect(issuesCiting(homebrew('someone-else'))).toStrictEqual([
      {
        path: ['sources', 0, 'pack'],
        message: message(RulesMessage.SourceHomebrewPack, {
          entry: 'homebrew/statistic:sanity',
          index: 0,
          pack: 'homebrew',
          sourcePack: 'someone-else',
        }),
      },
    ]);
  });

  test('a pack whose entries pass is returned as is', () => {
    const pack = new ContentPackBuilder().withId('homebrew').withStatistic('sanity').build();
    expect(checkPackSources(pack, bookRegistry)).toBe(pack);
  });

  test('a wrongly sourced pack fails with every rejected entry', () => {
    const pack = new ContentPackBuilder()
      .withId('homebrew')
      .withAncestry('lizardfolk', { sources: [book('bestiary')] })
      .withStatistic('sanity', { sources: [homebrew('someone-else')] })
      .withStatistic('luck')
      .build();

    expect(rejected(pack)).toStrictEqual(['homebrew/ancestry:lizardfolk', 'homebrew/statistic:sanity']);
  });

  test('checks variant rules too', () => {
    const pack = ContentPack.define({
      manifest: { id: 'homebrew', title: 'Homebrew', publisher: 'Tests', license: ContentLicense.Homebrew },
      ancestries: [],
      creatures: [],
      variantRules: [{ slug: 'variant-rule:gritty', name: 'Gritty', sources: [book('bestiary')], rules: [] }],
    });

    expect(rejected(pack)).toStrictEqual(['homebrew/variant-rule:gritty']);
  });

  test('checks entries of kinds the registry does not hold yet', () => {
    const pack = contentPackFromFiles(
      { id: 'homebrew', title: 'Homebrew', publisher: 'Tests', license: ContentLicense.Homebrew },
      [
        [
          {
            id: contentId(PackId.parse('homebrew'), EntrySlug.parse('language:lizard')),
            pack: 'homebrew',
            kind: 'language',
            slug: 'language:lizard',
            name: 'Lizard',
            rarity: 'common',
            traits: [],
            sources: [book('bestiary')],
            description: [],
            rules: [],
            data: {},
          },
        ],
      ],
    );

    expect(rejected(pack)).toStrictEqual(['homebrew/language:lizard']);
  });
});
