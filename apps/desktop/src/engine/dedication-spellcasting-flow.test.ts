/**
 * E23 through the desktop engine: the Oracle and Animist Dedications give a spellcasting entry of the class's tradition
 * and key attribute with two cantrips, and their Basic Spellcasting feats a slot of ranks 1 to 3 as the character reaches
 * 4th, 6th and 8th level, as the Witch Dedication does (S5).
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import { newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 180_000;

const engine = new DesktopEngine(catalogFetcher);

/**
 * Picks `label` in slot `key`. With `unchecked`, a feat whose prerequisites the builder can't check is picked too, as an
 * import or a golden would: the basic spellcasting feats name their dedication in prose the content has no predicate
 * for yet (docs/engine-backlog.md, E24).
 */
async function choose(id: string, key: string | undefined, label: string, unchecked = false): Promise<void> {
  const options = await engine.options(id, key ?? '');
  const option = options.find((each) => each.label === label);
  const allowed = option !== undefined && (option.available || (unchecked && (option.note ?? '').startsWith("Prerequisites can't be checked")));

  if (option === undefined || !allowed) {
    throw new Error(`${key} does not offer ${label}: ${options.map((each) => `${each.label}${each.available ? '' : ` (${each.note})`}`).join(', ')}`);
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

/** A fighter of `level` with `dedication` at 2nd level and `basic`, if any, at 4th, `attribute` boosted throughout. */
async function fighter(dedication: string, basic: string | undefined, attribute: string, level: number): Promise<string> {
  const id = (await engine.createDraft('Archer', 'wide')).summary.id;
  await choose(id, 'ancestry', 'Human');
  await fill(id, 'heritage');
  await fill(id, 'background');
  await choose(id, 'class', 'Fighter');

  for (const group of ['class', 'background', 'ancestry', 'attributes']) {
    await fill(id, group, [attribute, 'Strength', 'Constitution', 'Dexterity']);
  }

  await engine.edit(id, { field: 'level', value: level } as never);
  await fill(id, 'attributes', [attribute, 'Strength', 'Constitution', 'Dexterity']);
  const fighterFeat = async (at: number): Promise<string | undefined> =>
    (await engine.build(id)).slots.find((slot) => slot.group === 'feats' && slot.level === at && slot.label === 'Fighter feat')?.key;
  await choose(id, await fighterFeat(2), dedication);
  await fill(id, 'feats');

  if (basic !== undefined) {
    await choose(id, await fighterFeat(4), basic, true);
  }

  return id;
}

beforeAll(async () => {
  await engine.configure({ profiles: [newProfile('wide', 'Core and War of Immortals', [...DEFAULT_BOOKS, 'war-of-immortals'])], homebrew: [] });
}, TIMEOUT);

describe('E23: dedication spell slots', () => {
  for (const [name, entry, attribute, preparation, attributeName] of [
    ['Oracle', 'oracle', 'cha', 'spontaneous', 'Charisma'],
    ['Animist', 'animist', 'wis', 'prepared', 'Wisdom'],
  ] as const) {
    test(
      `a level-8 fighter with ${name} Dedication and Basic ${name} Spellcasting has two cantrips and a slot of ranks 1 to 3`,
      async () => {
        const id = await fighter(`${name} Dedication`, `Basic ${name} Spellcasting`, attributeName, 8);
        const { play } = await engine.sheet(id);
        const block = play.casting.find((each) => each.entry === entry);
        expect(block).toMatchObject({ source: 'archetype', preparation, tradition: 'divine', attribute });
        const build = await engine.build(id);
        const slotsOf = (rank: string): number =>
          build.slots.filter((slot) => slot.group === 'spells' && new RegExp(`^\\w+:${entry}:${rank}:`, 'u').test(slot.key)).length;
        expect(['cantrip', '1', '2', '3', '4'].map(slotsOf)).toEqual([2, 1, 1, 1, 0]);
      },
      TIMEOUT,
    );
  }

  test(
    'below 4th level the basic feat is not yet taken, and the dedication gives the cantrips alone',
    async () => {
      const id = await fighter('Animist Dedication', undefined, 'Wisdom', 2);
      const build = await engine.build(id);
      const ranks = build.slots.filter((slot) => slot.group === 'spells' && slot.key.includes(':animist:')).map((slot) => slot.key.split(':')[2]);
      expect(ranks).toEqual(['cantrip', 'cantrip']);
    },
    TIMEOUT,
  );
});
