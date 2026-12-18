/**
 * The casters past Player Core through the desktop engine: the psychic (Dark Archive, remastered), magus, summoner and
 * necromancer (Impossible Magic) have their spellcasting entry, cantrips and slots per level, the psychic its psi
 * cantrips, granted spells, amps' Focus Points and Unleash Psyche toggle, the summoner the tradition of their eidolon;
 * and their dedications give the archetype entry and Basic Spellcasting's slots (E23), Cantrip Expansion two cantrips.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import { CampaignProfile, newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 300_000;

const engine = new DesktopEngine(catalogFetcher);

const BOOKS = [...DEFAULT_BOOKS, 'dark-archive-remastered', 'impossible-magic', 'secrets-of-magic'];

/** Picks `label` in slot `key`; it must be available. */
async function choose(id: string, key: string | undefined, label: string): Promise<void> {
  const options = await engine.options(id, key ?? '');
  const option = options.find((each) => each.label === label);

  if (option === undefined || !option.available) {
    throw new Error(`${key} does not offer ${label}: ${options.map((each) => `${each.label}${each.available ? '' : ` (${each.note})`}`).join(', ')}`);
  }

  await engine.edit(id, { field: 'selectSlot', slot: key, selection: option.value } as never);
}

/** Fills every open slot of `group` up to the character's level, preferring `preferred`'s labels in their order. */
async function fill(id: string, group: string, preferred: ReadonlyArray<string> = []): Promise<void> {
  for (let pass = 0; pass < 3; pass += 1) {
    const build = await engine.build(id);
    const open = build.slots.filter((slot) => slot.group === group && slot.status === 'open' && slot.level <= build.level);

    for (const each of open) {
      const options = (await engine.options(id, each.key)).filter((option) => option.available);
      const choice = preferred.map((label) => options.find((option) => option.label === label)).find((option) => option !== undefined) ?? options[0];

      if (choice !== undefined) {
        await engine.edit(id, { field: 'selectSlot', slot: each.key, selection: choice.value } as never);
      }
    }
  }
}

/** A human of `className` at 1st level, its class choices answered with `choices` where they offer them. */
async function caster(className: string, attribute: string, choices: ReadonlyArray<string>): Promise<string> {
  const id = (await engine.createDraft(className, 'casters')).summary.id;
  await choose(id, 'ancestry', 'Human');
  await fill(id, 'heritage');
  await fill(id, 'background');
  await choose(id, 'class', className);

  for (const group of ['class', 'background', 'ancestry', 'attributes']) {
    await fill(id, group, [...choices, attribute, 'Constitution', 'Dexterity', 'Strength']);
  }

  return id;
}

async function atLevel(id: string, level: number, attribute: string, choices: ReadonlyArray<string> = []): Promise<void> {
  await engine.edit(id, { field: 'level', value: level } as never);

  for (const group of ['class', 'attributes']) {
    await fill(id, group, [...choices, attribute, 'Constitution', 'Dexterity', 'Strength']);
  }
}

/** The entry's spell slots a day by rank, cantrips first (the cantrips it knows), up to 10th rank. */
async function perDay(id: string, entry: string): Promise<Array<number>> {
  const { play } = await engine.sheet(id);
  const block = play.casting.find((each) => each.entry === entry);

  if (block === undefined) {
    throw new Error(`no ${entry} entry: ${play.casting.map((each) => each.entry).join(', ')}`);
  }

  const build = await engine.build(id);
  const cantrips = build.slots.filter((slot) => slot.group === 'spells' && slot.level <= build.level && new RegExp(`^\\w+:${entry}:cantrip:`, 'u').test(slot.key)).length;
  const ranks = Array.from({ length: 10 }, (_, index) => block.ranks.find((rank) => rank.rank === String(index + 1))?.slots?.max ?? 0);

  return [cantrips, ...ranks];
}

