/**
 * The builder's engine API end to end, as the creation wizard and level-up page use it: the campaign homebrew loaded
 * from its YAML sources, a gnome wizard built slot by slot from what `options` offers, levelled to 5, given the HB-2
 * feat and spell, the HB-3 slime invested and its mode switched, with the sheet checked after each step.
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
/** The campaign's profile, which allows its homebrew, and one with the books alone. */
const CAMPAIGN = { ...newProfile('campaign', 'Our campaign', DEFAULT_BOOKS), homebrew: ['our-campaign'] };
const PLAIN = newProfile('plain', 'Books only', DEFAULT_BOOKS);
const PROFILES = { profiles: [CAMPAIGN, PLAIN], defaultProfile: 'campaign' };
/** A scholar wizard's skills; Deception stays untrained, for the HB-3 slime to train. */
const SKILLS = ['Arcana', 'Crafting', 'Society', 'Occultism', 'Medicine', 'Nature', 'Religion', 'Diplomacy', 'Athletics', 'Stealth'];

function slot(build: BuildView, predicate: (slot: BuildView['slots'][number]) => boolean): BuildView['slots'][number] {
  const found = build.slots.find(predicate);

  if (found === undefined) {
    throw new Error(`no such slot in ${build.slots.map((each) => `${each.key}=${each.label}`).join(', ')}`);
  }

  return found;
}

/** Picks the option labelled `label` in the slot `key`, as the UI does: from what `options` offers. */
async function pick(key: string, label: string): Promise<void> {
  const started = performance.now();
  const options = await engine.options(id, key);
  const option = options.find((each) => each.label === label);

  if (option === undefined || !option.available) {
    throw new Error(`${key} does not offer ${label}: ${options.map((each) => `${each.label}${each.available ? '' : ` (${each.note})`}`).slice(0, 30).join(', ')}`);
  }

  const listed = performance.now();
  await engine.edit(id, { field: 'selectSlot', slot: key, selection: option.value } as never);
  const edited = performance.now();
  await engine.build(id);
  if (process.env['TIMINGS'] !== undefined) console.log(`${key}: options ${Math.round(listed - started)} ms, edit ${Math.round(edited - listed)} ms, build ${Math.round(performance.now() - edited)} ms`);
}

async function fillOpen(build: BuildView, group: string, preferred: ReadonlyArray<string> = []): Promise<void> {
  for (const each of build.slots.filter((candidate) => candidate.group === group && candidate.status === 'open' && candidate.level <= build.level)) {
    const options = (await engine.options(id, each.key)).filter((option) => option.available);
    const choice = options.find((option) => preferred.includes(option.label)) ?? options[0];

    if (choice !== undefined) {
      await engine.edit(id, { field: 'selectSlot', slot: each.key, selection: choice.value } as never);
    }
  }
}

beforeAll(async () => {
  const configured = await engine.configure({ ...PROFILES, homebrew: [await exampleSource()] });

  expect(configured.homebrew.map((pack) => [pack.id, pack.ok, pack.problems])).toEqual([['our-campaign', true, []]]);
}, TIMEOUT);

describe('homebrew sources in the library', () => {
  test(
    'a broken source is reported by file, entry and path; the others still load',
    async () => {
      const good = await exampleSource();
      const broken: HomebrewItem = {
        kind: 'source',
        directory: 'broken',
        files: [
          { name: 'pack.yaml', text: 'id: broken\ntitle: Broken\n' },
          { name: 'feat.yaml', text: '- name: Bad Feat\n  level: 1\n  rules:\n    - bonus: 1\n      to: [perception]\n' },
        ],
      };
      const result = await engine.configure({ ...PROFILES, homebrew: [good, broken] });

      expect(result.homebrew.map((pack) => [pack.id, pack.ok])).toEqual([
        ['our-campaign', true],
        ['broken', false],
      ]);
      expect(result.homebrew[1]?.problems[0]).toMatchObject({ file: 'homebrew/broken/feat.yaml', entry: 'Bad Feat', path: 'rules.0.type' });
      expect(result.issues.some((issue) => issue.source === 'homebrew/broken/feat.yaml')).toBe(true);

      // A YAML syntax error names the file.
      const syntax = await engine.configure({
        ...PROFILES,
        homebrew: [{ kind: 'source', directory: 'oops', files: [{ name: 'pack.yaml', text: 'id: [oops' }] }],
      });
      expect(syntax.homebrew[0]?.problems[0]?.file).toBe('homebrew/oops/pack.yaml');

      await engine.configure({ ...PROFILES, homebrew: [good] });
    },
    TIMEOUT,
  );
});

