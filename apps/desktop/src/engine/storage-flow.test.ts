/**
 * Where items are kept, through the engine API the inventory card uses (ADR 0013): a storage location with items and
 * coins moved there (part of a stack, whole lines, coins), Bulk counted only for what is carried, per-place worth, a
 * worn backpack's Bulk rules for what it holds, and the file round trip.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import type { SheetResult } from './desktop-engine';
import { newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 180_000;
const HOUSE = '6f1d1f8e-3a52-4c1b-9d3c-1d2e3f4a5b6c';
const SPLIT = '7a2b3c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d';

const engine = new DesktopEngine(catalogFetcher);
let id = '';

async function gift(name: string, quantity = 1): Promise<void> {
  const { items } = await engine.shop(id, name, undefined);
  const item = items.find((each) => each.name === name);

  if (item === undefined) {
    throw new Error(`No ${name} in the content`);
  }

  await engine.edit(id, { field: 'giftItem', item: item.id, quantity } as never);
}

function line(sheet: SheetResult, name: string) {
  return sheet.inventory.items.find((item) => item.name === name);
}

beforeAll(async () => {
  await engine.configure({ profiles: [newProfile('default', 'Default', DEFAULT_BOOKS)], homebrew: [] });
  id = (await engine.createDraft('Pell')).summary.id;
  await gift('Torch', 10);
  await gift('Longsword');
  await gift('Backpack');
  await engine.edit(id, { field: 'setCoins', coins: { pp: 0, gp: 20, sp: 5, cp: 0 } } as never);
}, TIMEOUT);

describe('storage locations', () => {
  test(
    'part of a stack and a whole line move to a named location; Bulk counts only what is carried',
    async () => {
      await engine.edit(id, { field: 'addStorageLocation', id: HOUSE, name: 'House in Absalom' } as never);
      let sheet = await engine.sheet(id);
      const carriedBefore = sheet.inventory.bulk.carried;
      expect(sheet.inventory.locations).toEqual([expect.objectContaining({ id: HOUSE, name: 'House in Absalom', items: [], bulk: '—' })]);

      const torches = line(sheet, 'Torch');
      const started = performance.now();
      await engine.edit(id, { field: 'relocateItem', id: torches?.id, to: HOUSE, quantity: 4, splitId: SPLIT } as never);
      sheet = await engine.sheet(id);
      const moveMs = performance.now() - started;

      expect(line(sheet, 'Torch')?.quantity).toBe(6);
      expect(sheet.inventory.locations[0]?.items.map((item) => [item.name, item.quantity])).toEqual([['Torch', 4]]);
      expect(moveMs).toBeLessThan(1500);

      const sword = line(sheet, 'Longsword');
      await engine.edit(id, { field: 'relocateItem', id: sword?.id, to: HOUSE } as never);
      sheet = await engine.sheet(id);
      expect(line(sheet, 'Longsword')).toBeUndefined();
      expect(sheet.inventory.locations[0]?.items.map((item) => item.name)).toEqual(['Torch', 'Longsword']);
      expect(sheet.inventory.bulk.carried).not.toBe(carriedBefore);
      expect(sheet.inventory.locations[0]?.bulk).not.toBe('—');
      // A longsword is 1 gp; four torches 4 cp.
      expect(sheet.inventory.locations[0]?.value).toBe(104);
    },
    TIMEOUT,
  );

  test(
    'coins move between places; a place can’t give more than it has; a location with things in it can’t be removed',
    async () => {
      await engine.edit(id, { field: 'relocateCoins', to: HOUSE, coins: { pp: 0, gp: 15, sp: 0, cp: 0 } } as never);
      let sheet = await engine.sheet(id);
      expect(sheet.inventory.coins).toMatchObject({ gp: 5, sp: 5 });
      expect(sheet.inventory.locations[0]?.coins).toMatchObject({ gp: 15 });

      await expect(engine.edit(id, { field: 'relocateCoins', from: HOUSE, coins: { pp: 0, gp: 16, sp: 0, cp: 0 } } as never)).rejects.toThrow('not that many coins');
      await expect(engine.edit(id, { field: 'removeStorageLocation', id: HOUSE } as never)).rejects.toThrow('Move or remove what is stored there first');

      await engine.edit(id, { field: 'relocateCoins', from: HOUSE, coins: { pp: 0, gp: 15, sp: 0, cp: 0 } } as never);
      sheet = await engine.sheet(id);
      expect(sheet.inventory.coins).toMatchObject({ gp: 20, sp: 5 });
    },
    TIMEOUT,
  );

  test(
    'a worn backpack holds what is put in it, and the first 2 Bulk it holds is not counted',
    async () => {
      let sheet = await engine.sheet(id);
      const sword = sheet.inventory.locations[0]?.items.find((item) => item.name === 'Longsword');
      await engine.edit(id, { field: 'relocateItem', id: sword?.id, from: HOUSE } as never);
      sheet = await engine.sheet(id);
      const bag = line(sheet, 'Backpack');
      expect(bag?.isContainer).toBe(true);
      await engine.edit(id, { field: 'carryItem', id: bag?.id, carry: { state: 'worn' } } as never);
      await engine.edit(id, { field: 'carryItem', id: line(sheet, 'Longsword')?.id, carry: { state: 'stowed' } } as never);
      sheet = await engine.sheet(id);
      const loose = sheet.inventory.bulk.carried;

      await engine.edit(id, { field: 'moveItem', id: line(sheet, 'Longsword')?.id, container: bag?.id } as never);
      sheet = await engine.sheet(id);
      expect(line(sheet, 'Longsword')?.container).toBe('Backpack');
      expect(line(sheet, 'Longsword')?.containerId).toBe(bag?.id);
      // The sword's 1 Bulk is within the 2 a worn backpack doesn't count.
      expect(sheet.inventory.bulk.carried).not.toBe(loose);
    },
    TIMEOUT,
  );

  test(
    'storage is saved in the file and read back',
    async () => {
      const text = await engine.fileText(id);
      const file = JSON.parse(text) as { character: { storage: Array<{ name: string; inventory: { items: Array<unknown> } }> } };
      expect(file.character.storage.map((location) => [location.name, location.inventory.items.length])).toEqual([['House in Absalom', 1]]);

      const copy = await engine.importFile(text);
      const sheet = await engine.sheet(copy.summary.id);
      expect(sheet.inventory.locations.map((location) => location.items.map((item) => [item.name, item.quantity]))).toEqual([[['Torch', 4]]]);
    },
    TIMEOUT,
  );
});
