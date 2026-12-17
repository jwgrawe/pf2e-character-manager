/**
 * Alternate ancestry boosts through the engine, as the creation wizard's checkbox sets them: two free ancestry boosts
 * and no flaw in place of the ancestry's own, and back.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import type { SheetResult } from './desktop-engine';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 120_000;
const ALTERNATE = 'alternate-boosts:1:ancestry';
const engine = new DesktopEngine(catalogFetcher);
let id = '';

function modifier(sheet: SheetResult, key: string): number | undefined {
  return sheet.view.attributes.find((attribute) => attribute.key === `attribute:${key}`)?.total;
}

async function ancestrySlots(): Promise<Array<string>> {
  return (await engine.build(id)).slots.filter((slot) => slot.key.startsWith('boost:1:ancestry:')).map((slot) => slot.key);
}

beforeAll(async () => {
  await engine.configure({ books: [...DEFAULT_BOOKS], homebrew: [] });
  id = (await engine.createDraft('Brokk')).summary.id;
  const dwarf = (await engine.options(id, 'ancestry')).find((option) => option.label === 'Dwarf');
  await engine.edit(id, { field: 'selectSlot', slot: 'ancestry', selection: dwarf?.value ?? '' } as never);
}, TIMEOUT);

describe('alternate ancestry boosts', () => {
  test(
    'replace a dwarf’s Constitution and Wisdom boosts and Charisma flaw with two free boosts, and switch back',
    async () => {
      let sheet = await engine.sheet(id);
      expect([modifier(sheet, 'con'), modifier(sheet, 'wis'), modifier(sheet, 'cha')]).toEqual([1, 1, -1]);
      const own = await ancestrySlots();

      await engine.edit(id, { field: 'selectSlot', slot: ALTERNATE, selection: 'alternate' } as never);
      expect(await ancestrySlots()).toEqual(['boost:1:ancestry:0', 'boost:1:ancestry:1']);
      sheet = await engine.sheet(id);
      expect([modifier(sheet, 'con'), modifier(sheet, 'wis'), modifier(sheet, 'cha')]).toEqual([0, 0, 0]);

      const strength = (await engine.options(id, 'boost:1:ancestry:0')).find((option) => option.label === 'Strength');
      await engine.edit(id, { field: 'selectSlot', slot: 'boost:1:ancestry:0', selection: strength?.value ?? '' } as never);
      const second = await engine.options(id, 'boost:1:ancestry:1');
      // One set never boosts the same attribute twice.
      expect(second.find((option) => option.label === 'Strength')?.available).toBe(false);
      expect(modifier(await engine.sheet(id), 'str')).toBe(1);

      await engine.edit(id, { field: 'clearSlot', slot: 'boost:1:ancestry:0' } as never);
      await engine.edit(id, { field: 'clearSlot', slot: ALTERNATE } as never);
      expect(await ancestrySlots()).toEqual(own);
      sheet = await engine.sheet(id);
      expect([modifier(sheet, 'con'), modifier(sheet, 'wis'), modifier(sheet, 'cha')]).toEqual([1, 1, -1]);
    },
    TIMEOUT,
  );
});
