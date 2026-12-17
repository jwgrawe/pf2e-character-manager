/**
 * S4: casting from a staff, through the engine API play mode uses. Player Core (Staves): preparing a staff at daily
 * preparations gives it charges equal to the highest spell rank the character casts (a prepared caster may expend a
 * slot for that many more); a prepared caster casts a staff spell by spending its rank in charges; a spontaneous caster
 * may instead spend 1 charge and one of its own slots of the spell's rank or higher.
 */
import { describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import { newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 180_000;
const engine = new DesktopEngine(catalogFetcher);
await engine.configure({ profiles: [newProfile('default', 'Default', DEFAULT_BOOKS)], defaultProfile: 'default', homebrew: [] });

async function choose(id: string, key: string, label: string): Promise<void> {
  const option = (await engine.options(id, key)).find((each) => each.label === label);

  if (option === undefined || !option.available) {
    throw new Error(`${key} does not offer ${label}`);
  }

  await engine.edit(id, { field: 'selectSlot', slot: key, selection: option.value } as never);
}

/** Fills every open slot of `group` up to the character's level, by the labels preferred, else the first option. */
async function fill(id: string, group: string, preferred: ReadonlyArray<string> = []): Promise<void> {
  const build = await engine.build(id);

  for (const each of build.slots.filter((slot) => slot.group === group && slot.status === 'open' && slot.level <= build.level)) {
    const options = (await engine.options(id, each.key)).filter((option) => option.available);
    const choice = preferred.map((label) => options.find((option) => option.label === label)).find((option) => option !== undefined) ?? options[0];

    if (choice !== undefined) {
      await engine.edit(id, { field: 'selectSlot', slot: each.key, selection: choice.value } as never);
    }
  }
}

/** A level-3 human `className` (rank 2 slots) holding a Staff of Fire. */
async function caster(className: string, picks: ReadonlyArray<string>): Promise<string> {
  const id = (await engine.createDraft(`${className} with a staff`)).summary.id;
  await choose(id, 'ancestry', 'Human');
  await choose(id, 'heritage', 'Versatile Human');
  await choose(id, 'background', 'Scholar');
  await choose(id, 'class', className);
  const attributes = ['Charisma', 'Intelligence', 'Dexterity', 'Constitution', 'Wisdom'];

  for (const group of ['class', 'background', 'attributes', 'class', 'skills', 'feats']) {
    await fill(id, group, [...picks, ...attributes]);
  }

  await engine.edit(id, { field: 'level', value: 3 } as never);

  for (const group of ['class', 'skills', 'feats', 'spells']) {
    await fill(id, group, picks);
  }

  const staff = (await engine.shop(id, 'Staff of Fire', undefined)).items.find((item) => item.name === 'Staff of Fire');
  await engine.edit(id, { field: 'giftItem', item: staff?.id ?? '', quantity: 1 } as never);
  const held = (await engine.sheet(id)).inventory.items.find((item) => item.name === 'Staff of Fire');
  await engine.edit(id, { field: 'carryItem', id: held?.id ?? '', carry: { state: 'held', hands: 1 } } as never);

  return id;
}

async function staffBlock(id: string) {
  return (await engine.sheet(id)).play.casting.find((entry) => entry.source === 'staff');
}

describe('S4: a spontaneous caster casts from a staff with a charge and a slot', () => {
  test(
    'daily preparations prepare the staff; its rank 1 spell can be paid with 1 charge and a rank 1 or 2 sorcerer slot',
    async () => {
      const id = await caster('Sorcerer', ['Bloodline: Elemental', 'Fire']);
      const preparation = await engine.preparation(id);

      // Two charges: the sorcerer's highest rank at 3rd level. A spontaneous caster has no slot to expend for more.
      expect(preparation.staves.map((each) => [each.name, each.charges, each.current])).toEqual([['Staff of Fire', 2, false]]);
      expect(preparation.expendable).toEqual([]);

      await engine.dailyPreparations(id, { staff: String(preparation.staves[0]?.item) });
      const block = await staffBlock(id);
      expect(block?.charges).toEqual({ held: 2, max: 2 });

      const burning = block?.ranks.find((rank) => rank.rank === '1')?.spells.find((spell) => spell.name === 'Breathe Fire');
      expect(burning?.staff?.charges).toBe(1);
      expect(burning?.staff?.slotCasts?.map((slot) => [slot.key, slot.rank, slot.held])).toEqual([
        ['sorcerer:1', 1, 4],
        ['sorcerer:2', 2, 3],
      ]);

      // Cast with 1 charge and a rank 2 slot.
      await engine.playEdit(id, { field: 'castStaff', item: burning?.staff?.item, spell: burning?.id, slot: 'sorcerer:2' } as never);
      let sheet = await engine.sheet(id);
      expect(sheet.play.casting.find((entry) => entry.source === 'staff')?.charges).toEqual({ held: 1, max: 2 });
      expect(sheet.play.casting.find((entry) => entry.entry === 'sorcerer')?.ranks.find((rank) => rank.rank === '2')?.slots?.held).toBe(2);
      expect(sheet.log.entries.at(-1)?.label).toBe(`Cast ${burning?.name ?? ''} from Staff of Fire (1 charge and a rank 2 Sorcerer slot)`);

      // A slot the sorcerer doesn't have (rank 3 at 3rd level) is refused by the engine; so is a cantrip's slot cast.
      await expect(engine.playEdit(id, { field: 'castStaff', item: burning?.staff?.item, spell: burning?.id, slot: 'sorcerer:3' } as never)).rejects.toThrow();
      const cantrip = sheet.play.casting.find((entry) => entry.source === 'staff')?.ranks.find((rank) => rank.rank === 'cantrip')?.spells[0];
      expect(cantrip?.staff?.slotCasts).toBeUndefined();

      // Undo gives the charge and the slot back.
      await engine.undoPlay(id);
      sheet = await engine.sheet(id);
      expect(sheet.play.casting.find((entry) => entry.source === 'staff')?.charges).toEqual({ held: 2, max: 2 });
      expect(sheet.play.casting.find((entry) => entry.entry === 'sorcerer')?.ranks.find((rank) => rank.rank === '2')?.slots?.held).toBe(3);
    },
    TIMEOUT,
  );
});

describe('S4: a prepared caster spends charges only', () => {
  test(
    'a wizard’s staff spells have no slot casts; expending a rank 2 slot at preparations adds 2 charges',
    async () => {
      const id = await caster('Wizard', ['School of Battle Magic', 'Staff Nexus']);
      const preparation = await engine.preparation(id);
      const rank2 = preparation.expendable.find((slot) => slot.entry === 'wizard' && slot.rank === 2);
      expect(rank2?.label).toBe('Rank 2 Wizard slot (+2 charges)');

      await engine.dailyPreparations(id, { staff: String(preparation.staves[0]?.item), staffSlot: { entry: 'wizard', rank: 2 } });
      const sheet = await engine.sheet(id);
      expect(sheet.play.casting.find((entry) => entry.source === 'staff')?.charges).toEqual({ held: 4, max: 4 });
      const wizard2 = sheet.play.casting.find((entry) => entry.entry === 'wizard')?.ranks.find((rank) => rank.rank === '2')?.slots;
      expect(wizard2?.held).toBe((wizard2?.max ?? 0) - 1);
      const spells = sheet.play.casting.find((entry) => entry.source === 'staff')?.ranks.flatMap((rank) => rank.spells) ?? [];
      expect(spells.length).toBeGreaterThan(0);
      expect(spells.every((spell) => spell.staff?.slotCasts === undefined)).toBe(true);
    },
    TIMEOUT,
  );
});
