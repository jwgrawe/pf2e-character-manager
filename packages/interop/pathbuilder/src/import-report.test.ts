import { describe, expect, test } from 'bun:test';

import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import { ContentText, ExternalId } from '@pioneer/rules/sdk';
import { Uuid } from '@pioneer/shared/kernel';

import { entryLookup, registryLookup } from './content-lookup';
import briarRose from './fixtures/briar-rose.json';
import mordred from './fixtures/mordred.json';
import { ImportKind, PathbuilderName } from './import-kind';
import type { ImportedName } from './import-kind';
import { buildImportReport, MatchStatus, unmatchedRows } from './import-report';
import { readPathbuilderExport } from './read-pathbuilder-export';

const dwarfId = Uuid.parse('6f1f7a52-6a43-4d1e-8f6e-6d1cbb1e7a01');
const potionId = Uuid.parse('6f1f7a52-6a43-4d1e-8f6e-6d1cbb1e7a02');

function imported(kind: ImportKind, name: string): ImportedName {
  return { kind, name: PathbuilderName.parse(name) };
}

describe('buildImportReport', () => {
  const lookup = entryLookup({
    [ImportKind.Ancestry]: [{ id: dwarfId, name: ContentText.parse('Dwarf') }],
    [ImportKind.Item]: [
      {
        id: potionId,
        name: ContentText.parse('Healing Potion, Moderate'),
        externalIds: { pathbuilder: ExternalId.parse('Moderate Healing Potion') },
      },
    ],
  });

  test('marks matched, unmatched and not-loaded names', () => {
    const report = buildImportReport(
      [
        imported(ImportKind.Ancestry, 'dwarf'),
        imported(ImportKind.Ancestry, 'Goloma'),
        imported(ImportKind.Feat, 'Shield Block'),
      ],
      lookup,
    );

    const rows = report.groups.flatMap((group) => group.rows);
    expect<Array<Array<string>>>(rows.map((row) => [row.name, row.status])).toEqual([
      ['dwarf', MatchStatus.Matched],
      ['Goloma', MatchStatus.Unmatched],
      ['Shield Block', MatchStatus.KindNotLoaded],
    ]);
    expect<object | undefined>(rows[0]?.match).toEqual({ id: dwarfId, name: 'Dwarf' });
  });

  test("matches Pathbuilder's name through externalIds.pathbuilder", () => {
    const report = buildImportReport([imported(ImportKind.Item, 'Moderate Healing Potion')], lookup);
    expect(report.groups[0]?.rows[0]?.match?.id).toBe(potionId);
  });

  test('counts repeats once per kind and name, in kind order', () => {
    const report = buildImportReport(
      [
        imported(ImportKind.Language, 'Common'),
        imported(ImportKind.ClassFeature, 'Nature'),
        imported(ImportKind.ClassFeature, 'Nature'),
        imported(ImportKind.Spell, 'Nature'),
      ],
      lookup,
    );

    expect(report.groups.map((group) => group.kind)).toEqual([
      ImportKind.ClassFeature,
      ImportKind.Spell,
      ImportKind.Language,
    ]);
    expect(report.groups[0]?.rows).toEqual([
      expect.objectContaining({ name: 'Nature', occurrences: 2, status: MatchStatus.KindNotLoaded }),
    ]);
  });
});

