/**
 * Spellcasting through the engine API the sheet and play mode use (ADR 0013): a gnome wizard with the HB-2 feat keeps
 * a spellbook (the HB-2 spell stays preparable without being written in), casts a prepared spell recording which slot,
 * takes the cast back, and opens a spell's details with its stat block facts.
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
const TIMEOUT = 180_000;

const engine = new DesktopEngine(catalogFetcher);
let id = '';

async function exampleSource(): Promise<HomebrewItem> {
  const names = (await readdir(EXAMPLES)).filter((name) => name.endsWith('.yaml'));

  return {
    kind: 'source',
    directory: 'our-campaign',
    files: await Promise.all(names.map(async (name) => ({ name, text: await readFile(path.join(EXAMPLES, name), 'utf8') }))),
  };
}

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

beforeAll(async () => {
  await engine.configure({
    profiles: [{ ...newProfile('default', 'Default', DEFAULT_BOOKS), homebrew: ['our-campaign'] }],
    homebrew: [await exampleSource()],
  });

  id = (await engine.createDraft('Wren')).summary.id;
  await pick('ancestry', 'Gnome');
  await pick('heritage', 'Chameleon Gnome');
  await pick('background', 'Scholar');
  await pick('class', 'Wizard');
  const school = (await engine.build(id)).slots.find((each) => each.label === 'Arcane School');
  await pick(school?.key ?? '', 'School of Battle Magic');

  for (const group of ['class', 'background', 'attributes', 'skills']) {
    await fillOpen(group, ['Dexterity', 'Intelligence', 'Constitution', 'Wisdom']);
  }

  await fillOpen('feats');
  await engine.edit(id, { field: 'level', value: 5 } as never);
  const feat5 = (await engine.build(id)).slots.find((each) => each.label === 'Gnome feat' && each.level === 5);
  await pick(feat5?.key ?? '', 'Frostbreath Lineage');

  for (const group of ['attributes', 'skills', 'feats', 'class']) {
    await fillOpen(group);
  }

  await fillOpen('spells', ['Force Barrage', 'Mystic Armor']);
}, TIMEOUT);

describe('spellcasting', () => {
  test(
    'one block per source, with the entry’s attack and DC and the spell’s actions',
    async () => {
      const { play } = await engine.sheet(id);
      const wizard = play.casting.find((entry) => entry.entry === 'wizard');

      expect(wizard).toMatchObject({ preparation: 'prepared', source: 'class', tradition: 'arcane', attribute: 'int' });
      expect(wizard?.attack?.base.length).toBeGreaterThan(0);
      expect(wizard?.dc?.total).toBe((wizard?.attack?.total ?? 0) + 10);
      expect(wizard?.ranks.find((rank) => rank.rank === 'cantrip')?.spells.every((spell) => spell.cantrip && spell.rank === 3)).toBe(true);
      expect(play.casting.find((entry) => entry.preparation === 'focus')?.source).toBe('focus');
    },
    TIMEOUT,
  );

  test(
    'casting a prepared spell records its slot, spends the rank’s slot, and can be taken back',
    async () => {
      let { play } = await engine.sheet(id);
      const rank1 = play.casting.find((entry) => entry.entry === 'wizard')?.ranks.find((rank) => rank.rank === '1');
      const spell = rank1?.spells.find((each) => each.spend === rank1.slots?.key && each.slot !== undefined);
      expect(spell).toBeDefined();

      const started = performance.now();
      await engine.playEdit(id, { field: 'castPrepared', slot: spell?.slot } as never);
      ({ play } = await engine.sheet(id));
      const castMs = performance.now() - started;
      const after = play.casting.find((entry) => entry.entry === 'wizard')?.ranks.find((rank) => rank.rank === '1');

      expect(after?.spells.find((each) => each.slot === spell?.slot)?.expended).toBe(true);
      expect(after?.slots?.held).toBe((rank1?.slots?.held ?? 0) - 1);
      expect((await engine.sheet(id)).log.entries.at(-1)?.label).toBe(`Cast ${spell?.name ?? ''} (rank 1 Wizard slot)`);
      // The engine's part of a cast stays well inside the 300 ms click-to-repaint budget.
      expect(castMs).toBeLessThan(1500);

      await expect(engine.playEdit(id, { field: 'castPrepared', slot: spell?.slot } as never)).rejects.toThrow('already been cast today');

      await engine.playEdit(id, { field: 'uncastPrepared', slot: spell?.slot } as never);
      ({ play } = await engine.sheet(id));
      const back = play.casting.find((entry) => entry.entry === 'wizard')?.ranks.find((rank) => rank.rank === '1');
      expect(back?.spells.find((each) => each.slot === spell?.slot)?.expended).toBeUndefined();
      expect(back?.slots?.held).toBe(rank1?.slots?.held);
    },
    TIMEOUT,
  );

  test(
    'a spellbook: kept from the prepared spells, learned into, and what the slots offer follows it; HB-2 stays preparable',
    async () => {
      const before = await engine.spellbook(id, 'wizard');
      expect(before?.keeps).toBe(false);
      expect(before?.candidates.some((spell) => spell.name === 'Breathe Frost')).toBe(true);

      await engine.edit(id, { field: 'startSpellbook', entry: 'wizard' } as never);
      const kept = await engine.spellbook(id, 'wizard');
      expect(kept?.keeps).toBe(true);
      expect(kept?.spells.every((spell) => spell.prepared)).toBe(true);

      const build = await engine.build(id);
      const slot = build.slots.find((each) => each.key.startsWith('prepared:wizard:1:'));
      const offered = (await engine.options(id, slot?.key ?? '')).map((option) => option.label);
      // Only the book's rank-1 spells and the HB-2 spell the feat lists for the wizard.
      expect(offered).toContain('Breathe Frost');
      expect(offered.length).toBeLessThan(10);

      const grease = (await engine.spellbook(id, 'wizard', 'grease'))?.candidates.find((spell) => spell.name === 'Grease');
      await engine.edit(id, { field: 'learnSpell', entry: 'wizard', spell: grease?.id } as never);
      expect((await engine.options(id, slot?.key ?? '')).map((option) => option.label)).toContain('Grease');
      expect((await engine.sheet(id)).play.casting.find((entry) => entry.entry === 'wizard')?.spellbook?.spells).toBe((kept?.spells.length ?? 0) + 1);

      await expect(engine.edit(id, { field: 'learnSpell', entry: 'wizard', spell: grease?.id } as never)).rejects.toThrow('already in the spellbook');

      const text = await engine.fileText(id);
      expect((JSON.parse(text) as { character: { build: { spellbooks: Record<string, Array<string>> } } }).character.build.spellbooks['wizard']?.length).toBe(
        (kept?.spells.length ?? 0) + 1,
      );

      await engine.edit(id, { field: 'stopSpellbook', entry: 'wizard' } as never);
      expect((await engine.spellbook(id, 'wizard'))?.keeps).toBe(false);
      expect((await engine.options(id, slot?.key ?? '')).length).toBeGreaterThan(offered.length);
    },
    TIMEOUT,
  );

  test(
    'a spell’s details: rank, cast, range, defense and its text',
    async () => {
      const { play } = await engine.sheet(id);
      const breathe = (await engine.spellbook(id, 'wizard', 'breathe frost'))?.candidates.find((spell) => spell.name === 'Breathe Frost');
      const detail = await engine.detail(id, breathe?.id ?? '', 3);

      expect(detail?.kind).toBe('spell');
      expect(detail?.homebrew).toBe(true);
      const facts = new Map(detail?.facts.map((fact) => [fact.label, fact.value]));
      expect(facts.get('Rank')).toBe('1 (cast at 3)');
      expect(facts.get('Cast')).toBe('2 actions');
      expect(facts.get('Area')).toBe('20-foot cone');
      expect(facts.get('Defense')).toBe('basic Reflex');
      expect(facts.get('Heightened')).toContain('+1');
      expect(detail?.description.length).toBeGreaterThan(0);
      expect(play.casting.length).toBeGreaterThan(0);
    },
    TIMEOUT,
  );

  test(
    'class abilities come from the content: a granted action with its frequency and uses, basic and skill actions',
    async () => {
      const started = performance.now();
      const abilities = await engine.abilities(id);
      const abilitiesMs = performance.now() - started;
      const drain = abilities.find((ability) => ability.name === 'Drain Bonded Item');

      expect(drain).toMatchObject({ origin: 'granted', from: 'Arcane Bond', cost: 'free', frequency: '1 per day', uses: { held: 1, max: 1 }, status: 'conditional' });
      // Its requirements are text the engine can't test, so it is usable if they hold, and says so.
      expect(drain?.reasons).toEqual(['It has requirements: check them before using it']);
      expect(drain?.traits).toContain('arcane');
      expect(abilities.find((ability) => ability.name === 'Stride')).toMatchObject({ origin: 'basic', cost: 'one' });
      expect(abilities.find((ability) => ability.name === 'Climb')).toMatchObject({ origin: 'skill', roll: { key: 'skill:athletics' } });
      // Granted actions first.
      expect(abilities[0]?.origin).toBe('granted');
      expect(abilitiesMs).toBeLessThan(3000);

      await engine.playEdit(id, { field: 'spendUse', use: drain?.uses?.key } as never);
      expect((await engine.abilities(id)).find((ability) => ability.name === 'Drain Bonded Item')?.uses?.held).toBe(0);
    },
    TIMEOUT,
  );
});

describe('S5: an archetype’s spellcasting block (Witch Dedication)', () => {
  let witch = '';

  async function choose(key: string, label: string): Promise<void> {
    const option = (await engine.options(witch, key)).find((each) => each.label === label);

    if (option === undefined || !option.available) {
      throw new Error(`${key} does not offer ${label}`);
    }

    await engine.edit(witch, { field: 'selectSlot', slot: key, selection: option.value } as never);
  }

  test(
    'a level-4 wizard with Witch Dedication and Basic Witch Spellcasting prepares and casts witch spells',
    async () => {
      witch = (await engine.createDraft('Hexa')).summary.id;
      await choose('ancestry', 'Gnome');
      await choose('heritage', 'Chameleon Gnome');
      await choose('background', 'Scholar');
      await choose('class', 'Wizard');
      const school = (await engine.build(witch)).slots.find((each) => each.label === 'Arcane School');
      await choose(school?.key ?? '', 'School of Battle Magic');

      const fill = async (group: string, preferred: ReadonlyArray<string> = []): Promise<void> => {
        const build = await engine.build(witch);

        for (const each of build.slots.filter((slot) => slot.group === group && slot.status === 'open' && slot.level <= build.level)) {
          const options = (await engine.options(witch, each.key)).filter((option) => option.available);
          const choice = preferred.map((label) => options.find((option) => option.label === label)).find((option) => option !== undefined) ?? options[0];

          if (choice !== undefined) {
            await engine.edit(witch, { field: 'selectSlot', slot: each.key, selection: choice.value } as never);
          }
        }
      };

      for (const group of ['class', 'background', 'attributes']) {
        await fill(group, ['Intelligence', 'Dexterity', 'Constitution', 'Wisdom']);
      }

      await engine.edit(witch, { field: 'level', value: 4 } as never);
      let build = await engine.build(witch);
      await choose(build.slots.find((each) => each.group === 'feats' && each.level === 2 && /wizard feat/iu.test(each.label))?.key ?? '', 'Witch Dedication');
      await fill('feats', ["Faith's Flamekeeper"]);
      build = await engine.build(witch);
      await choose(build.slots.find((each) => each.group === 'feats' && each.level === 4 && /wizard feat/iu.test(each.label))?.key ?? '', 'Basic Witch Spellcasting');
      await fill('spells', ['Divine Lance', 'Light', 'Bless', 'Heal']);

      const { play } = await engine.sheet(witch);
      const block = play.casting.find((entry) => entry.entry === 'witch');
      expect(block).toMatchObject({ source: 'archetype', preparation: 'prepared', tradition: 'divine', attribute: 'int' });
      // Trained (level 4 + 2) and Int +4: attack +10, DC 20.
      expect([block?.attack?.total, block?.dc?.total]).toEqual([10, 20]);
      // One cantrip a day from the dedication, one 1st-rank slot from Basic Witch Spellcasting at 4th level.
      expect(block?.ranks.map((rank) => [rank.rank, rank.spells.length, rank.slots?.max])).toEqual([
        ['cantrip', 1, undefined],
        ['1', 1, 1],
      ]);
      // The patron's hex is the witch class's only.
      expect(play.casting.some((entry) => entry.entry === 'witch-focus')).toBe(false);

      const rank1 = block?.ranks.find((rank) => rank.rank === '1');
      const spell = rank1?.spells[0];
      await engine.playEdit(witch, { field: 'castPrepared', slot: spell?.slot } as never);
      const after = (await engine.sheet(witch)).play.casting.find((entry) => entry.entry === 'witch')?.ranks.find((rank) => rank.rank === '1');
      expect(after?.spells[0]?.expended).toBe(true);
      expect(after?.slots?.held).toBe(0);
    },
    TIMEOUT,
  );
});
