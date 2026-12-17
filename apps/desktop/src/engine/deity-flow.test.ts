/**
 * The deity slot through the desktop engine, in the profiles a table might use: the twenty core deities come with
 * Player Core; a profile whose books hold no deity says so, on the slot and among the profile's issues, instead of
 * leaving the slot open with nothing to pick; and a homebrew deity from a YAML homebrew pack fills the slot.
 */
import { beforeAll, describe, expect, test } from 'bun:test';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import type { BuildView } from './desktop-engine';
import type { HomebrewItem } from './homebrew-sources';
import { newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const EXAMPLES = path.join(import.meta.dir, '../../../../content/homebrew-examples/our-campaign');
const TIMEOUT = 120_000;
const CORE_DEITIES = [
  'Abadar',
  'Asmodeus',
  'Calistria',
  'Cayden Cailean',
  'Desna',
  'Erastil',
  'Gorum',
  'Gozreh',
  'Iomedae',
  'Irori',
  'Lamashtu',
  'Nethys',
  'Norgorber',
  'Pharasma',
  'Rovagug',
  'Sarenrae',
  'Shelyn',
  'Torag',
  'Urgathoa',
  'Zon-Kuthon',
];

const CORE = newProfile('core', 'Core books', DEFAULT_BOOKS);
/** Player Core 2 has the champion but no deity. */
const NO_DEITIES = newProfile('no-deities', 'Player Core 2 table', ['player-core-2', 'gm-core']);
/** The same books with the campaign's homebrew, whose deity is The Quiet Harvest (HB-4). */
const HOMEBREW = { ...newProfile('homebrew', 'Homebrew gods', ['player-core-2', 'gm-core']), homebrew: ['our-campaign'] };
const ALL_DEITIES = newProfile('all', 'Every deity', [...DEFAULT_BOOKS, 'divine-mysteries']);

const engine = new DesktopEngine(catalogFetcher);

async function exampleSource(): Promise<HomebrewItem> {
  const names = (await readdir(EXAMPLES)).filter((name) => name.endsWith('.yaml'));

  return {
    kind: 'source',
    directory: 'our-campaign',
    files: await Promise.all(names.map(async (name) => ({ name, text: await readFile(path.join(EXAMPLES, name), 'utf8') }))),
  };
}

/** A new champion in `profile`: a draft with the class picked from what the class slot offers. */
async function champion(profile: string): Promise<string> {
  const { summary } = await engine.createDraft('Paladin', profile);
  const classes = await engine.options(summary.id, 'class');
  const pick = classes.find((option) => option.label === 'Champion');

  if (pick === undefined) {
    throw new Error(`no Champion among ${classes.map((option) => option.label).join(', ')}`);
  }

  await engine.edit(summary.id, { field: 'selectSlot', slot: 'class', selection: pick.value } as never);

  return summary.id;
}

function deitySlot(build: BuildView): BuildView['slots'][number] | undefined {
  return build.slots.find((slot) => slot.key === 'deity');
}

beforeAll(async () => {
  const configured = await engine.configure({
    profiles: [CORE, NO_DEITIES, HOMEBREW, ALL_DEITIES],
    defaultProfile: 'core',
    homebrew: [await exampleSource()],
  });

  expect(configured.homebrew.map((pack) => [pack.id, pack.ok])).toEqual([['our-campaign', true]]);
}, TIMEOUT);

describe('the deity slot with the default books', () => {
  test(
    "a champion's deity slot offers Player Core's twenty deities, and a pick fills it",
    async () => {
      const id = await champion('core');
      const build = await engine.build(id);

      expect(deitySlot(build)).toMatchObject({ status: 'open' });
      expect(deitySlot(build)?.empty).toBeUndefined();
      expect(build.profile.issues).toEqual([]);

      const options = await engine.options(id, 'deity');
      expect(options.map((option) => option.label).toSorted()).toEqual(CORE_DEITIES);
      expect(options.every((option) => option.available && option.source === 'Player Core')).toBe(true);

      const iomedae = options.find((option) => option.label === 'Iomedae');
      await engine.edit(id, { field: 'selectSlot', slot: 'deity', selection: iomedae?.value } as never);
      const after = await engine.build(id);

      expect(deitySlot(after)).toMatchObject({ status: 'filled', selectionName: 'Iomedae' });
      expect(after.profile.issues).toEqual([]);
    },
    TIMEOUT,
  );

  test(
    "with Divine Mysteries on too, each core deity is offered once, as Player Core's copy, and the rest from Divine Mysteries",
    async () => {
      const id = await champion('all');
      const options = await engine.options(id, 'deity');
      const labels = options.map((option) => option.label);

      expect(labels.length).toBe(new Set(labels).size);
      expect(options.filter((option) => CORE_DEITIES.includes(option.label)).map((option) => option.source)).toEqual(CORE_DEITIES.map(() => 'Player Core'));
      expect(options.some((option) => option.label === 'Aakriti' && option.source === 'Lost Omens Divine Mysteries' && option.available)).toBe(true);
    },
    TIMEOUT,
  );

  test(
    "a character who picked Divine Mysteries' Iomedae keeps it: it resolves, and it is the one Iomedae offered",
    async () => {
      const pack = JSON.parse(await readFile(path.join(import.meta.dir, '../../../../content/packs/divine-mysteries/deity.json'), 'utf8')) as Array<{ id: string; name: string }>;
      const divineMysteries = pack.find((entry) => entry.name === 'Iomedae')?.id;
      const id = await champion('all');
      await engine.edit(id, { field: 'selectSlot', slot: 'deity', selection: divineMysteries } as never);
      const build = await engine.build(id);

      expect(deitySlot(build)).toMatchObject({ status: 'filled', selection: divineMysteries, selectionName: 'Iomedae' });
      expect(build.issues).toEqual([]);

      const iomedae = (await engine.options(id, 'deity')).filter((option) => option.label === 'Iomedae');
      expect(iomedae).toEqual([expect.objectContaining({ value: divineMysteries, source: 'Lost Omens Divine Mysteries', current: true, available: true })]);
      expect((await engine.sheet(id)).view.issues.filter((issue) => /deity|iomedae/iu.test(issue))).toEqual([]);
    },
    TIMEOUT,
  );
});

describe('a profile whose books hold no deity', () => {
  test(
    "the champion's open deity slot explains itself, and the profile reports it as an issue",
    async () => {
      const id = await champion('no-deities');
      const build = await engine.build(id);
      const message =
        'No deity to pick: the books of the profile "Player Core 2 table" hold none. Add Player Core or Divine Mysteries, or a homebrew pack with a deity, in Profiles';

      expect(await engine.options(id, 'deity')).toEqual([]);
      expect(deitySlot(build)).toMatchObject({ status: 'open', empty: message });
      expect(build.profile.issues).toContain(message);
      expect((await engine.sheet(id)).profile.issues).toContain(message);
    },
    TIMEOUT,
  );

  test(
    'a character that needs no deity is told nothing',
    async () => {
      const { summary } = await engine.createDraft('Bystander', 'no-deities');
      const build = await engine.build(summary.id);

      expect(deitySlot(build)).toBeUndefined();
      expect(build.profile.issues).toEqual([]);
    },
    TIMEOUT,
  );
});

describe('a homebrew deity (HB-4)', () => {
  test(
    "The Quiet Harvest from the campaign's YAML pack fills a champion's deity slot where the books hold no deity",
    async () => {
      const id = await champion('homebrew');
      const before = await engine.build(id);

      expect(deitySlot(before)?.empty).toBeUndefined();
      expect(before.profile.issues).toEqual([]);

      const options = await engine.options(id, 'deity');
      expect(options.map((option) => [option.label, option.available, option.homebrew])).toEqual([['The Quiet Harvest', true, true]]);

      await engine.edit(id, { field: 'selectSlot', slot: 'deity', selection: options[0]?.value } as never);
      const after = await engine.build(id);

      expect(deitySlot(after)).toMatchObject({ status: 'filled', selectionName: 'The Quiet Harvest' });
      expect(after.profile.issues).toEqual([]);
      expect(after.issues).toEqual([]);
    },
    TIMEOUT,
  );
});
