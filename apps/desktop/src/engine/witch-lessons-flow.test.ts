/**
 * E22 through the desktop engine: a witch's lesson feats offer the lessons of their level and below and grant the
 * picked lesson's hex, a patron from a book past Player Core (Howl of the Wild) gives the witch its tradition and hex,
 * and Cantrip Expansion adds two cantrips to the class's spellcasting, prepared or in a repertoire. A pick from a book
 * outside the default profile is saved, its pack named in the file, on the first save after it.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import type { BuildView } from './desktop-engine';
import { newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 180_000;
const BASIC_LESSONS = ['Lesson of Dreams', 'Lesson of Elements', 'Lesson of Life', 'Lesson of Protection', 'Lesson of Vengeance'];
const GREATER_LESSONS = ['Lesson of Mischief', 'Lesson of Shadow', 'Lesson of Snow'];
const WILD_GREATER_LESSONS = ['Lesson of Decay', 'Lesson of the Flock', 'Lesson of the Shark'];

const engine = new DesktopEngine(catalogFetcher);

async function choose(id: string, key: string | undefined, label: string): Promise<{ readonly text: string }> {
  const options = await engine.options(id, key ?? '');
  const option = options.find((each) => each.label === label);

  if (option === undefined || !option.available) {
    throw new Error(`${key} does not offer ${label}: ${options.map((each) => each.label).join(', ')}`);
  }

  return engine.edit(id, { field: 'selectSlot', slot: key, selection: option.value } as never);
}

/** A draft of `className` at `level`, with only the class (and the slots named in `picks`) chosen. */
async function draft(profile: string, className: string, level: number, picks: ReadonlyArray<readonly [RegExp, string]> = []): Promise<string> {
  const id = (await engine.createDraft(className, profile)).summary.id;
  await choose(id, 'class', className);

  for (const [label, pick] of picks) {
    const build = await engine.build(id);
    await choose(id, build.slots.find((slot) => label.test(slot.label) && slot.status === 'open')?.key, pick);
  }

  await engine.edit(id, { field: 'level', value: level } as never);

  return id;
}

function classFeat(build: BuildView, className: string, level: number): string | undefined {
  return build.slots.find((slot) => slot.group === 'feats' && slot.level === level && slot.label === `${className} feat`)?.key;
}

function cantripSlots(build: BuildView, entry: string): number {
  return build.slots.filter((slot) => slot.group === 'spells' && slot.level <= build.level && new RegExp(`^\\w+:${entry}:cantrip:`, 'u').test(slot.key)).length;
}

beforeAll(async () => {
  await engine.configure({
    profiles: [newProfile('core', 'Core books', DEFAULT_BOOKS), newProfile('wild', 'With Howl of the Wild', [...DEFAULT_BOOKS, 'howl-of-the-wild'])],
    homebrew: [],
  });
}, TIMEOUT);

describe('E22: witch lessons', () => {
  test(
    "Basic Lesson offers Player Core's basic lessons and grants the picked lesson's hex",
    async () => {
      const id = await draft('core', 'Witch', 2, [[/patron/iu, 'Silence in Snow']]);
      await choose(id, classFeat(await engine.build(id), 'Witch', 2), 'Basic Lesson');
      const lesson = (await engine.build(id)).slots.find((slot) => slot.label === 'Basic Lesson' && slot.status === 'open');
      const options = await engine.options(id, lesson?.key ?? '');
      expect(options.map((option) => option.label).sort()).toEqual(BASIC_LESSONS);

      const before = (await engine.sheet(id)).play.focusPoints;
      await choose(id, lesson?.key, 'Lesson of Life');
      const { play } = await engine.sheet(id);
      const hexes = play.casting.find((entry) => entry.entry === 'witch-focus')?.ranks.flatMap((rank) => rank.spells.map((spell) => spell.name));
      expect(hexes).toContain('Life Boost');
      // The patron's hex is a cantrip; Life Boost is the first focus spell that is not, and gives the pool its point.
      expect(before?.max ?? 0).toBe(0);
      expect(play.focusPoints?.max).toBe(1);
    },
    TIMEOUT,
  );

  test(
    'Greater Lesson offers basic and greater lessons from every book the profile holds, never a major one',
    async () => {
      const id = await draft('wild', 'Witch', 6, [[/patron/iu, 'Silence in Snow']]);
      await choose(id, classFeat(await engine.build(id), 'Witch', 6), 'Greater Lesson');
      const lesson = (await engine.build(id)).slots.find((slot) => slot.label === 'Greater Lesson' && slot.status === 'open');
      const options = await engine.options(id, lesson?.key ?? '');
      expect(options.map((option) => option.label).sort()).toEqual([...BASIC_LESSONS, ...GREATER_LESSONS, ...WILD_GREATER_LESSONS].sort());
    },
    TIMEOUT,
  );

  test(
    'a Howl of the Wild patron gives the witch its tradition and its hex cantrip',
    async () => {
      const id = await draft('wild', 'Witch', 1);
      const patron = (await engine.build(id)).slots.find((slot) => /patron/iu.test(slot.label))?.key;
      // The profile is not the default one: the first save after the pick still names the book's pack in the file.
      const { text } = await choose(id, patron, 'Ripple in the Deep');
      expect(text).toContain('"howl-of-the-wild"');
      const { play } = await engine.sheet(id);
      expect(play.casting.find((entry) => entry.entry === 'witch')?.tradition).toBe('primal');
      const focus = play.casting.find((entry) => entry.entry === 'witch-focus');
      expect(focus?.tradition).toBe('primal');
      expect(focus?.ranks.find((rank) => rank.rank === 'cantrip')?.spells.map((spell) => spell.name)).toEqual(['Sting of the Sea']);
    },
    TIMEOUT,
  );
});

describe('E22: Cantrip Expansion', () => {
  for (const [className, entry, picks] of [
    ['Witch', 'witch', [[/patron/iu, 'Silence in Snow']]],
    ['Bard', 'bard', []],
  ] as const) {
    test(
      `adds two cantrips to the ${className.toLowerCase()}'s spellcasting`,
      async () => {
        const id = await draft('core', className, 2, picks);
        const before = cantripSlots(await engine.build(id), entry);
        await choose(id, classFeat(await engine.build(id), className, 2), 'Cantrip Expansion');
        const after = cantripSlots(await engine.build(id), entry);
        expect(before).toBe(5);
        expect(after).toBe(7);
      },
      TIMEOUT,
    );
  }
});
