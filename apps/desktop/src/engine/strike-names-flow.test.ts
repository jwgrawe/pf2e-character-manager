/**
 * What the sheet calls a Strike: the fist every character has is "Fist" (Player Core, "Unarmed Attacks"), never the
 * ancestry it is put down to; an attack a feature gives keeps its own name ("Claw") and opens that feature's text; a
 * carried weapon is named by its item.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import { newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 180_000;

const engine = new DesktopEngine(catalogFetcher);

async function pick(id: string, key: string, label: string): Promise<string> {
  const option = (await engine.options(id, key)).find((each) => each.label === label);

  if (option === undefined) {
    throw new Error(`${key} does not offer ${label}`);
  }

  await engine.edit(id, { field: 'selectSlot', slot: key, selection: option.value } as never);

  return option.value;
}

beforeAll(async () => {
  await engine.configure({ profiles: [newProfile('default', 'Default', [...DEFAULT_BOOKS])], homebrew: [] });
}, TIMEOUT);

describe('Strike names', () => {
  test(
    "the basic unarmed attack is Fist, and a heritage's claws are Claw, opening the heritage's text",
    async () => {
      const id = (await engine.createDraft('Mira', 'default')).summary.id;
      await pick(id, 'ancestry', 'Catfolk');
      const heritage = await pick(id, 'heritage', 'Clawed Catfolk');
      await pick(id, 'class', 'Fighter');
      const { view } = await engine.sheet(id);
      const strikes = view?.strikes ?? [];

      expect(strikes.map((strike) => strike.name)).toEqual(['Fist', 'Claw']);
      expect(strikes[0]).toMatchObject({ key: 'fist', damageText: expect.stringContaining('1d4') });
      expect(strikes[0]?.entry).toBeUndefined();
      expect(strikes[1]?.entry).toBe(heritage);
      expect(strikes.some((strike) => strike.name === 'Catfolk')).toBe(false);
    },
    TIMEOUT,
  );

  test(
    'a generated character: its weapon by the item, the fist as Fist, an ancestry attack by its own name',
    async () => {
      const created = await engine.generate({ seed: 11, role: 'melee' });
      const { view } = await engine.sheet(created.summary.id);
      const names = (view?.strikes ?? []).map((strike) => strike.name);

      expect(created.summary.ancestry).toBe('Lizardfolk');
      expect(names).toContain('Fist');
      expect(names).toContain('Claw');
      expect(names).not.toContain('Lizardfolk');
    },
    TIMEOUT,
  );
});
