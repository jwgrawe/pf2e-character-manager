import { describe, expect, test } from 'bun:test';

import { ContentKind } from '@pioneer/rules/sdk';
import * as z from 'zod';

import { bareName } from './creature-references';
import { ARBITER } from './testing/arbiter-fixture';
import { coreRulesEntry, coreRulesId, translate } from './testing/import-fixtures';
import { entryOf } from './testing/kind-fixtures';

const CASTING = {
  _id: 'casting',
  name: 'Arcane Innate Spells',
  type: 'spellcastingEntry',
  system: { tradition: { value: 'arcane' }, prepared: { value: 'innate' }, spelldc: { dc: 20, value: 10 } },
};

interface Carrying {
  readonly data: Record<string, unknown> | undefined;
  readonly gaps: ReadonlyArray<{ reason: string; field: string; raw: unknown }>;
}

interface EmbeddedSample {
  readonly name: string;
  readonly source?: string;
  readonly book?: string;
}

interface ItemSpec {
  readonly id: string;
  readonly type: string;
  readonly embedded: EmbeddedSample;
  readonly system: Record<string, unknown>;
}

interface FixtureItem {
  readonly _id: string;
  readonly name: string;
  readonly type: string;
  readonly _stats: { compendiumSource: string } | undefined;
  readonly system: object;
}

function itemOf({ id, type, embedded, system }: ItemSpec): FixtureItem {
  const { name, source, book } = embedded;
  const stats = source === undefined ? undefined : { compendiumSource: source };
  const publication = book === undefined ? undefined : { title: book };

  return { _id: id, name, type, _stats: stats, system: { ...system, publication } };
}

const Cast = z.object({ spell: z.string(), rank: z.number(), constant: z.boolean().optional() });
const Casting = z.object({ spells: z.array(Cast) });
const SpellData = z.object({ spellcasting: z.array(Casting) });

function carrying(spells: ReadonlyArray<EmbeddedSample>, items: ReadonlyArray<EmbeddedSample>): Carrying {
  const placed = spells.map((embedded, index) =>
    itemOf({
      id: `spell${index}`,
      type: 'spell',
      embedded,
      system: { level: { value: 1 }, location: { value: 'casting' } },
    }),
  );

  const carried = items.map((embedded, index) =>
    itemOf({ id: `gear${index}`, type: 'equipment', embedded, system: { quantity: 1 } }),
  );

  const fixture = { ...ARBITER, items: [CASTING, ...placed, ...carried] };

  const spellEntry = coreRulesEntry(ContentKind.Spell, 'dimension-door');
  const itemEntry = coreRulesEntry(ContentKind.Equipment, 'astrolabe');

  const translation = translate([fixture], { known: [spellEntry, itemEntry] });
  const gaps = translation.kindDataGaps.filter(({ field }) => field === 'items' || field === 'spellcasting.spells');

  return {
    data: entryOf(translation, 'arbiter')?.kindData?.data,
    gaps,
  };
}

describe('bareName', () => {
  test.each([
    ['Dimension Door (At Will) (Self Only)', 'Dimension Door'],
    ['Tongues (Constant)', 'Tongues'],
    ['Scroll of Fly (Level 4)', 'Scroll of Fly'],
    ['Corundum (High-Grade) Flail', 'Corundum (High-Grade) Flail'],
    ['Mage Hand', 'Mage Hand'],
  ])('%s is %s', (name, bare) => {
    expect(bareName(name)).toBe(bare);
  });
});

describe('a creature’s spells', () => {
  test('a spell with notes after its name resolves to its entry', () => {
    const { data, gaps } = carrying([{ name: 'Dimension Door (At Will) (Self Only)' }], []);

    expect(gaps).toStrictEqual([]);
    expect(SpellData.parse(data).spellcasting[0]?.spells).toStrictEqual([
      { spell: coreRulesId('spell:dimension-door'), rank: 1 },
    ]);
  });

  test('a spell from a book with no pack names the book', () => {
    const { gaps } = carrying(
      [{ name: 'Mage Hand', source: 'Compendium.pf2e.spells-srd.Item.abc', book: 'Pathfinder Core Rulebook' }],
      [],
    );

    expect(gaps).toMatchObject([
      {
        reason: 'unregistered-book',
        field: 'spellcasting.spells',
        raw: { name: 'Mage Hand', book: 'Pathfinder Core Rulebook' },
      },
    ]);
  });

  test('a spell with no compendium source is the creature’s own', () => {
    const { gaps } = carrying([{ name: 'Establish Ward' }], []);

    expect(gaps).toMatchObject([{ reason: 'custom-item', field: 'spellcasting.spells', raw: 'Establish Ward' }]);
  });
});

describe('a creature’s constant spells', () => {
  test('a note anywhere after the name marks the spell constant, and none does not', () => {
    const { data } = carrying([{ name: 'Dimension Door (Constant) (Self Only)' }, { name: 'Dimension Door' }], []);

    expect(SpellData.parse(data).spellcasting[0]?.spells).toStrictEqual([
      { spell: coreRulesId('spell:dimension-door'), rank: 1, constant: true },
      { spell: coreRulesId('spell:dimension-door'), rank: 1 },
    ]);
  });
});

describe('a creature’s carried items', () => {
  test('a known item links to its entry', () => {
    const { data, gaps } = carrying([], [{ name: 'Astrolabe' }]);

    expect(gaps).toStrictEqual([]);
    expect(data?.['items']).toStrictEqual([{ item: coreRulesId('equipment:astrolabe') }]);
  });

  test('a scroll, wand or etched weapon is built from a base and a spell, so it is reported as generated', () => {
    const { gaps } = carrying(
      [],
      [{ name: 'Scroll of Haste (Rank 3)' }, { name: '+2 Greater Striking Corundum (High-Grade) Flail' }],
    );

    expect(gaps.map(({ reason, raw }) => [reason, raw])).toStrictEqual([
      ['generated-item', 'Scroll of Haste (Rank 3)'],
      ['generated-item', '+2 Greater Striking Corundum (High-Grade) Flail'],
    ]);
  });

  test('an item of a legacy book names it; one the creature made has no source', () => {
    const { gaps } = carrying(
      [],
      [
        { name: 'Formula Book', source: 'Compendium.pf2e.equipment-srd.Item.xyz', book: 'Pathfinder Core Rulebook' },
        { name: 'Beaded Earrings' },
      ],
    );

    expect(gaps.map(({ reason, raw }) => [reason, raw])).toStrictEqual([
      ['unregistered-book', { name: 'Formula Book', book: 'Pathfinder Core Rulebook' }],
      ['custom-item', 'Beaded Earrings'],
    ]);
  });

  test('an item copied from another creature is its own; one with no book names its source', () => {
    const copied = 'Compendium.pf2e.pathfinder-bestiary.Actor.aqW5sp9HPgZgpXxs.Item.XwujWRcPvBs2BAHX';
    const legacy = 'Compendium.pf2e.equipment-srd.Item.LmIpYZ1lS2UDGXvU';

    const { gaps } = carrying(
      [],
      [
        { name: 'Rock', source: copied },
        { name: 'Mortar and Pestle', source: legacy },
        { name: 'Wand of Sending (Rank 5)' },
      ],
    );

    expect(gaps.map(({ reason, raw }) => [reason, raw])).toStrictEqual([
      ['custom-item', 'Rock'],
      ['unregistered-book', { name: 'Mortar and Pestle', book: legacy }],
      ['generated-item', 'Wand of Sending (Rank 5)'],
    ]);
  });
});
