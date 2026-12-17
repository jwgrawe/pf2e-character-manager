import { describe, expect, test } from 'bun:test';

import { BacklogGapType, BacklogItem, BacklogItemType } from '@pioneer/interop/foundry';

import { withoutAnsweredGaps } from './apply-gaps.ts';

const PACK = 'player-core';
const MARKUP = new Set(['markup']);
const BOTH = new Set(['markup', 'text']);
const imported = (...slugs: ReadonlyArray<string>): ReadonlySet<string> => new Set(slugs);

interface MarkupGap {
  readonly type: string;
  readonly markup: string;
}

interface TextGap {
  readonly type: string;
  readonly reason: string;
  readonly key: string;
}

function markup(name: string): MarkupGap {
  return { type: BacklogGapType.Markup, markup: name };
}

function text(key: string, reason = 'runtime-key'): TextGap {
  return { type: BacklogGapType.Text, reason, key };
}

const rule = { type: BacklogGapType.Rule, key: 'Strike', raw: {} };

interface LeftOut {
  readonly leftOut: { readonly reason: string; readonly detail: string };
}

function entry(slug: string, gaps: ReadonlyArray<unknown>, extra?: LeftOut): BacklogItem {
  return BacklogItem.parse({ type: BacklogItemType.Entry, pack: PACK, slug, gaps, ...extra });
}

describe('withoutAnsweredGaps', () => {
  const cases = [
    {
      name: 'a markup gap the import drops',
      committed: [markup('table[class]'), rule],
      reported: [rule],
      expected: [rule],
      cleared: 1,
    },
    {
      name: 'a markup gap the import still reports',
      committed: [markup('td[rowspan]'), rule],
      reported: [markup('td[rowspan]')],
      expected: [markup('td[rowspan]'), rule],
      cleared: 0,
    },
    { name: 'a gap of another type', committed: [rule], reported: [], expected: [rule], cleared: 0 },
  ];

  test.each(cases)('$name', ({ committed, reported, expected, cleared }) => {
    const result = withoutAnsweredGaps([entry('feat:a', committed)], [entry('feat:a', reported)], {
      pack: PACK,
      types: MARKUP,
      imported: imported('feat:a'),
    });

    expect(result.backlog).toEqual([entry('feat:a', expected)]);
    expect(result.cleared).toBe(cleared);
  });

  test('a text gap is the same by reason and key; only the asked types clear', () => {
    const committed = [text('PF2E.A.{actor|x}'), text('PF2E.B', 'missing-key'), markup('span')];
    const reported = [text('PF2E.B', 'missing-key')];

    const result = withoutAnsweredGaps([entry('feat:a', committed)], [entry('feat:a', reported)], {
      pack: PACK,
      types: BOTH,
      imported: imported('feat:a'),
    });

    expect(result.backlog).toEqual([entry('feat:a', [text('PF2E.B', 'missing-key')])]);
    expect(result.cleared).toBe(2);
  });

  test('a text gap stays when only markup is asked for', () => {
    const committed = [text('PF2E.A.{actor|x}'), markup('span')];

    const result = withoutAnsweredGaps([entry('feat:a', committed)], [entry('feat:a', [])], {
      pack: PACK,
      types: MARKUP,
      imported: imported('feat:a'),
    });

    expect(result.backlog).toEqual([entry('feat:a', [text('PF2E.A.{actor|x}')])]);
    expect(result.cleared).toBe(1);
  });

  test('an entry left with no gap leaves the backlog, unless it is left out of the pack', () => {
    const leftOut = { leftOut: { reason: 'no-kind-data', detail: 'x' } };
    const backlog = [entry('feat:a', [markup('h2[class]')]), entry('feat:b', [markup('h2[class]')], leftOut)];

    const result = withoutAnsweredGaps(backlog, [], {
      pack: PACK,
      types: MARKUP,
      imported: imported('feat:a', 'feat:b'),
    });

    expect(result.backlog).toEqual([entry('feat:b', [], leftOut)]);
    expect(result.cleared).toBe(2);
  });

  test('keeps the gaps of an entry the import does not cover, and of other packs', () => {
    const other = BacklogItem.parse({
      type: BacklogItemType.Entry,
      pack: 'gm-core',
      slug: 'feat:a',
      gaps: [markup('span')],
    });

    const backlog = [entry('feat:a', [markup('span')]), other];

    const result = withoutAnsweredGaps(backlog, [], { pack: PACK, types: MARKUP, imported: imported() });

    expect(result.backlog).toEqual(backlog);
    expect(result.cleared).toBe(0);
  });
});