describe('creating a gnome wizard and levelling it to 5 with the campaign homebrew', () => {
  test(
    'a draft starts empty, at full Hit Points, with the creation slots open',
    async () => {
      const draft = await engine.createDraft('Fizzwidget');
      id = draft.summary.id;
      const build = await engine.build(id);

      expect(build.level).toBe(1);
      expect(slot(build, (each) => each.key === 'ancestry').status).toBe('open');
      expect(build.homebrew.available.map((pack) => pack.id)).toEqual(['our-campaign']);

      expect(build.profile).toMatchObject({ id: 'campaign', name: 'Our campaign', issues: [] });
      await pick('ancestry', 'Gnome');
      const detail = await engine.detail(id, (await engine.options(id, 'ancestry')).find((option) => option.label === 'Gnome')?.value ?? '');
      expect(detail?.facts.find((fact) => fact.label === 'Hit Points')?.value).toBe('8');
      // The ancestry's own text comes through with its facts (it was dropped before the pack kept descriptions).
      expect(detail?.description.length).toBeGreaterThan(0);
    },
    TIMEOUT,
  );

  test(
    'heritage, background, class with its subclass choices, boosts, skills, feats and spells',
    async () => {
      await pick('heritage', 'Chameleon Gnome');
      await pick('background', 'Scholar');
      await pick('class', 'Wizard');

      let build = await engine.build(id);
      const school = slot(build, (each) => each.group === 'class' && each.label === 'Arcane School');
      await pick(school.key, 'School of Battle Magic');
      await fillOpen(await engine.build(id), 'class');
      await fillOpen(await engine.build(id), 'background', ['arcana']);

      await fillOpen(await engine.build(id), 'attributes', ['Dexterity', 'Intelligence', 'Constitution', 'Wisdom']);

      // A skill slot lists the sixteen skills before the hundred-odd Lores, so the first options are skills, not
      // Absalom, Academia and Accounting Lore.
      const training = slot(await engine.build(id), (each) => each.group === 'skills' && each.status === 'open');
      const offered = await engine.options(id, training.key);
      const firstLore = offered.findIndex((option) => option.label.endsWith(' Lore'));
      expect(offered[0]?.label).toBe('Acrobatics');
      expect(firstLore).toBeGreaterThan(10);
      expect(offered.slice(firstLore).every((option) => /(?:^| )Lore$/u.test(option.label))).toBe(true);
      expect(offered[firstLore]?.label).toBe('Absalom Lore');

      await fillOpen(await engine.build(id), 'skills', SKILLS);
      const lores = (await engine.sheet(id)).view.skills.filter((skill) => skill.key.startsWith('skill:lore:') && skill.rank !== 'untrained');
      // The scholar's Academia Lore only: the open skill slots trained skills.
      expect(lores.map((skill) => skill.key)).toEqual(['skill:lore:academia']);

      build = await engine.build(id);
      const ancestryFeat = slot(build, (each) => each.label === 'Gnome feat' && each.level === 1);
      const feats = await engine.options(id, ancestryFeat.key);
      expect(feats.find((option) => option.label === 'Spark of the First World')).toMatchObject({ available: true, homebrew: true, source: 'Our Campaign Homebrew' });
      await pick(ancestryFeat.key, 'Spark of the First World');
      await fillOpen(await engine.build(id), 'feats');
      await fillOpen(await engine.build(id), 'spells');

      build = await engine.build(id);
      expect(build.invalid).toBe(0);
      expect(build.slots.filter((each) => each.status === 'open' && each.level <= 1).map((each) => each.label)).toEqual([]);

      const sheet = await engine.sheet(id);
      expect(sheet.view.issues).toEqual([]);
      expect(sheet.view.className).toBe('Wizard');
      expect(sheet.hitPoints.current).toBe(sheet.hitPoints.max);
      expect(sheet.view.spellcasting.map((entry) => entry.key).toSorted()).toEqual(['spark-first-world', 'wizard', 'wizard-focus']);
    },
    TIMEOUT,
  );

  test(
    'starting equipment from a 15 gp budget',
    async () => {
      await engine.edit(id, { field: 'setCoins', coins: { pp: 0, gp: 15, sp: 0, cp: 0 } } as never);
      const { items } = await engine.shop(id, 'staff', 0);
      const staff = items.find((item) => item.name === 'Staff');

      expect(staff?.priceText).toBeDefined();
      await engine.edit(id, { field: 'buyItem', item: staff?.id ?? '', quantity: 1 } as never);

      const sheet = await engine.sheet(id);
      expect(sheet.inventory.items.map((item) => item.name)).toEqual(['Staff']);
      expect(sheet.inventory.coins.value).toBe(1500 - (staff?.price ?? 0));
      expect(sheet.inventory.bulk.carried).toBe('1');

      // Refused edits come back with the engine's reason.
      const rope = (await engine.shop(id, 'rope', 0)).items.find((item) => item.name === 'Rope');
      await expect(engine.edit(id, { field: 'buyItem', item: rope?.id ?? '', quantity: 100 } as never)).rejects.toThrow();
    },
    TIMEOUT,
  );

  test(
    'levelling to 5 opens the new slots; the HB-2 feat and spell; the HB-3 slime and its modes',
    async () => {
      await engine.edit(id, { field: 'level', value: 5 } as never);
      let build = await engine.build(id);
      expect(build.open).toBeGreaterThan(0);
      expect(build.slots.filter((each) => each.label === 'Free boost' && each.level === 5)).toHaveLength(4);

      const feat5 = slot(build, (each) => each.label === 'Gnome feat' && each.level === 5);
      await pick(feat5.key, 'Frostbreath Lineage');

      build = await engine.build(id);
      const rank1 = slot(build, (each) => each.key === 'prepared:wizard:1:0');
      await pick(rank1.key, 'Breathe Frost');

      for (const group of ['attributes', 'skills', 'feats', 'class', 'spells']) {
        await fillOpen(await engine.build(id), group, SKILLS);
      }

      build = await engine.build(id);
      expect(build.invalid).toBe(0);

      let sheet = await engine.sheet(id);
      expect(sheet.spells.find((list) => list.entry === 'Wizard')?.spells.find((spell) => spell.slot === 'prepared:wizard:1:0')?.name).toBe('Breathe Frost');

      const { items } = await engine.shop(id, 'gloam', undefined);
      await engine.edit(id, { field: 'giftItem', item: items[0]?.id ?? '', quantity: 1 } as never);
      sheet = await engine.sheet(id);
      const slime = sheet.inventory.items.find((item) => item.name === 'Gloam (Pet Slime)');
      expect(slime).toMatchObject({ investable: true, invested: false, homebrew: true });
      const deceptionBefore = sheet.view.skills.find((skill) => skill.key === 'skill:deception');

      await engine.edit(id, { field: 'carryItem', id: slime?.id ?? '', carry: { state: 'worn' } } as never);
      await engine.edit(id, { field: 'investItem', id: slime?.id ?? '', invested: true } as never);
      sheet = await engine.sheet(id);
      expect(sheet.inventory.invested).toEqual({ count: 1, max: 10 });
      const mode = sheet.toggles.find((toggle) => toggle.label === 'Gloam: daily mode');
      expect(mode).toMatchObject({ on: true, suboption: 'mirror', fromItem: true });
      expect(mode?.suboptions.map((option) => option.label)).toEqual(['Mirror Skin', 'Sticky Skin']);
      // Its name opens the rules text of the item that has it.
      expect(mode?.entryName).toBe('Gloam (Pet Slime)');
      expect((await engine.detail(id, mode?.entry ?? ''))?.name).toBe('Gloam (Pet Slime)');
      const mirror = sheet.view.skills.find((skill) => skill.key === 'skill:deception');
      expect(mirror?.rank).toBe('trained');
      expect(mirror?.total).toBe((deceptionBefore?.total ?? 0) + 2 + 5);

      await engine.playEdit(id, { field: 'setToggle', toggle: mode?.key ?? '', state: { on: true, suboption: 'sticky' } } as never);
      sheet = await engine.sheet(id);
      expect(sheet.view.skills.find((skill) => skill.key === 'skill:deception')?.total).toBe(deceptionBefore?.total);
      expect(sheet.view.saves.find((save) => save.key === 'save:reflex')?.conditional.map((line) => line.label)).toContain(
        'Gloam (Sticky Skin) against being grabbed or restrained',
      );
    },
    TIMEOUT,
  );

  test(
    'the file keeps everything, and an earlier edit flags the picks that no longer hold',
    async () => {
      const text = await engine.fileText(id);
      const file = JSON.parse(text) as { character: { packs: Array<string> } };
      expect(file.character.packs).toEqual(['our-campaign']);

      // A profile without the homebrew leaves its picks, flagged as needing re-selection, and still worked out.
      await engine.setProfile(id, 'plain');
      let build = await engine.build(id);
      expect(build.invalid).toBeGreaterThan(0);
      expect(build.slots.find((each) => each.status === 'invalid')?.reason).toBe(`From Our Campaign Homebrew, which the profile "Books only" doesn't allow`);
      expect(build.profile.issues.some((issue) => issue.startsWith('Frostbreath Lineage comes from Our Campaign Homebrew'))).toBe(true);
      // Its options are offered as not available, with the reason.
      const feat = build.slots.find((each) => each.status === 'invalid' && each.selectionName === 'Frostbreath Lineage');
      const options = await engine.options(id, feat?.key ?? '');
      expect(options.find((option) => option.label === 'Frostbreath Lineage')).toMatchObject({ available: false, note: `From Our Campaign Homebrew, which the profile "Books only" doesn't allow` });

      // Reloading the saved text puts it back.
      await engine.reload(id, text);
      build = await engine.build(id);
      expect(build.invalid).toBe(0);
      expect(build.homebrew.enabled).toEqual(['our-campaign']);

      const copy = await engine.duplicate(id, 'Fizzwidget (copy)');
      expect(copy.summary.name).toBe('Fizzwidget (copy)');
      expect(copy.summary.level).toBe(5);
      expect((await engine.sheet(copy.summary.id)).inventory.invested.count).toBe(1);
    },
    TIMEOUT,
  );
});