/** The entry's repertoire (or prepared) places by rank, cantrips first. */
async function places(id: string, entry: string): Promise<Array<number>> {
  const build = await engine.build(id);
  const count = (rank: string): number =>
    build.slots.filter((slot) => slot.group === 'spells' && slot.level <= build.level && new RegExp(`^\\w+:${entry}:${rank}:`, 'u').test(slot.key)).length;

  return ['cantrip', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'].map(count);
}

/** The two-per-rank table of the psychic, magus, summoner and necromancer: one slot of rank r at 2r−1, a second at 2r. */
function table(level: number, cantrips: number, tenth = 0): Array<number> {
  const ranks = Array.from({ length: 9 }, (_, index) => Math.max(0, Math.min(2, level - 2 * (index + 1) + 2)));

  return [cantrips, ...ranks, tenth];
}

beforeAll(async () => {
  await engine.configure({
    profiles: [
      newProfile('casters', 'Core, Dark Archive and Impossible Magic', BOOKS),
      // The magus archetype's dedication is Secrets of Magic's alone (legacy): Impossible Magic reprints the feats after it.
      CampaignProfile.parse({ id: 'legacy', name: 'With legacy content', books: BOOKS, legacyContent: true }),
    ],
    homebrew: [],
  });
}, TIMEOUT);

describe('the two-per-rank table', () => {
  test('matches the class tables at 1st, 2nd, 3rd, 9th and 20th level', () => {
    expect(table(1, 5)).toEqual([5, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(table(2, 5)).toEqual([5, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(table(3, 5)).toEqual([5, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(table(9, 5)).toEqual([5, 2, 2, 2, 2, 1, 0, 0, 0, 0, 0]);
    expect(table(20, 5)).toEqual([5, 2, 2, 2, 2, 2, 2, 2, 2, 2, 0]);
  });
});

describe('psychic', () => {
  test(
    'an occult spontaneous entry of the subconscious mind; 3 cantrips and 3 psi cantrips, slots per level, the granted spells',
    async () => {
      const id = await caster('Psychic', 'Intelligence', ['Gathered Lore', 'The Distant Grasp']);
      const { play, toggles } = await engine.sheet(id);
      expect(play.casting.find((each) => each.entry === 'psychic')).toMatchObject({
        source: 'class',
        tradition: 'occult',
        preparation: 'spontaneous',
        attribute: 'int',
      });
      expect(play.focusPoints.max).toBe(2);
      expect(toggles.map((toggle) => toggle.label)).toEqual(expect.arrayContaining(['Unleash Psyche', 'Amp Psi Cantrips']));
      // A toggle names the entry that has it, whose rules text its name opens.
      const unleash = toggles.find((toggle) => toggle.label === 'Unleash Psyche');
      const detail = await engine.detail(id, unleash?.entry ?? '');
      expect(detail?.name).toBe(unleash?.entryName);
      expect(detail?.description.length).toBeGreaterThan(0);
      expect(await perDay(id, 'psychic')).toEqual(table(1, 6));
      // Repertoire: three cantrips of choice and three psi cantrips; one 1st-rank spell of choice and Kinetic Ram.
      expect(await places(id, 'psychic')).toEqual([6, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      const build = await engine.build(id);
      const filled = build.slots.filter((slot) => slot.group === 'spells' && slot.status !== 'open').map((slot) => slot.selectionName);
      expect(filled).toEqual(expect.arrayContaining(['Telekinetic Hand', 'Telekinetic Projectile', 'Telekinetic Rend', 'Kinetic Ram']));

      await atLevel(id, 2, 'Intelligence');
      expect(await perDay(id, 'psychic')).toEqual(table(2, 6));
      expect(await places(id, 'psychic')).toEqual([6, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

      await atLevel(id, 6, 'Intelligence');
      expect(await perDay(id, 'psychic')).toEqual(table(6, 7));
      expect(await places(id, 'psychic')).toEqual([7, 3, 3, 3, 0, 0, 0, 0, 0, 0, 0]);

      await atLevel(id, 10, 'Intelligence');
      expect(await perDay(id, 'psychic')).toEqual(table(10, 8));

      await atLevel(id, 19, 'Intelligence');
      expect(await perDay(id, 'psychic')).toEqual(table(19, 8, 1));
      expect((await places(id, 'psychic'))[10]).toBe(2);
    },
    TIMEOUT,
  );
});

describe('magus, summoner and necromancer', () => {
  for (const [className, entry, attribute, attributeName, tradition, preparation, choices] of [
    ['Magus', 'magus', 'int', 'Intelligence', 'arcane', 'prepared', []],
    ['Summoner', 'summoner', 'cha', 'Charisma', 'divine', 'spontaneous', ['Angel Eidolon']],
    ['Necromancer', 'necromancer', 'int', 'Intelligence', 'occult', 'prepared', []],
  ] as const) {
    test(
      `${className}: ${tradition} ${preparation}, five cantrips and two slots a rank, at 1st, 2nd, 5th and 20th level`,
      async () => {
        const id = await caster(className, attributeName, choices);
        const { play } = await engine.sheet(id);
        expect(play.casting.find((each) => each.entry === entry)).toMatchObject({ source: 'class', tradition, preparation, attribute });
        expect(play.focusPoints.max).toBeGreaterThanOrEqual(1);
        expect(await perDay(id, entry)).toEqual(table(1, 5));

        for (const level of [2, 5]) {
          await atLevel(id, level, attributeName, choices);
          expect(await perDay(id, entry)).toEqual(table(level, 5));
        }

        await atLevel(id, 20, attributeName, choices);
        expect(await perDay(id, entry)).toEqual(table(20, 5, className === 'Necromancer' ? 1 : 0));
      },
      TIMEOUT,
    );
  }
});

describe('the eidolon', () => {
  test(
    "a summoner's eidolon is listed as a companion, named by its type",
    async () => {
      const id = await caster('Summoner', 'Charisma', ['Angel Eidolon']);
      expect((await engine.sheet(id)).companions).toEqual([expect.objectContaining({ kind: 'eidolon', name: 'Angel Eidolon' })]);
    },
    TIMEOUT,
  );
});

/** A fighter of `level` with `dedication` at 2nd level and `basic`, if any, at 4th (6th for the magus's). */
async function fighter(dedication: string, basic: string | undefined, attribute: string, level: number, choices: ReadonlyArray<string> = []): Promise<string> {
  const id = (await engine.createDraft('Fighter', dedication.startsWith('Magus') ? 'legacy' : 'casters')).summary.id;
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
  await fill(id, 'class', choices);
  await fill(id, 'feats', choices);

  if (basic !== undefined) {
    await choose(id, await fighterFeat(basic.startsWith('Basic Magus') ? 6 : 4), basic);
  }

  await fill(id, 'class', choices);
  await fill(id, 'feats', choices);

  return id;
}

describe('E23: the dedications', () => {
  for (const [name, entry, attribute, attributeName, tradition, preparation, cantrips, choices] of [
    ['Psychic', 'psychic', 'cha', 'Charisma', 'occult', 'spontaneous', 1, ['Charisma', 'The Distant Grasp']],
    ['Magus', 'magus', 'int', 'Intelligence', 'arcane', 'prepared', 2, []],
    ['Summoner', 'summoner', 'cha', 'Charisma', 'primal', 'spontaneous', 2, ['Beast Eidolon']],
    ['Necromancer', 'necromancer', 'int', 'Intelligence', 'occult', 'prepared', 2, []],
  ] as const) {
    test(
      `a level-8 fighter with ${name} Dedication and Basic ${name} Spellcasting has the archetype entry, ${cantrips} cantrip(s) and a slot of ranks 1 to 3`,
      async () => {
        const id = await fighter(`${name} Dedication`, `Basic ${name} Spellcasting`, attributeName, 8, choices);
        const { play } = await engine.sheet(id);
        expect(play.casting.find((each) => each.entry === entry)).toMatchObject({ source: 'archetype', tradition, preparation, attribute });
        expect(await perDay(id, entry)).toEqual([cantrips, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
      },
      TIMEOUT,
    );
  }

  test(
    'the psychic dedication gives no class psi cantrips, granted spells or Focus Points',
    async () => {
      const id = await fighter('Psychic Dedication', undefined, 'Charisma', 2, ['Charisma', 'The Distant Grasp']);
      expect(await places(id, 'psychic')).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect((await engine.sheet(id)).play.focusPoints.max).toBe(0);
    },
    TIMEOUT,
  );

  test(
    'Summoner Dedication alone gives the eidolon but no spellcasting entry until Basic Summoner Spellcasting',
    async () => {
      const id = await fighter('Summoner Dedication', undefined, 'Charisma', 2, ['Beast Eidolon']);
      const sheet = await engine.sheet(id);
      expect(sheet.play.casting.some((each) => each.entry === 'summoner')).toBe(false);
      expect(sheet.companions.map((companion) => companion.name)).toEqual(['Beast Eidolon']);
    },
    TIMEOUT,
  );
});

describe('Cantrip Expansion', () => {
  for (const [className, entry, attributeName, cantrips, choices] of [
    ['Magus', 'magus', 'Intelligence', 5, []],
    ['Psychic', 'psychic', 'Intelligence', 6, ['Gathered Lore', 'The Distant Grasp']],
  ] as const) {
    test(
      `adds two cantrips to the ${entry} entry`,
      async () => {
        const id = await caster(className, attributeName, choices);
        await atLevel(id, 2, attributeName, choices);
        const feat = (await engine.build(id)).slots.find((slot) => slot.group === 'feats' && slot.level === 2 && slot.label === `${className} feat`)?.key;
        await choose(id, feat, 'Cantrip Expansion');
        expect((await perDay(id, entry))[0]).toBe(cantrips + 2);
      },
      TIMEOUT,
    );
  }
});
