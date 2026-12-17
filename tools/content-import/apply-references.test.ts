import { describe, expect, test } from 'bun:test';

import { BacklogGapType, BacklogItem, BacklogItemType, KindDataGapReason } from '@pioneer/interop/foundry';

import {
  dedicationArchetypes,
  newArchetypes,
  wantedReferences,
  withDedicationArchetypes,
  withFilledReferences,
  withoutFilledGaps,
} from './apply-references.ts';

const PACK = 'battlecry';
const FIELDS: ReadonlySet<string> = new Set(['archetype']);

function gapped(slug: string, field: string, leftOut: boolean): BacklogItem {
  const item = {
    type: BacklogItemType.Entry,
    pack: PACK,
    slug,
    gaps: [
      { type: BacklogGapType.Field, reason: KindDataGapReason.UnresolvedReference, field, raw: [] },
      { type: BacklogGapType.Rule, key: 'Strike', raw: {} },
    ],
  };

  return BacklogItem.parse(leftOut ? { ...item, leftOut: { reason: 'no-kind-data', detail: 'x' } } : item);
}

const BACKLOG = [gapped('feat:arcana-of-iron', 'archetype', false), gapped('feat:left-out', 'archetype', true)];

describe('wantedReferences', () => {
  test('names the fields an entry of the pack has an unresolved reference gap on, but not a left-out entry', () => {
    expect([...wantedReferences(BACKLOG, PACK, FIELDS)]).toStrictEqual([
      ['feat:arcana-of-iron', new Set(['archetype'])],
    ]);
    expect([...wantedReferences(BACKLOG, 'other', FIELDS)]).toStrictEqual([]);
    expect([...wantedReferences(BACKLOG, PACK, new Set(['ancestry']))]).toStrictEqual([]);
  });
});

describe('withFilledReferences', () => {
  const wanted = wantedReferences(BACKLOG, PACK, FIELDS);

  test("sets a wanted field the entry lacks, to the import's, and reports the gap it answers", () => {
    const entries = [
      { slug: 'feat:arcana-of-iron', data: { level: 1 } },
      { slug: 'feat:other', data: {} },
    ];

    const fresh = new Map<string, unknown>([['feat:arcana-of-iron', { level: 9, archetype: 'war-mage' }]]);
    const merge = withFilledReferences(entries, fresh, wanted);

    expect(merge.entries).toStrictEqual([
      { slug: 'feat:arcana-of-iron', data: { level: 1, archetype: 'war-mage' } },
      entries[1],
    ]);
    expect([...merge.filled]).toStrictEqual(['feat:arcana-of-iron|archetype']);
  });

  test('keeps a field the entry holds, and an entry the import still cannot resolve', () => {
    const held = [{ slug: 'feat:arcana-of-iron', data: { archetype: 'mine' } }];
    const fresh = new Map<string, unknown>([['feat:arcana-of-iron', { archetype: 'war-mage' }]]);

    expect(withFilledReferences(held, fresh, wanted).entries).toStrictEqual(held);
    expect(withFilledReferences([{ slug: 'feat:arcana-of-iron', data: {} }], new Map(), wanted).filled).toStrictEqual(
      [],
    );
  });
});

describe('a deity spell list', () => {
  const deity = BacklogItem.parse({
    type: BacklogItemType.Entry,
    pack: PACK,
    slug: 'deity:ah-pook',
    gaps: [
      { type: BacklogGapType.Field, reason: KindDataGapReason.UnresolvedReference, field: 'spells.3', raw: 'x' },
      { type: BacklogGapType.Field, reason: KindDataGapReason.UnresolvedReference, field: 'spells.9', raw: 'y' },
    ],
  });

  const wanted = wantedReferences([deity], PACK, new Set(['spells']));

  test('wants each ranked gap under the spells field, and none when spells is not asked for', () => {
    expect([...wanted]).toStrictEqual([['deity:ah-pook', new Set(['spells.3', 'spells.9'])]]);
    expect([...wantedReferences([deity], PACK, FIELDS)]).toStrictEqual([]);
  });

  test("takes the import's spell of a missing rank in rank order, keeps held ranks, and leaves a rank the import lacks", () => {
    const entries = [
      {
        slug: 'deity:ah-pook',
        data: {
          spells: [
            { rank: 1, spell: 'a' },
            { rank: 5, spell: 'e' },
          ],
        },
      },
    ];

    const fresh = new Map<string, unknown>([
      [
        'deity:ah-pook',
        {
          spells: [
            { rank: 1, spell: 'other' },
            { rank: 3, spell: 'c' },
            { rank: 5, spell: 'e' },
          ],
        },
      ],
    ]);

    const merge = withFilledReferences(entries, fresh, wanted);

    expect(merge.entries).toStrictEqual([
      {
        slug: 'deity:ah-pook',
        data: {
          spells: [
            { rank: 1, spell: 'a' },
            { rank: 3, spell: 'c' },
            { rank: 5, spell: 'e' },
          ],
        },
      },
    ]);
    expect([...merge.filled]).toStrictEqual(['deity:ah-pook|spells.3']);
  });

  test('answers a gap for a rank the entry already holds without changing its spell', () => {
    const entries = [{ slug: 'deity:ah-pook', data: { spells: [{ rank: 3, spell: 'mine' }] } }];
    const fresh = new Map<string, unknown>([['deity:ah-pook', { spells: [{ rank: 3, spell: 'other' }] }]]);
    const merge = withFilledReferences(entries, fresh, wanted);

    expect(merge.entries).toStrictEqual(entries);
    expect([...merge.filled]).toStrictEqual(['deity:ah-pook|spells.3']);
  });
});

