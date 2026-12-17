/**
 * Writes the character the play-mode end-to-end test imports: a level-1 Gnome Wizard (School of Battle Magic) using
 * the shipped sample homebrew, wearing and investing the HB-3 "Gloam" slime. Made through the engine's builder API,
 * as the creation wizard makes one. Usage: `bun e2e/make-play-fixture.ts <out.json>`
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { DEFAULT_BOOKS } from '../src/engine/content-index';
import { DesktopEngine } from '../src/engine/desktop-engine';
import { newProfile } from '../src/engine/profile';
import { catalogFetcher } from '../src/engine/testing/catalog-fetcher';

const out = process.argv[2] ?? 'play-wizard.json';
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

const id = (await engine.createDraft('Tilly Brightwhistle')).summary.id;

async function pick(key: string, label: string): Promise<void> {
  const option = (await engine.options(id, key)).find((each) => each.label === label);

  if (option === undefined || !option.available) {
    throw new Error(`${key} does not offer ${label}`);
  }

  await engine.edit(id, { field: 'selectSlot', slot: key, selection: option.value } as never);
}

async function fillOpen(group: string, preferred: ReadonlyArray<string> = []): Promise<void> {
  const build = await engine.build(id);

  const taken = new Set<string>();

  for (const each of build.slots.filter((candidate) => candidate.group === group && candidate.status === 'open' && candidate.level <= build.level)) {
    // Different spells in each slot, so the play view shows a few to cast.
    const options = (await engine.options(id, each.key)).filter((option) => option.available && (group !== 'spells' || !taken.has(option.value)));
    const choice = options.find((option) => preferred.includes(option.label)) ?? options[0];

    if (choice !== undefined) {
      taken.add(choice.value);
    }

    if (choice !== undefined) {
      await engine.edit(id, { field: 'selectSlot', slot: each.key, selection: choice.value } as never);
    }
  }
}

await pick('ancestry', 'Gnome');
await pick('heritage', 'Chameleon Gnome');
await pick('background', 'Scholar');
await pick('class', 'Wizard');
await pick((await engine.build(id)).slots.find((each) => each.label === 'Arcane School')?.key ?? '', 'School of Battle Magic');

for (const group of ['class', 'background', 'attributes', 'skills', 'feats', 'spells']) {
  await fillOpen(group, ['Dexterity', 'Intelligence', 'Constitution', 'Wisdom', 'Arcana', 'Crafting', 'Society', 'Occultism']);
}

const { items } = await engine.shop(id, 'gloam', undefined);
await engine.edit(id, { field: 'giftItem', item: items[0]?.id ?? '', quantity: 1 } as never);
const slime = (await engine.sheet(id)).inventory.items.find((item) => item.name === 'Gloam (Pet Slime)');

if (slime === undefined) {
  throw new Error('The slime was not added');
}

await engine.edit(id, { field: 'carryItem', id: slime.id, carry: { state: 'worn' } } as never);
await engine.edit(id, { field: 'investItem', id: slime.id, invested: true } as never);
await writeFile(out, await engine.fileText(id));
console.log(`Wrote ${out}`);
