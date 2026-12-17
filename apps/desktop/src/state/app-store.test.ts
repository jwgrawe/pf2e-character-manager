/**
 * The store's flows against the real engine (called in-process instead of through the worker) and the in-memory
 * library: when files are written, unsaved build edits and Discard, rename / duplicate / delete with history, homebrew
 * reload and the sample import, and the embedded-homebrew offer on import.
 */
import { beforeAll, describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ContentRegistry } from '@pioneer/rules/rule-elements';

import { DEFAULT_BOOKS } from '../engine/content-index';
import { DesktopEngine } from '../engine/desktop-engine';
import type { EngineClient } from '../engine/engine-client';
import type { EngineMethod } from '../engine/engine-protocol';
import { compileSourceDirectory } from '../engine/homebrew-sources';
import { catalogFetcher } from '../engine/testing/catalog-fetcher';
import { MemoryLibrary, MemoryStorage } from '../storage/memory-storage';
import { engineClient, initApp, PLAY_SAVE_DELAY_MS, useApp } from './app-store';
import type { SampleHomebrew } from './app-store';

const TIMEOUT = 120_000;
const EXAMPLES = join(import.meta.dir, '../../../../content/homebrew-examples/our-campaign');

/** The worker's dispatch, in-process; results go through a JSON round trip as structured clone would copy them. */
function inProcess(engine: DesktopEngine): EngineClient {
  const client = {
    async call(method: EngineMethod, ...args: Array<unknown>): Promise<unknown> {
      const target = engine[method] as (...parameters: Array<unknown>) => Promise<unknown>;
      const result = await target.apply(engine, args);

      return result === undefined ? undefined : JSON.parse(JSON.stringify(result));
    },
  };

  // SAFETY: the same `call` surface as EngineClient (its private worker fields are not used by the store).
  return client as unknown as EngineClient;
}

function sample(): SampleHomebrew {
  const files = readdirSync(EXAMPLES)
    .filter((name) => name.endsWith('.yaml'))
    .map((name) => ({ name, text: readFileSync(join(EXAMPLES, name), 'utf8') }));

  return { directory: 'our-campaign', files };
}

function fileOf(id: string): string {
  const fileName = useApp.getState().characters.find((character) => character.summary.id === id)?.fileName;

  if (fileName === undefined) {
    throw new Error(`${id} is not in the library`);
  }

  return fileName;
}

async function fileText(library: MemoryLibrary, id: string): Promise<string | undefined> {
  const fileName = fileOf(id);

  return (await library.listCharacters()).find((file) => file.fileName === fileName)?.text;
}

