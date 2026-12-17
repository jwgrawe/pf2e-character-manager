import { describe, expect, test } from 'bun:test';

import { BacklogGapType, BacklogItemType, LeftOutReason } from '@pioneer/interop/foundry';
import type { BacklogItem } from '@pioneer/interop/foundry';
import { ContentId, EntrySlug, PackId } from '@pioneer/rules/sdk';

import { importableEntries, leftOutSlugs, withAddedBacklog } from './append-entries.ts';

const pack = PackId.parse('dark-archive-remastered');
const otherPack = PackId.parse('player-core');
const FIRST = ContentId.parse('00000000-0000-5000-8000-000000000001');
const SECOND = ContentId.parse('00000000-0000-5000-8000-000000000002');
const THIRD = ContentId.parse('00000000-0000-5000-8000-000000000003');

interface FreshEntry {
  readonly id: ContentId;
  readonly pack: PackId;
  readonly slug: string;
}

function entry(id: ContentId, slug: string, from = pack): FreshEntry {
  return { id, pack: from, slug };
}

const gap = { type: BacklogGapType.Enricher, enricher: '@UUID[journals]' } as const;

function item(slug: string, { leftOut = false, from = pack } = {}): BacklogItem {
  const base = { type: BacklogItemType.Entry, pack: from, slug: EntrySlug.parse(slug), gaps: [gap] };

  return leftOut ? { ...base, leftOut: { reason: LeftOutReason.NoKindData, detail: '' } } : base;
}

describe('leftOutSlugs', () => {
  test('names the entries of the pack the backlog leaves out, not those it only has gaps for', () => {
    const backlog = [
      item('class:psychic', { leftOut: true }),
      item('class:fighter'),
      item('class:cleric', { leftOut: true, from: otherPack }),
    ];

    expect([...leftOutSlugs(backlog, pack)]).toEqual(['class:psychic']);
  });
});

describe('importableEntries', () => {
  const backlog = [item('class:psychic', { leftOut: true }), item('class:fighter', { leftOut: true })];

  test('keeps fresh entries that were left out and are not committed', () => {
    const fresh = [entry(FIRST, 'class:psychic'), entry(SECOND, 'class:wizard')];

    expect(importableEntries(fresh, { pack, committed: [], backlog }).map(({ id }) => id)).toEqual([FIRST]);
  });

  test('leaves a committed entry as it is, and another pack’s entry out', () => {
    const fresh = [entry(FIRST, 'class:psychic'), entry(THIRD, 'class:fighter', otherPack)];

    expect(importableEntries(fresh, { pack, committed: [{ slug: 'class:psychic' }], backlog })).toEqual([]);
  });
});

describe('withAddedBacklog', () => {
  test('swaps the added entries’ items for the import’s and keeps the rest', () => {
    const committed = [item('class:psychic', { leftOut: true }), item('class:fighter')];
    const fresh = [item('class:psychic'), item('class:fighter'), item('class:wizard')];

    const merged = withAddedBacklog(committed, fresh, { pack, added: new Set(['class:psychic']) });

    expect(merged).toEqual([item('class:fighter'), item('class:psychic')]);
  });

  test('leaves another pack’s item with an added slug as it is', () => {
    const committed = [item('class:psychic', { leftOut: true }), item('class:psychic', { from: otherPack })];
    const fresh = [item('class:psychic'), item('class:psychic', { from: otherPack, leftOut: true })];

    const merged = withAddedBacklog(committed, fresh, { pack, added: new Set(['class:psychic']) });

    expect(merged).toEqual([item('class:psychic', { from: otherPack }), item('class:psychic')]);
  });
});
