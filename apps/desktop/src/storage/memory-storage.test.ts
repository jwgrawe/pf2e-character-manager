import { describe, expect, test } from 'bun:test';

import { MemoryLibrary, MemoryStorage } from './memory-storage';
import { characterFileName, HISTORY_KEEP, historyFolder, historyName, isLibraryDirectoryName, isLibraryJsonName, isSourceFileName } from './storage-adapter';

describe('MemoryStorage', () => {
  test('nothing is restored before a library is chosen; the chosen one is restored after', async () => {
    const storage = new MemoryStorage();

    expect(await storage.restore()).toBeUndefined();

    const library = await storage.choose();
    await library.saveCharacter('kyra.json', '{}');

    const restored = await storage.restore();
    expect(await restored?.listCharacters()).toEqual([{ fileName: 'kyra.json', text: '{}' }]);

    await storage.forget();
    expect(await storage.restore()).toBeUndefined();
  });

  test('keeps characters, homebrew and settings apart, and refuses paths', async () => {
    const library = new MemoryLibrary();
    library.addHomebrew('pack.json', '{"pack":{}}');
    await library.writeSettings('{"books":[]}');

    expect(await library.listCharacters()).toEqual([]);
    expect(await library.listHomebrew()).toHaveLength(1);
    expect(await library.readSettings()).toBe('{"books":[]}');
    await expect(library.saveCharacter('../evil.json', '{}')).rejects.toThrow();
  });
});

describe('MemoryLibrary history, rename and delete', () => {
  test('each save keeps the version it replaces, the last ten only; an unchanged save writes nothing', async () => {
    const library = new MemoryLibrary();
    let minute = 0;
    library.now = () => new Date(Date.UTC(2026, 0, 1, 12, minute));

    await library.saveCharacter('kyra.json', 'v0');
    expect(await library.historyOf('kyra.json')).toEqual([]);

    for (let version = 1; version <= 12; version += 1) {
      minute += 1;
      await library.saveCharacter('kyra.json', `v${version}`);
    }

    const history = await library.historyOf('kyra.json');
    expect(history).toHaveLength(HISTORY_KEEP);
    expect(library.historyText('kyra.json', 0)).toBe('v2');
    expect(library.historyText('kyra.json', HISTORY_KEEP - 1)).toBe('v11');
    expect(history[0]).toBe('2026-01-01T12-03-00-000Z.json');

    const writes = library.log.length;
    await library.saveCharacter('kyra.json', 'v12');
    expect(library.log).toHaveLength(writes);
  });

  test('two saves in the same millisecond keep both versions', async () => {
    const library = new MemoryLibrary();
    library.now = () => new Date(Date.UTC(2026, 0, 1));
    await library.saveCharacter('a.json', '1');
    await library.saveCharacter('a.json', '2');
    await library.saveCharacter('a.json', '3');

    expect(await library.historyOf('a.json')).toEqual(['2026-01-01T00-00-00-000Z.json', '2026-01-01T00-00-00-000Z~2.json']);
  });

  test('rename moves the file and its history, and refuses to overwrite or to rename what is not there', async () => {
    const library = new MemoryLibrary();
    await library.saveCharacter('ezren.json', '1');
    await library.saveCharacter('ezren.json', '2');
    await library.saveCharacter('kyra.json', 'k');

    await library.renameCharacter('ezren.json', 'ezren-the-wise.json');
    expect((await library.listCharacters()).map((file) => file.fileName)).toEqual(['ezren-the-wise.json', 'kyra.json']);
    expect(await library.historyOf('ezren-the-wise.json')).toHaveLength(1);
    expect(await library.historyOf('ezren.json')).toEqual([]);

    await expect(library.renameCharacter('kyra.json', 'ezren-the-wise.json')).rejects.toThrow('already exists');
    await expect(library.renameCharacter('nobody.json', 'x.json')).rejects.toThrow('No such character file');
    await expect(library.renameCharacter('kyra.json', '../x.json')).rejects.toThrow('Not a library file name');
  });

  test('delete removes the file and keeps its last version in the history', async () => {
    const library = new MemoryLibrary();
    await library.saveCharacter('kyra.json', 'last');
    await library.deleteCharacter('kyra.json');

    expect(await library.listCharacters()).toEqual([]);
    expect(library.historyText('kyra.json', 0)).toBe('last');
    await expect(library.deleteCharacter('kyra.json')).rejects.toThrow('No such character file');
  });

  test('homebrew: packs and source folders are listed; nothing is overwritten', async () => {
    const library = new MemoryLibrary();
    await library.saveHomebrewPack('brew.json', '{}');
    await library.saveHomebrewSource('our-campaign', [{ name: 'pack.yaml', text: 'id: our-campaign' }]);

    expect(await library.listHomebrew()).toEqual([
      { kind: 'pack', fileName: 'brew.json', text: '{}' },
      { kind: 'source', directory: 'our-campaign', files: [{ name: 'pack.yaml', text: 'id: our-campaign' }] },
    ]);
    await expect(library.saveHomebrewPack('brew.json', '{}')).rejects.toThrow('already exists');
    await expect(library.saveHomebrewSource('our-campaign', [])).rejects.toThrow('already exists');
    await expect(library.saveHomebrewSource('../up', [])).rejects.toThrow('Not a homebrew source');
    await expect(library.saveHomebrewSource('ok', [{ name: 'script.sh', text: '' }])).rejects.toThrow('Not a homebrew source');
  });
});

describe('library names', () => {
  test('history names sort by time and are valid file names everywhere', () => {
    expect(historyName(new Date(Date.UTC(2026, 11, 17, 9, 5, 7, 42)))).toBe('2026-12-17T09-05-07-042Z.json');
    expect(historyFolder('ezren.json')).toBe('ezren');
  });

  test('homebrew source folders and files', () => {
    expect(isLibraryDirectoryName('our-campaign')).toBe(true);
    expect(isLibraryDirectoryName('.hidden')).toBe(false);
    expect(isLibraryDirectoryName('a/b')).toBe(false);
    expect(isSourceFileName('feat.yaml')).toBe(true);
    expect(isSourceFileName('pack.yml')).toBe(true);
    expect(isSourceFileName('notes.txt')).toBe(false);
  });
});

describe('characterFileName', () => {
  test('slugs the name and avoids taken names', () => {
    expect(characterFileName('Ezren the Wizard!', new Set())).toBe('ezren-the-wizard.json');
    expect(characterFileName('Ezren', new Set(['ezren.json', 'ezren-2.json']))).toBe('ezren-3.json');
    expect(characterFileName('Amélie', new Set())).toBe('amelie.json');
    expect(characterFileName('???', new Set())).toBe('character.json');
  });

  test('only plain .json names are library files', () => {
    expect(isLibraryJsonName('a.json')).toBe(true);
    expect(isLibraryJsonName('.hidden.json')).toBe(false);
    expect(isLibraryJsonName('sub/a.json')).toBe(false);
    expect(isLibraryJsonName('a.txt')).toBe(false);
  });
});