describe('app store', () => {
  const library = new MemoryLibrary('test library');
  let ezren = '';

  beforeAll(async () => {
    initApp(new MemoryStorage(library), inProcess(new DesktopEngine(catalogFetcher)));
    await library.writeSettings(JSON.stringify({ books: [...DEFAULT_BOOKS] }));
    await useApp.getState().start();
  }, TIMEOUT);

  test('opens the library, upgrading a version 1 library.json to a default profile', async () => {
    expect(useApp.getState().phase).toBe('ready');
    expect(useApp.getState().characters).toEqual([]);
    expect(JSON.parse((await library.readSettings()) ?? '{}')).toMatchObject({
      version: 2,
      defaultProfile: 'default',
      profiles: [{ id: 'default', name: 'Default', books: [...DEFAULT_BOOKS], homebrew: [], legacyContent: false, locked: false }],
    });
  });

  test(
    'the wizard works on a draft that is written only when it finishes, at full Hit Points',
    async () => {
      await useApp.getState().startWizard();
      const draft = useApp.getState().draft;
      expect(draft).toBeDefined();
      expect(useApp.getState().route).toEqual({ name: 'create', id: draft?.id ?? '' });
      const id = draft?.id ?? '';

      const options = await inProcessOptions(id, 'ancestry');
      const gnome = options.find((option) => option.label === 'Gnome');
      await useApp.getState().edit(id, { field: 'selectSlot', slot: 'ancestry', selection: gnome?.value ?? '' } as never);
      await useApp.getState().edit(id, { field: 'name', value: 'Draft Gnome' } as never);
      // A voluntary flaw: optional, never on an attribute the ancestry flaws already (Strength, for a gnome).
      await expect(useApp.getState().edit(id, { field: 'selectSlot', slot: 'flaw:1:ancestry:0', selection: 'str' } as never)).rejects.toThrow();
      await useApp.getState().edit(id, { field: 'selectSlot', slot: 'flaw:1:ancestry:0', selection: 'wis' } as never);
      await useApp.getState().loadSheet(id);
      const attributes = useApp.getState().sheets[id]?.result?.view.attributes ?? [];
      expect(attributes.find((attribute) => attribute.key.endsWith('wis'))?.total).toBe(-1);
      expect(useApp.getState().builds[id]?.view?.slots.find((slot) => slot.key === 'flaw:1:ancestry:0')).toMatchObject({ status: 'filled', selection: 'wis' });
      expect(useApp.getState().draft?.ancestry).toBe('Gnome');
      expect(library.log).toEqual([]);
      expect(useApp.getState().builds[id]?.view?.slots.find((slot) => slot.key === 'ancestry')?.status).toBe('filled');

      await useApp.getState().finishWizard();
      expect(useApp.getState().draft).toBeUndefined();
      expect(library.log).toEqual(['save characters/draft-gnome.json']);
      expect(useApp.getState().route).toEqual({ name: 'sheet', id });

      await useApp.getState().loadSheet(id);
      const hp = useApp.getState().sheets[id]?.result?.hitPoints;
      expect(hp?.current).toBe(hp?.max);
    },
    TIMEOUT,
  );

  test(
    'a cancelled wizard leaves nothing behind',
    async () => {
      await useApp.getState().startWizard();
      const id = useApp.getState().draft?.id ?? '';
      await useApp.getState().cancelWizard();

      expect(useApp.getState().draft).toBeUndefined();
      expect(useApp.getState().builds[id]).toBeUndefined();
      expect(useApp.getState().characters.map((character) => character.summary.name)).toEqual(['Draft Gnome']);
    },
    TIMEOUT,
  );

  test(
    'build edits stay unsaved until Save; Discard reads the saved file back',
    async () => {
      ezren = await useApp.getState().createCharacter({ name: 'Ezren', role: 'spellcaster', seed: 7 });
      const saved = await fileText(library, ezren);
      library.log.length = 0;

      await useApp.getState().edit(ezren, { field: 'level', value: 2 } as never);
      expect(useApp.getState().unsaved[ezren]).toBe(true);
      expect(await fileText(library, ezren)).toBe(saved);
      expect(useApp.getState().characters.find((character) => character.summary.id === ezren)?.summary.level).toBe(2);

      await useApp.getState().revertCharacter(ezren);
      expect(useApp.getState().unsaved[ezren]).toBe(false);
      expect(useApp.getState().characters.find((character) => character.summary.id === ezren)?.summary.level).toBe(1);
      expect(library.log).toEqual([]);

      await useApp.getState().edit(ezren, { field: 'level', value: 3 } as never);
      await useApp.getState().saveCharacter(ezren);
      expect(useApp.getState().unsaved[ezren]).toBe(false);
      expect(JSON.parse((await fileText(library, ezren)) ?? '{}').character.level).toBe(3);
      // The version it replaced is kept.
      expect(await library.historyOf('ezren.json')).toHaveLength(1);
      expect(library.historyText('ezren.json', 0)).toBe(saved);
    },
    TIMEOUT,
  );

  test(
    'sheet edits are saved at once; a refused edit writes nothing and says why',
    async () => {
      library.log.length = 0;
      await useApp.getState().edit(ezren, { field: 'setCoins', coins: { pp: 0, gp: 1, sp: 0, cp: 0 } } as never, { save: true });
      expect(library.log).toEqual(['save characters/ezren.json']);
      expect(useApp.getState().sheets[ezren]?.result?.inventory.coins.gp).toBe(1);

      const before = await fileText(library, ezren);
      const shop = await inProcessShop(ezren, 'rope');
      const rope = shop.find((item) => item.name === 'Rope');
      await expect(useApp.getState().edit(ezren, { field: 'buyItem', item: rope?.id ?? '', quantity: 50 } as never, { save: true })).rejects.toThrow();
      expect(await fileText(library, ezren)).toBe(before);
      expect(library.log).toEqual(['save characters/ezren.json']);
    },
    TIMEOUT,
  );

  test(
    'play edits are saved shortly after the last one, without a history version each; flush writes at once',
    async () => {
      library.log.length = 0;
      const versions = (await library.historyOf('ezren.json')).length;

      await useApp.getState().playEdit(ezren, { field: 'spendResource', resource: 'hero-points', amount: 1 } as never);
      await useApp.getState().damage(ezren, { amount: 2 });
      await useApp.getState().playEdit(ezren, { field: 'heal', amount: 1 } as never);
      expect(useApp.getState().playSaves[ezren]?.status).toBe('pending');
      expect(library.log).toEqual([]);

      await Bun.sleep(PLAY_SAVE_DELAY_MS + 300);
      await useApp.getState().flushSaves();
      expect(library.log).toEqual(['save characters/ezren.json']);
      expect(useApp.getState().playSaves[ezren]?.status).toBe('saved');
      const file = JSON.parse((await fileText(library, ezren)) ?? '{}');
      expect(file.character.play.hp.damage).toBe(1);
      // The first play save after the build save keeps no version: it is within the interval of the last one.
      expect((await library.historyOf('ezren.json')).length).toBeLessThanOrEqual(versions + 1);

      await useApp.getState().undoPlay(ezren);
      await useApp.getState().flushSaves();
      expect(JSON.parse((await fileText(library, ezren)) ?? '{}').character.play.hp.damage).toBe(2);
      expect(useApp.getState().sheets[ezren]?.result?.log.canRedo).toBe(true);
    },
    TIMEOUT,
  );

  test(
    'an earlier version can be put back; the current text is kept in the history first',
    async () => {
      const history = await useApp.getState().historyOf(ezren);
      const oldest = history[0] ?? '';
      const before = await fileText(library, ezren);
      const oldText = await library.readHistory('ezren.json', oldest);

      await useApp.getState().restoreVersion(ezren, oldest);
      expect(await fileText(library, ezren)).toBe(oldText);
      expect(useApp.getState().characters.find((character) => character.summary.id === ezren)?.summary.level).toBe(JSON.parse(oldText).character.level);
      const after = await useApp.getState().historyOf(ezren);
      expect(library.historyText('ezren.json', after.length - 1)).toBe(before);

      // Put the newest back for the tests that follow.
      await useApp.getState().restoreVersion(ezren, after.at(-1) ?? '');
      expect(await fileText(library, ezren)).toBe(before);
    },
    TIMEOUT,
  );

  test(
    'rename moves the file and its history; duplicate adds a copy; delete removes it and keeps a last version',
    async () => {
      await useApp.getState().renameCharacter(ezren, 'Ezren the Wise');
      expect(fileOf(ezren)).toBe('ezren-the-wise.json');
      expect(useApp.getState().characters.find((character) => character.summary.id === ezren)?.summary.name).toBe('Ezren the Wise');
      expect(await library.historyOf('ezren-the-wise.json')).not.toHaveLength(0);
      expect(await library.historyOf('ezren.json')).toHaveLength(0);
      expect(JSON.parse((await fileText(library, ezren)) ?? '{}').character.name).toBe('Ezren the Wise');

      const copy = await useApp.getState().duplicateCharacter(ezren);
      expect(copy).not.toBe(ezren);
      expect(fileOf(copy)).toBe('ezren-the-wise-copy.json');

      await useApp.getState().deleteCharacter(copy);
      expect(useApp.getState().characters.some((character) => character.summary.id === copy)).toBe(false);
      expect((await library.listCharacters()).map((file) => file.fileName)).not.toContain('ezren-the-wise-copy.json');
      expect(await library.historyOf('ezren-the-wise-copy.json')).toHaveLength(1);
    },
    TIMEOUT,
  );

  test(
    'the sample homebrew imports, compiles and can be enabled per character; Reload picks up edits and their problems',
    async () => {
      await useApp.getState().importSampleHomebrew(sample());
      const status = useApp.getState().homebrew.find((each) => each.id === 'our-campaign');
      expect(status).toMatchObject({ ok: true, form: 'source', title: 'Our Campaign Homebrew' });

      useApp.getState().openBuild(ezren);
      const [profile] = useApp.getState().settings.profiles;
      await useApp.getState().saveProfile({ ...(profile ?? (undefined as never)), homebrew: ['our-campaign'] });
      expect(JSON.parse((await library.readSettings()) ?? '{}').profiles[0].homebrew).toEqual(['our-campaign']);
      expect(useApp.getState().characters.find((character) => character.summary.id === ezren)?.summary.homebrew).toEqual(['our-campaign']);
      await useApp.getState().saveCharacter(ezren);
      const file = JSON.parse((await fileText(library, ezren)) ?? '{}');
      expect(file.character.packs).toEqual(['our-campaign']);
      expect(file.manager).toMatchObject({ schemaVersion: 1, profile: 'default' });

      // A broken edit to a source file: the pack no longer loads, and the problem names file › entry › path.
      library.editHomebrewSource('our-campaign', 'feat.yaml', 'feats:\n  - name: Bad Feat\n    level: 1\n    rules:\n      - type: NotARule\n');
      await useApp.getState().reloadHomebrew();
      const broken = useApp.getState().homebrew.find((each) => each.location.includes('our-campaign'));
      expect(broken?.ok).toBe(false);
      expect(broken?.problems.some((problem) => problem.file.endsWith('feat.yaml'))).toBe(true);
      expect(useApp.getState().issues.length).toBeGreaterThan(0);
    },
    TIMEOUT,
  );

  test(
    'an imported file carrying homebrew the library lacks offers to save it into homebrew/',
    async () => {
      const compiled = compileSourceDirectory(
        'friends-brew',
        [
          { name: 'pack.yaml', text: 'id: friends-brew\ntitle: Friends Brew\npublisher: A friend\n' },
          { name: 'feat.yaml', text: '- name: Lucky Charm\n  level: 1\n  traits: [general]\n  description: A small charm.\n  data:\n    category: general\n' },
        ],
        new ContentRegistry(),
      );
      expect(compiled.status.problems).toEqual([]);
      const pack = compiled.pack;
      expect(pack?.otherEntries).toHaveLength(1);
      const file = JSON.parse((await fileText(library, ezren)) ?? '{}');
      const text = JSON.stringify({ ...file, homebrew: [{ pack: pack?.manifest, entries: pack?.otherEntries }] });

      const imported = await useApp.getState().importCharacter(text);
      expect(imported.embedded.map((offer) => offer.id)).toEqual(['friends-brew']);
      expect(imported.warnings.some((warning) => warning.includes('Friends Brew'))).toBe(true);

      const [offer] = imported.embedded;
      await useApp.getState().saveEmbeddedHomebrew(offer ?? (undefined as never));
      expect(library.log).toContain('save homebrew/friends-brew.json');
      expect(useApp.getState().homebrew.find((each) => each.id === 'friends-brew')).toMatchObject({ ok: true, form: 'pack', entries: 1 });
      // Saving it twice is refused, never silently overwritten.
      await expect(useApp.getState().saveEmbeddedHomebrew(offer ?? (undefined as never))).rejects.toThrow('already exists');
    },
    TIMEOUT,
  );
});

// Read-only engine queries the pages make through `engineClient()`.
async function inProcessOptions(id: string, slot: string): Promise<ReadonlyArray<{ value: string; label: string }>> {
  return engineClient().call('options', id, slot);
}

async function inProcessShop(id: string, query: string): Promise<ReadonlyArray<{ id: string; name: string }>> {
  return (await engineClient().call('shop', id, query, undefined)).items;
}
