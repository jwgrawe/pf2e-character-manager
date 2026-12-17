/**
 * Writes the character the spellcasting end-to-end test imports: a level-5 Gnome Wizard (School of Battle Magic) with
 * the HB-2 Frostbreath Lineage feat (the homebrew Breathe Frost on the wizard's list), an archetype's spellcasting from
 * a dedication taken at level 2, a familiar kept as a named entry, and a few items to move to a storage location. Made
 * through the engine's builder API. Usage: `bun e2e/make-spells-fixture.ts <out.json>`
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { DEFAULT_BOOKS } from '../src/engine/content-index';
import { DesktopEngine } from '../src/engine/desktop-engine';
import { newProfile } from '../src/engine/profile';
import { catalogFetcher } from '../src/engine/testing/catalog-fetcher';

const out = process.argv[2] ?? 'spells-wizard.json';
const examples = path.join(import.meta.dir, '../../../content/homebrew-examples/our-campaign');
const names = (await readdir(examples)).filter((name) => name.endsWith('.yaml'));
const engine = new DesktopEngine(catalogFetcher);
await engine.configure({
  profiles: [{ ...newProfile('default', 'Default', DEFAULT_BOOKS), homebrew: ['our-campaign'] }],
  defaultProfile: 'default',
  homebrew: [
    {
      kind: 'source',
      directory: 'our-campaign',
      files: await Promise.all(names.map(async (name) => ({ name, text: await readFile(path.join(examples, name), 'utf8') }))),
    },
  ],
});

const id = (await engine.createDraft('Wren Quillfeather')).summary.id;

async function pick(key: string, label: string): Promise<boolean> {
  const option = (await engine.options(id, key)).find((each) => each.label === label);

  if (option === undefined || !option.available) {
    return false;
  }

  await engine.edit(id, { field: 'selectSlot', slot: key, selection: option.value } as never);

  return true;
}

async function must(key: string, label: string): Promise<void> {
  if (!(await pick(key, label))) {
    throw new Error(`${key} does not offer ${label}`);
  }
}

async function fillOpen(group: string, preferred: ReadonlyArray<string> = []): Promise<void> {
  const build = await engine.build(id);
  const taken = new Set<string>();

  for (const each of build.slots.filter((candidate) => candidate.group === group && candidate.status === 'open' && candidate.level <= build.level)) {
    const options = (await engine.options(id, each.key)).filter((option) => option.available && (group !== 'spells' || !taken.has(option.value)));
    const choice = options.find((option) => preferred.includes(option.label)) ?? options[0];

    if (choice !== undefined) {
      taken.add(choice.value);
      await engine.edit(id, { field: 'selectSlot', slot: each.key, selection: choice.value } as never);
    }
  }
}

const PREFERRED = ['Intelligence', 'Dexterity', 'Constitution', 'Wisdom', 'Arcana', 'Crafting', 'Society', 'Occultism', 'Force Barrage', 'Mystic Armor', 'Grease', 'Light', 'Detect Magic', 'Shield'];

await must('ancestry', 'Gnome');
await must('heritage', 'Chameleon Gnome');
await must('background', 'Scholar');
await must('class', 'Wizard');
await must((await engine.build(id)).slots.find((each) => each.label === 'Arcane School')?.key ?? '', 'School of Battle Magic');

for (const group of ['class', 'background', 'attributes', 'skills', 'feats']) {
  await fillOpen(group, PREFERRED);
}

await engine.edit(id, { field: 'level', value: 5 } as never);

for (const group of ['attributes', 'skills', 'class']) {
  await fillOpen(group, PREFERRED);
}

// An archetype's spellcasting: a dedication in the level-2 class feat slot.
const classFeat2 = (await engine.build(id)).slots.find((each) => each.group === 'feats' && each.level === 2 && /class feat|wizard feat/iu.test(each.label));
let dedication: string | undefined;

for (const name of ['Witch Dedication', 'Cleric Dedication', 'Druid Dedication', 'Sorcerer Dedication', 'Bard Dedication']) {
  if (classFeat2 !== undefined && (await pick(classFeat2.key, name))) {
    dedication = name;
    break;
  }
}

const feat5 = (await engine.build(id)).slots.find((each) => each.label === 'Gnome feat' && each.level === 5);
await must(feat5?.key ?? '', 'Frostbreath Lineage');

for (const group of ['feats', 'class', 'spells']) {
  await fillOpen(group, PREFERRED);
}

const rank1 = (await engine.build(id)).slots.find((each) => each.key === 'prepared:wizard:1:1');
await pick(rank1?.key ?? '', 'Breathe Frost');

for (const [name, quantity] of [['Torch', 10], ['Rope', 1], ['Backpack', 1], ['Healing Potion (Minor)', 2]] as const) {
  const { items } = await engine.shop(id, name, undefined);
  const item = items.find((each) => each.name === name);

  if (item !== undefined) {
    await engine.edit(id, { field: 'giftItem', item: item.id, quantity } as never);
  }
}

await engine.edit(id, { field: 'setCoins', coins: { pp: 0, gp: 40, sp: 6, cp: 0 } } as never);
await engine.setCustomEntries(id, [{ id: 'pip', kind: 'familiar', name: 'Pip', text: 'A toad familiar: amphibious, darkvision.', traits: ['animal'] }]);

const build = await engine.build(id);
console.log(`dedication: ${dedication ?? 'none offered'}; open ${build.open}, invalid ${build.invalid}`);
await writeFile(out, await engine.fileText(id));
console.log(`Wrote ${out}`);