describe('buildImportReport: golden fixture against loaded packs', () => {
  const registry = new ContentRegistry();
  registry.register(new ContentPackBuilder().withAncestry('human').withAncestry('dwarf').build());
  const read = readPathbuilderExport(briarRose);

  if (!read.ok) {
    throw new Error('fixture must read');
  }

  const report = buildImportReport(read.value.names, registryLookup(registry));

  test('Goloma is not in the loaded packs, so the ancestry is unmatched', () => {
    expect(report.groups[0]).toEqual({
      kind: ImportKind.Ancestry,
      rows: [expect.objectContaining({ name: 'Goloma', status: MatchStatus.Unmatched })],
    });
  });

  test('heritages, backgrounds, classes, items, feats, class features, languages, spells and rituals are looked up; every other kind is not loaded yet', () => {
    const indexed = new Set<ImportKind>([
      ImportKind.Ancestry,
      ImportKind.Heritage,
      ImportKind.Background,
      ImportKind.Class,
      ImportKind.Feat,
      ImportKind.ClassFeature,
      ImportKind.Item,
      ImportKind.Language,
      ImportKind.Spell,
      ImportKind.Ritual,
    ]);

    const others = report.groups.filter((group) => !indexed.has(group.kind));
    expect(others.flatMap((group) => group.rows).every((row) => row.status === MatchStatus.KindNotLoaded)).toBe(true);
  });

  test('nothing matches, so every distinct name is in the unmatched list', () => {
    const distinct = new Set(read.value.names.map((entry) => `${entry.kind}:${entry.name}`));
    expect(unmatchedRows(report)).toHaveLength(distinct.size);
  });

  test('a loaded ancestry matches', () => {
    const human = buildImportReport([imported(ImportKind.Ancestry, 'Human')], registryLookup(registry));
    expect(human.groups[0]?.rows[0]?.status).toBe(MatchStatus.Matched);
  });

  test('a heritage, background, class, feat or class feature the packs hold as an entry matches', () => {
    const packs = new ContentRegistry();
    packs.register(
      new ContentPackBuilder()
        .withId('howl-of-the-wild')
        .withAncestry('goloma')
        .withHeritage('vigilant-goloma', 'goloma')
        .withBackground('dendrologist', [])
        .withClass('animist', ['wis'])
        .withFeat('fey-influence')
        .withClassFeature('spirit-medium')
        .build(),
    );

    const names = [
      imported(ImportKind.Heritage, 'Vigilant Goloma'),
      imported(ImportKind.Background, 'Dendrologist'),
      imported(ImportKind.Class, 'Animist'),
      imported(ImportKind.Feat, 'Fey Influence'),
      imported(ImportKind.ClassFeature, 'Spirit Medium'),
    ];

    const matched = buildImportReport(names, registryLookup(packs));
    expect(matched.groups.flatMap((group) => group.rows.map((row) => row.status))).toStrictEqual([
      MatchStatus.Matched,
      MatchStatus.Matched,
      MatchStatus.Matched,
      MatchStatus.Matched,
      MatchStatus.Matched,
    ]);
  });
});

describe('buildImportReport: kinds Pathbuilder files under feats and class features', () => {
  const packs = new ContentRegistry();
  packs.register(
    new ContentPackBuilder()
      .withId('howl-of-the-wild')
      .withAncestry('goloma')
      .withHeritage('vigilant-goloma', 'goloma')
      .build(),
  );
  const lookup = registryLookup(packs);

  test('a heritage matches as a feat and as a class feature', () => {
    const report = buildImportReport(
      [imported(ImportKind.Feat, 'Vigilant Goloma'), imported(ImportKind.ClassFeature, 'Vigilant Goloma')],
      lookup,
    );

    expect(report.groups.flatMap((group) => group.rows.map((row) => row.status))).toStrictEqual([
      MatchStatus.Matched,
      MatchStatus.Matched,
    ]);
  });
});

describe('buildImportReport: Mordred against loaded packs', () => {
  const registry = new ContentRegistry();
  registry.register(new ContentPackBuilder().withAncestry('human').build());
  const read = readPathbuilderExport(mordred);

  if (!read.ok) {
    throw new Error('fixture must read');
  }

  const report = buildImportReport(read.value.names, registryLookup(registry));

  test('Human matches a loaded ancestry', () => {
    expect(report.groups[0]?.rows).toEqual([expect.objectContaining({ name: 'Human', status: MatchStatus.Matched })]);
  });

  const items = report.groups.find((group) => group.kind === ImportKind.Item)?.rows ?? [];

  test('repeated names are counted, not listed twice', () => {
    expect<number | undefined>(items.find((row) => row.name === 'Bastard Sword')?.occurrences).toBe(2);
  });
});