describe('withoutFilledGaps', () => {
  test('drops the answered gap and keeps the entry for its other gaps; a left-out entry stays', () => {
    const [answered, leftOut] = withoutFilledGaps(BACKLOG, PACK, new Set(['feat:arcana-of-iron|archetype']));

    expect(answered).toMatchObject({ slug: 'feat:arcana-of-iron', gaps: [{ type: BacklogGapType.Rule }] });
    expect(leftOut).toBe(BACKLOG[1]);
  });

  test('drops an entry left with no gap', () => {
    const only = BacklogItem.parse({
      type: BacklogItemType.Entry,
      pack: PACK,
      slug: 'feat:only',
      gaps: [
        { type: BacklogGapType.Field, reason: KindDataGapReason.UnresolvedReference, field: 'archetype', raw: [] },
      ],
    });

    expect(withoutFilledGaps([only], PACK, new Set(['feat:only|archetype']))).toStrictEqual([]);
  });
});

describe('newArchetypes', () => {
  test("the pack's archetypes the pack lacks by slug", () => {
    const fresh = [
      { pack: PACK, kind: 'archetype', slug: 'archetype:war-mage' },
      { pack: PACK, kind: 'archetype', slug: 'archetype:guardian' },
      { pack: PACK, kind: 'feat', slug: 'feat:x' },
      { pack: 'other', kind: 'archetype', slug: 'archetype:y' },
    ];

    expect(newArchetypes(fresh, PACK, [{ slug: 'archetype:guardian' }]).map(({ slug }) => slug)).toStrictEqual([
      'archetype:war-mage',
    ]);
  });
});

interface FeatEntry {
  readonly slug: string;
  readonly data: { readonly prerequisites: ReadonlyArray<object> };
}

/** A feat whose prerequisites read `prerequisites`. */
function feat(prerequisites: string): FeatEntry {
  const content = [{ type: 'text', text: prerequisites }];

  return { slug: 'feat:arcana-of-iron', data: { prerequisites: [{ type: 'paragraph', content }] } };
}

describe('withDedicationArchetypes', () => {
  const wanted = wantedReferences(BACKLOG, PACK, FIELDS);

  const feats = [
    { id: 'f1', name: 'Cavalier Dedication' },
    { id: 'f2', name: 'Eldritch Cavalier Dedication' },
    { id: 'f3', name: 'Fighter Dedication' },
    { id: 'f4', name: 'Twin Dedication' },
  ];

  const archetypes = [
    { id: 'a1', pack: 'legacy', data: { dedication: 'f1' } },
    { id: 'a1b', pack: 'remaster', data: { dedication: 'f1' } },
    { id: 'a2', pack: 'remaster', data: { dedication: 'f2' } },
    { id: 'a3', pack: 'remaster', data: { dedication: 'f3' } },
    { id: 'a4', pack: 'remaster', data: { dedication: 'f4' } },
    { id: 'a5', pack: 'remaster', data: { dedication: 'f4' } },
  ];

  const dedications = dedicationArchetypes(feats, archetypes, new Set(['remaster']));

  test("takes the archetype of the dedication the feat's prerequisites name, the longer name first, a remastered reprint over a legacy one", () => {
    const merge = withDedicationArchetypes([feat('Cavalier Dedication; trained in Nature')], wanted, dedications);

    expect(merge.entries).toMatchObject([{ data: { archetype: 'a1b' } }]);
    expect([...merge.filled]).toStrictEqual(['feat:arcana-of-iron|archetype']);
    expect(withDedicationArchetypes([feat('Eldritch Cavalier Dedication')], wanted, dedications).entries).toMatchObject(
      [{ data: { archetype: 'a2' } }],
    );
  });

  test.each([
    ['names no dedication', 'trained in Nature'],
    ['names two archetypes', 'Cavalier Dedication or Fighter Dedication'],
    ['names a dedication two archetypes claim', 'Twin Dedication'],
    ['names a dedication no pack holds beside one it does', 'Cavalier Dedication or Rogue Dedication'],
    ['names a dedication only inside a longer word', 'Supercavalier Dedication'],
  ])('reports a feat that %s', (_name, text) => {
    const merge = withDedicationArchetypes([feat(text)], wanted, dedications);

    expect(merge.filled).toStrictEqual([]);
    expect(merge.unresolved).toStrictEqual(['feat:arcana-of-iron']);
  });

  test('takes a legacy archetype when no remastered one claims the dedication', () => {
    const only = dedicationArchetypes(feats, archetypes, new Set());

    expect(withDedicationArchetypes([feat('Fighter Dedication')], wanted, only).entries).toMatchObject([
      { data: { archetype: 'a3' } },
    ]);
  });

  test('keeps an archetype the feat holds, and a feat whose gap is not wanted', () => {
    const held = { slug: 'feat:arcana-of-iron', data: { archetype: 'mine' } };
    const other = { slug: 'feat:other', data: {} };

    const merge = withDedicationArchetypes([held, other], wanted, dedications);

    expect(merge.entries).toStrictEqual([held, other]);
    expect(merge.unresolved).toStrictEqual([]);
  });
});
