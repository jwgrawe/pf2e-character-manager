/**
 * E24 through the desktop engine: feats past Player Core whose prerequisite is another feat, a skill rank or a class
 * feature are checked like Player Core's, and a feat whose prerequisites are free text is listed for the player to
 * confirm rather than hidden.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import { newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 180_000;

const engine = new DesktopEngine(catalogFetcher);

async function pick(id: string, key: string, label: string): Promise<void> {
  const option = (await engine.options(id, key)).find((each) => each.label === label);

  if (option === undefined) {
    throw new Error(`${key} does not offer ${label}`);
  }

  await engine.edit(id, { field: 'selectSlot', slot: key, selection: option.value } as never);
}

/** Fills every open slot of `group` up to the character's level, preferring `preferred`'s labels in their order. */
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

/** A level-4 human fighter with Charisma boosted, and the key of its 2nd- and 4th-level fighter feat slots. */
async function fighter(): Promise<{ id: string; second: string; fourth: string }> {
  const id = (await engine.createDraft('Marshal', 'default')).summary.id;
  await pick(id, 'ancestry', 'Human');
  await fill(id, 'heritage');
  await fill(id, 'background');
  await pick(id, 'class', 'Fighter');

  for (const group of ['class', 'background', 'ancestry', 'attributes']) {
    await fill(id, group, ['Charisma', 'Strength', 'Constitution', 'Dexterity']);
  }

  await engine.edit(id, { field: 'level', value: 4 } as never);
  await fill(id, 'attributes', ['Charisma', 'Strength', 'Constitution', 'Dexterity']);
  const slots = (await engine.build(id)).slots.filter((slot) => slot.group === 'feats' && slot.label === 'Fighter feat');
  const keyAt = (level: number): string => slots.find((slot) => slot.level === level)?.key ?? '';

  return { id, second: keyAt(2), fourth: keyAt(4) };
}

beforeAll(async () => {
  await engine.configure({ profiles: [newProfile('default', 'Default', [...DEFAULT_BOOKS])], homebrew: [] });
}, TIMEOUT);

describe('E24: prerequisites past Player Core', () => {
  test(
    'Basic Oracle Spellcasting is checked: not met without Oracle Dedication, offered with it',
    async () => {
      const { id, second, fourth } = await fighter();
      const before = (await engine.options(id, fourth)).find((option) => option.label === 'Basic Oracle Spellcasting');
      expect(before).toMatchObject({ available: false, note: 'Prerequisites not met: Oracle Dedication' });
      expect(before?.unchecked).toBeUndefined();

      await pick(id, second, 'Oracle Dedication');
      const after = (await engine.options(id, fourth)).find((option) => option.label === 'Basic Oracle Spellcasting');
      expect(after).toMatchObject({ available: true });
      expect(after?.note).toBeUndefined();
    },
    TIMEOUT,
  );

  test(
    'a dedication whose prerequisites are free text is listed for the player to confirm, and can be picked',
    async () => {
      const { id, second } = await fighter();
      const marshal = (await engine.options(id, second)).find((option) => option.label === 'Marshal Dedication');
      expect(marshal).toMatchObject({
        available: false,
        unchecked: true,
        note: 'Prerequisites not checked: trained in martial weapons and either Diplomacy or Intimidation. Pick it if you meet them.',
      });

      await engine.edit(id, { field: 'selectSlot', slot: second, selection: marshal?.value } as never);
      const slot = (await engine.build(id)).slots.find((each) => each.key === second);
      expect(slot).toMatchObject({ status: 'filled', selectionName: 'Marshal Dedication' });
    },
    TIMEOUT,
  );

  test(
    'a feat with a checked clause and a free-text one is not met when the checked clause fails, and names it',
    async () => {
      const { id, fourth } = await fighter();
      const resiliency = (await engine.options(id, fourth)).find((option) => option.label === 'Ranger Resiliency');
      expect(resiliency?.available).toBe(false);
      expect(resiliency?.unchecked).toBeUndefined();
      expect(resiliency?.note).toStartWith('Prerequisites not met: Ranger Dedication (unmet)');
    },
    TIMEOUT,
  );
});
