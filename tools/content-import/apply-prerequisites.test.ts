import { describe, expect, test } from 'bun:test';

import { prerequisiteCoverage, prerequisiteMatches } from '@pioneer/rules/catalog';
import type { PrerequisiteMatch } from '@pioneer/rules/catalog';
import { officialPacks } from '@pioneer/rules/catalog/official-packs';
import { ContentKey, ContentKind, ContentText, predicateOf } from '@pioneer/rules/sdk';

import { withPrerequisites } from './apply-prerequisites.ts';

const TIMEOUT = 120_000;

const match = (slug: string, fields: Partial<PrerequisiteMatch>): PrerequisiteMatch => ({
  entry: ContentKey.parse(`player-core/${slug}`),
  prerequisitePredicate: undefined,
  prerequisiteClauses: undefined,
  ...fields,
});

describe('apply prerequisites (E24)', () => {
  test('adds what the matcher read to a feat, keeps a field it has, and leaves the rest of the file as it was', () => {
    const raw = [
      { slug: 'feat:shield-warden', kind: 'feat', data: { category: 'class', prerequisites: [] }, name: 'Shield Warden' },
      {
        slug: 'feat:corrected',
        kind: 'feat',
        data: { category: 'class', prerequisitePredicate: { nodes: ['feat:other'], roots: [0] } },
      },
      { slug: 'feat:untouched', kind: 'feat', data: { category: 'general' } },
    ];

    const matches = new Map([
      ['feat:shield-warden', match('feat:shield-warden', { prerequisitePredicate: predicateOf(['feat:shield-block']) })],
      [
        'feat:corrected',
        match('feat:corrected', {
          prerequisitePredicate: predicateOf(['feat:shield-block']),
          prerequisiteClauses: [
            { text: ContentText.parse('Shield Block'), predicate: predicateOf(['feat:shield-block']) },
            { text: ContentText.parse('a construct companion'), predicate: undefined },
          ],
        }),
      ],
    ]);

    const { entries, changed } = withPrerequisites(raw, matches);

    expect(changed).toBe(2);
    expect(entries[0]).toStrictEqual({
      slug: 'feat:shield-warden',
      kind: 'feat',
      data: { category: 'class', prerequisites: [], prerequisitePredicate: { nodes: ['feat:shield-block'], roots: [0] } },
      name: 'Shield Warden',
    });
    expect(Object.keys(entries[0] as object)).toStrictEqual(['slug', 'kind', 'data', 'name']);
    expect(entries[1]).toStrictEqual({
      slug: 'feat:corrected',
      kind: 'feat',
      data: {
        category: 'class',
        prerequisitePredicate: { nodes: ['feat:other'], roots: [0] },
        prerequisiteClauses: [
          { text: 'Shield Block', predicate: { nodes: ['feat:shield-block'], roots: [0] } },
          { text: 'a construct companion' },
        ],
      },
    });
    expect(entries[2]).toBe(raw[2]);
  });

  test(
    'the committed packs hold everything the matcher reads, and few feats are left that the builder cannot check',
    async () => {
      const entries = (await Promise.all(officialPacks.map(async (loader) => (await loader.load()).entries))).flat();
      const coverage = prerequisiteCoverage(entries);
      const unchecked = entries.filter(
        (entry) =>
          entry.kind === ContentKind.Feat &&
          entry.data.prerequisites !== undefined &&
          entry.data.prerequisitePredicate === undefined &&
          !(entry.data.prerequisiteClauses ?? []).some(({ predicate }) => predicate !== undefined),
      );

      // Run `bun tools/content-import/apply-prerequisites.ts` after a change to the matcher or the packs.
      expect(prerequisiteMatches(entries)).toStrictEqual([]);
      // Before E24: 4,205 of 4,717 feats had no predicate, 3,777 not a single clause checked. These stay free text.
      expect(coverage.withoutPredicate.length).toBeLessThanOrEqual(645);
      expect(unchecked.length).toBeLessThanOrEqual(372);
    },
    TIMEOUT,
  );
});
