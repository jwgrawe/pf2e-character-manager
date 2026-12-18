/**
 * Play at the table through the engine API the sheet's play mode uses: damage with the character's weaknesses
 * applied, healing and temporary Hit Points, dying and recovery checks, conditions and what they do to the numbers,
 * spell slots, focus and hero points, an innate spell's daily cast, an item's daily use, an extra tracked resource,
 * Rest and daily preparations with the HB-3 slime's mode and a prepared spell, undo/redo, and the file round trip.
 */
import { beforeAll, describe, expect, test } from 'bun:test';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import type { BuildView, SheetResult } from './desktop-engine';
import type { HomebrewItem } from './homebrew-sources';
import { newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const EXAMPLES = path.join(import.meta.dir, '../../../../content/homebrew-examples/our-campaign');
const TIMEOUT = 180_000;

/** Test-only homebrew: an ancestry feat with a once-a-day innate spell, and an item with a daily activation. */
const PLAY_TEST: HomebrewItem = {
  kind: 'source',
  directory: 'play-test',
  files: [
    { name: 'pack.yaml', text: 'id: play-test\ntitle: Play Test\npublisher: Tests\n' },
    {
      name: 'feat.yaml',
      text: [
        '- name: Glimmer of Dread',
        '  level: 1',
        '  traits: [gnome]',
        '  description: You can cast fear as an occult innate spell once per day.',
        '  rules:',
        '    - key: SpellcastingEntry',
        '      slug: glimmer-of-dread',
        '      tradition: occult',
        '      attribute: cha',
        '      preparation: innate',
        '    - key: InnateSpells',
        '      entry: glimmer-of-dread',
        '      spells:',
        '        - rank: 1',
        '          spell: "@ref player-core/spell:fear"',
        '  data:',
        '    category: ancestry',
        '',
      ].join('\n'),
    },
    {
      name: 'equipment.yaml',
      text: [
        '- name: Sun Charm',
        '  level: 1',
        '  traits: [magical]',
        '  description: Once per day, the charm flares with light.',
        '  data:',
        '    bulk: negligible',
        '    usage:',
        '      type: worn',
        '    activations:',
        '      - slug: flare',
        '        name: Flare',
        '        frequency: { max: 1, per: day }',
        '',
      ].join('\n'),
    },
  ],
};

async function exampleSource(): Promise<HomebrewItem> {
  const names = (await readdir(EXAMPLES)).filter((name) => name.endsWith('.yaml'));

  return {
    kind: 'source',
    directory: 'our-campaign',
    files: await Promise.all(names.map(async (name) => ({ name, text: await readFile(path.join(EXAMPLES, name), 'utf8') }))),
  };
}

const engine = new DesktopEngine(catalogFetcher);
let id = '';

async function pick(key: string, label: string): Promise<void> {
  const option = (await engine.options(id, key)).find((each) => each.label === label);

  if (option === undefined || !option.available) {
    throw new Error(`${key} does not offer ${label}`);
  }

  await engine.edit(id, { field: 'selectSlot', slot: key, selection: option.value } as never);
}

async function fillOpen(group: string, preferred: ReadonlyArray<string> = []): Promise<void> {
  const build: BuildView = await engine.build(id);

  for (const each of build.slots.filter((candidate) => candidate.group === group && candidate.status === 'open' && candidate.level <= build.level)) {
    const options = (await engine.options(id, each.key)).filter((option) => option.available);
    const choice = options.find((option) => preferred.includes(option.label)) ?? options[0];

    if (choice !== undefined) {
      await engine.edit(id, { field: 'selectSlot', slot: each.key, selection: choice.value } as never);
    }
  }
}

function stat(sheet: SheetResult, key: string): number | undefined {
  const all = [sheet.view.ac, ...sheet.view.saves, sheet.view.perception, ...sheet.view.skills];

  return all.find((each) => each.key === key)?.total;
}

beforeAll(async () => {
  const configured = await engine.configure({
    profiles: [{ ...newProfile('default', 'Default', DEFAULT_BOOKS), homebrew: ['our-campaign', 'play-test'] }],
    homebrew: [await exampleSource(), PLAY_TEST],
  });

  expect(configured.homebrew.map((pack) => [pack.id, pack.ok, pack.problems])).toEqual([
    ['our-campaign', true, []],
    ['play-test', true, []],
  ]);

  id = (await engine.createDraft('Tilly')).summary.id;
  await pick('ancestry', 'Gnome');
  await pick('heritage', 'Chameleon Gnome');
  await pick('background', 'Scholar');
  await pick('class', 'Wizard');
  const school = (await engine.build(id)).slots.find((each) => each.label === 'Arcane School');
  await pick(school?.key ?? '', 'School of Battle Magic');

  for (const group of ['class', 'background', 'attributes']) {
    await fillOpen(group, ['Dexterity', 'Intelligence', 'Constitution', 'Wisdom']);
  }

  // Skills other than Deception, which the slime's Mirror Skin trains while it is in that mode.
  await fillOpen('skills', ['Crafting', 'Society', 'Occultism', 'Medicine', 'Nature', 'Religion', 'Diplomacy', 'Stealth']);

  const ancestryFeat = (await engine.build(id)).slots.find((each) => each.label === 'Gnome feat' && each.level === 1);
  await pick(ancestryFeat?.key ?? '', 'Glimmer of Dread');
  await fillOpen('feats');
  await fillOpen('spells');

  for (const name of ['gloam', 'sun charm']) {
    const { items } = await engine.shop(id, name, undefined);
    await engine.edit(id, { field: 'giftItem', item: items[0]?.id ?? '', quantity: 1 } as never);
  }

  const { inventory } = await engine.sheet(id);
  const slime = inventory.items.find((item) => item.name === 'Gloam (Pet Slime)');
  const charm = inventory.items.find((item) => item.name === 'Sun Charm');
  await engine.edit(id, { field: 'carryItem', id: slime?.id ?? '', carry: { state: 'worn' } } as never);
  await engine.edit(id, { field: 'investItem', id: slime?.id ?? '', invested: true } as never);
  await engine.edit(id, { field: 'carryItem', id: charm?.id ?? '', carry: { state: 'worn' } } as never);
  // As after a restart: the build edits above are in the file, the session log starts empty.
  await engine.reload(id, await engine.fileText(id));
}, TIMEOUT);

describe('play at the table', () => {
  test(
    'the play view: full Hit Points, the slime’s fire weakness, points, slots, an innate cast and an item use',
    async () => {
      const { play, log } = await engine.sheet(id);

      expect(play.hp.current).toBe(play.hp.max);
      expect(play.defences.weaknesses).toEqual([{ type: 'Fire', value: 1, source: 'Gloam (Pet Slime)' }]);
      // A character with no play state holds every hero point; Start of session sets them to 1.
      expect(play.heroPoints).toEqual({ held: 3, max: 3 });
      expect(play.focusPoints).toEqual({ held: 1, max: 1 });

      const wizard = play.casting.find((entry) => entry.entry === 'wizard');
      expect(wizard?.preparation).toBe('prepared');
      const rank1 = wizard?.ranks.find((rank) => rank.rank === '1');
      expect(rank1?.slots).toMatchObject({ held: 2, max: 2 });
      // The School of Battle Magic's curriculum slot is a pool of its own, spent apart from the rank's slots.
      expect(rank1?.pools).toEqual([expect.objectContaining({ label: 'Curriculum', held: 1, max: 1 })]);
      const curriculum = rank1?.pools?.[0]?.key;
      expect(rank1?.spells.filter((spell) => spell.spend === curriculum).length).toBeLessThanOrEqual(1);
      expect(rank1?.spells.every((spell) => spell.spend === rank1.slots?.key || spell.spend === curriculum)).toBe(true);

      const innate = play.casting.find((entry) => entry.entry === 'glimmer-of-dread');
      expect(innate?.source).toBe('innate');
      expect(innate?.ranks).toEqual([
        { rank: '1', spells: [expect.objectContaining({ name: 'Fear', rank: 1, cantrip: false, actions: '2', use: expect.objectContaining({ held: 1, max: 1 }) })] },
      ]);
      expect(wizard?.source).toBe('class');
      expect(wizard?.attack?.key).toBe('spell-attack:wizard');
      expect(wizard?.dc?.key).toBe('spell-dc:wizard');
      expect(play.casting.find((entry) => entry.preparation === 'focus')?.ranks.flatMap((rank) => rank.spells).length).toBeGreaterThan(0);

      expect(play.uses).toEqual([
        expect.objectContaining({ label: 'Drain Bonded Item', kind: 'ability', held: 1, max: 1, resets: 'at daily preparations' }),
        expect.objectContaining({ label: 'Sun Charm: Flare', kind: 'item', held: 1, max: 1, resets: 'at daily preparations' }),
      ]);
      expect(log).toEqual({ entries: [], canUndo: false, canRedo: false });
    },
    TIMEOUT,
  );

  test(
    'damage applies the weakness, temporary Hit Points take it first, healing and undo/redo',
    async () => {
      const before = await engine.sheet(id);
      const max = before.play.hp.max ?? 0;

      const fire = await engine.damage(id, { amount: 3, type: 'fire' });
      expect(fire.taken).toBe(4);
      expect(fire.lines.join(' ')).toContain('eakness');
      let sheet = await engine.sheet(id);
      expect(sheet.play.hp.current).toBe(max - 4);

      await engine.playEdit(id, { field: 'setTempHp', temp: 5 } as never);
      await engine.damage(id, { amount: 3 });
      sheet = await engine.sheet(id);
      expect(sheet.play.hp).toMatchObject({ current: max - 4, temp: 2 });

      await engine.playEdit(id, { field: 'heal', amount: 2 } as never);
      sheet = await engine.sheet(id);
      expect(sheet.play.hp.current).toBe(max - 2);
      expect(sheet.log.entries.map((entry) => entry.label)).toEqual([
        'Took 4 damage (3 fire; weakness 1 to fire)'.replace('weakness 1 to fire', fire.lines.join(', ')),
        'Temporary Hit Points set to 5',
        'Took 3 damage',
        'Healed 2',
      ]);

      await engine.undo(id);
      expect((await engine.sheet(id)).play.hp.current).toBe(max - 4);
      await engine.redo(id);
      sheet = await engine.sheet(id);
      expect(sheet.play.hp.current).toBe(max - 2);
      expect(sheet.log).toMatchObject({ canUndo: true, canRedo: false, undo: 'Healed 2' });

      await expect(engine.damage(id, { amount: 3, type: 'fire]' })).rejects.toThrow('Not a damage type');
      await expect(engine.damage(id, { amount: -1 })).rejects.toThrow();
    },
    TIMEOUT,
  );

  test(
    'dropping to 0 starts dying; a recovery check moves it; healing ends it and leaves wounded',
    async () => {
      await engine.damage(id, { amount: 500 });
      let { play } = await engine.sheet(id);
      expect(play.hp.current).toBe(0);
      expect(play.death).toMatchObject({ dying: 1, wounded: 0, deathAt: 4, recoveryDc: 11 });

      await engine.playEdit(id, { field: 'recoveryCheck', degree: 'failure' } as never);
      ({ play } = await engine.sheet(id));
      expect(play.death.dying).toBe(2);

      await engine.playEdit(id, { field: 'heal', amount: 5 } as never);
      ({ play } = await engine.sheet(id));
      expect(play.death).toMatchObject({ dying: 0, wounded: 1 });
      expect(play.hp.current).toBe(5);
    },
    TIMEOUT,
  );

  test(
    'frightened 2 and off-guard lower the numbers, and say which',
    async () => {
      let sheet = await engine.sheet(id);
      const before = { ac: stat(sheet, 'ac'), will: stat(sheet, 'save:will'), arcana: stat(sheet, 'skill:arcana') };
      const frightened = sheet.play.conditionOptions.find((option) => option.name === 'Frightened');
      const offGuard = sheet.play.conditionOptions.find((option) => option.name === 'Off-Guard');
      expect(frightened?.valued).toBe(true);
      expect(offGuard?.valued).toBe(false);

      await engine.playEdit(id, { field: 'addCondition', condition: { condition: frightened?.id, value: 2 } } as never);
      await engine.playEdit(id, { field: 'addCondition', condition: { condition: offGuard?.id } } as never);
      sheet = await engine.sheet(id);
      expect(stat(sheet, 'ac')).toBe((before.ac ?? 0) - 4);
      expect(stat(sheet, 'save:will')).toBe((before.will ?? 0) - 2);
      expect(stat(sheet, 'skill:arcana')).toBe((before.arcana ?? 0) - 2);

      const shown = sheet.play.conditions.find((condition) => condition.name === 'Frightened');
      expect(shown).toMatchObject({ value: 2, valued: true });
      expect(shown?.effects[0]).toMatch(/^−2 status: Armor Class, saves, Perception, Class DC, spell attacks and DCs, attribute checks, all skills/u);
      expect(sheet.play.conditions.find((condition) => condition.name === 'Off-Guard')?.effects).toEqual(['−2 circumstance: Armor Class']);
      expect(sheet.log.undo).toBe('Off-Guard added');

      await engine.playEdit(id, { field: 'setConditionValue', id: shown?.id, value: 1 } as never);
      for (const condition of (await engine.sheet(id)).play.conditions) {
        await engine.playEdit(id, { field: 'removeCondition', id: condition.id } as never);
      }
      sheet = await engine.sheet(id);
      expect(stat(sheet, 'ac')).toBe(before.ac);
    },
    TIMEOUT,
  );

  test(
    'casting spends a slot, a focus point, a hero point, the innate spell’s daily cast and the item’s daily use',
    async () => {
      let { play } = await engine.sheet(id);
      const slot = play.casting.find((entry) => entry.entry === 'wizard')?.ranks.find((rank) => rank.rank === '1')?.slots?.key ?? '';
      const innate = play.casting.find((entry) => entry.entry === 'glimmer-of-dread')?.ranks[0]?.spells[0]?.use?.key ?? '';
      const charm = play.uses.find((use) => use.kind === 'item')?.key ?? '';

      await engine.playEdit(id, { field: 'spendSlot', slot } as never);
      await engine.playEdit(id, { field: 'spendResource', resource: 'focus-points', amount: 1 } as never);
      await engine.playEdit(id, { field: 'spendResource', resource: 'hero-points', amount: 1 } as never);
      await engine.playEdit(id, { field: 'spendUse', use: innate } as never);
      await engine.playEdit(id, { field: 'spendUse', use: charm } as never);
      ({ play } = await engine.sheet(id));

      expect(play.casting.find((entry) => entry.entry === 'wizard')?.ranks.find((rank) => rank.rank === '1')?.slots?.held).toBe(1);
      expect(play.focusPoints.held).toBe(0);
      expect(play.heroPoints.held).toBe(2);
      expect(play.casting.find((entry) => entry.entry === 'glimmer-of-dread')?.ranks[0]?.spells[0]?.use?.held).toBe(0);
      expect(play.uses.find((use) => use.kind === 'item')?.held).toBe(0);
      expect((await engine.sheet(id)).log.entries.slice(-3).map((entry) => entry.label)).toEqual([
        'Spent 1 hero point',
        'Used Fear',
        'Used Sun Charm',
      ]);
    },
    TIMEOUT,
  );

  test(
    'an extra tracked resource: defined, spent, set, back on Rest; refused when invalid',
    async () => {
      await engine.setTrackers(id, [{ id: 'stamina', label: 'Stamina', max: 8, resets: 'rest' }] as never);
      let { play } = await engine.sheet(id);
      expect(play.trackers).toEqual([expect.objectContaining({ label: 'Stamina', held: 8, max: 8, resets: 'on Rest' })]);

      await engine.playEdit(id, { field: 'spendUse', use: play.trackers[0]?.key } as never);
      await engine.setTrackerHeld(id, 'stamina', 3);
      ({ play } = await engine.sheet(id));
      expect(play.trackers[0]?.held).toBe(3);

      await expect(engine.setTrackerHeld(id, 'stamina', 9)).rejects.toThrow('0 to 8');
      await expect(engine.setTrackers(id, [{ id: 'Bad Id', label: 'x', max: 1 }] as never)).rejects.toThrow('tracked resources');
    },
    TIMEOUT,
  );

  test(
    'Rest heals and restores; daily preparations switch the slime’s mode, prepare a spell and refresh slots and uses',
    async () => {
      let sheet = await engine.sheet(id);
      const hp = sheet.play.hp.current ?? 0;
      const deception = stat(sheet, 'skill:deception');

      await engine.playEdit(id, { field: 'rest' } as never);
      sheet = await engine.sheet(id);
      expect(sheet.play.hp.current).toBeGreaterThan(hp);
      expect(sheet.play.trackers[0]?.held).toBe(8);
      // Rest alone does not give back what comes back at daily preparations.
      expect(sheet.play.uses.find((use) => use.kind === 'item')?.held).toBe(0);

      const preparation = await engine.preparation(id);
      expect(preparation.modes.map((mode) => [mode.label, mode.suboption])).toEqual([['Gloam: daily mode', 'mirror']]);
      const rank1 = preparation.prepared.find((slot) => slot.rank === '1');
      const sureStrike = rank1?.options.find((option) => option.label === 'Sure Strike');
      expect(sureStrike).toBeDefined();

      await engine.dailyPreparations(id, {
        modes: [{ toggle: preparation.modes[0]?.key ?? '', on: true, suboption: 'sticky' }],
        prepared: [{ slot: rank1?.slot ?? '', selection: sureStrike?.value ?? '' }],
      });
      sheet = await engine.sheet(id);
      expect(sheet.toggles.find((toggle) => toggle.label === 'Gloam: daily mode')?.suboption).toBe('sticky');
      // Mirror Skin's trained Deception (+2 and the level, 1) is gone with Sticky Skin.
      expect(stat(sheet, 'skill:deception')).toBe((deception ?? 0) - 3);
      expect(sheet.spells.flatMap((list) => list.spells).find((spell) => spell.slot === rank1?.slot)?.name).toBe('Sure Strike');
      expect(sheet.play.focusPoints.held).toBe(1);
      expect(sheet.play.uses.find((use) => use.kind === 'item')?.held).toBe(1);
      expect(sheet.play.casting.find((entry) => entry.entry === 'glimmer-of-dread')?.ranks[0]?.spells[0]?.use?.held).toBe(1);
      expect(sheet.play.casting.find((entry) => entry.entry === 'wizard')?.ranks.find((rank) => rank.rank === '1')?.slots?.held).toBe(2);
      expect(sheet.log.undo).toBe('Daily preparations');

      // Undo takes the whole of daily preparations back, the mode and the prepared spell included.
      await engine.undo(id);
      sheet = await engine.sheet(id);
      expect(sheet.toggles.find((toggle) => toggle.label === 'Gloam: daily mode')?.suboption).toBe('mirror');
      await engine.redo(id);
    },
    TIMEOUT,
  );

  test(
    'an item or a condition named in play opens its facts and rules text',
    async () => {
      const { inventory, play } = await engine.sheet(id);
      const charm = inventory.items.find((item) => item.name === 'Sun Charm');
      const item = await engine.detail(id, charm?.item ?? '');
      expect(item?.name).toBe('Sun Charm');
      expect(item?.description.length).toBeGreaterThan(0);

      const frightened = play.conditionOptions.find((option) => option.name === 'Frightened');
      const condition = await engine.detail(id, frightened?.id ?? '');
      expect(condition?.kind).toBe('condition');
      expect(condition?.description.length).toBeGreaterThan(0);
    },
    TIMEOUT,
  );

  test(
    'play state is saved in the file and read back; a build edit joins the session log, and Undo takes it back',
    async () => {
      const text = await engine.fileText(id);
      const file = JSON.parse(text) as { character: { play: { trackers: unknown; toggles: unknown } } };
      expect(file.character.play.trackers).toEqual([{ id: 'stamina', label: 'Stamina', max: 8, resets: 'rest' }]);

      const copy = await engine.importFile(text);
      const sheet = await engine.sheet(copy.summary.id);
      const original = await engine.sheet(id);
      expect(sheet.play.hp).toEqual(original.play.hp);
      expect(sheet.play.trackers.map((tracker) => tracker.held)).toEqual([8]);
      expect(sheet.toggles.find((toggle) => toggle.label === 'Gloam: daily mode')?.suboption).toBe('sticky');

      const before = (await engine.sheet(id)).log.entries.length;
      await engine.edit(id, { field: 'name', value: 'Tilly Two' } as never);
      const log = (await engine.sheet(id)).log;
      expect(log).toMatchObject({ canUndo: true, canRedo: false, undo: 'Renamed to Tilly Two' });
      expect(log.entries).toHaveLength(before + 1);
      const undone = await engine.undo(id);
      expect(undone.summary.name).not.toBe('Tilly Two');
      expect((await engine.sheet(id)).log).toMatchObject({ canRedo: true, redo: 'Renamed to Tilly Two' });
      // The play edits before it stay in the log, still undoable.
      expect((await engine.sheet(id)).log.entries).toHaveLength(before);
    },
    TIMEOUT,
  );
});
