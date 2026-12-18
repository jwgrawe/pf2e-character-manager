import { describe, expect, test } from 'bun:test';

import { MemoryLibrary, MemoryStorage } from './memory-storage';
import type { LibraryPersistence } from './memory-storage';
import {
  BUILD_HISTORY_INTERVAL_MS,
  characterFileName,
  HISTORY_KEEP,
  historyDate,
  historyFolder,
  historyName,
  isHistoryName,
  isLibraryDirectoryName,
  isLibraryJsonName,
  isSourceFileName,
  keepsVersion,
  PLAY_HISTORY_INTERVAL_MS,
} from './storage-adapter';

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

describe('play saves: throttled history, reading a version, a persisted browser library', () => {
  test('a throttled save keeps a version only when the newest is older than the interval', async () => {
    const library = new MemoryLibrary();
    let minute = 0;
    library.now = () => new Date(Date.UTC(2026, 0, 1, 12, minute));

    await library.saveCharacter('kyra.json', 'v0');
    minute = 1;
    await library.saveCharacter('kyra.json', 'v1', { history: 'throttled' });
    expect(await library.historyOf('kyra.json')).toHaveLength(1);

    // Play edits a few minutes later: the file is written, no new version is kept.
    for (minute = 2; minute <= 10; minute += 1) {
      await library.saveCharacter('kyra.json', `play ${minute}`, { history: 'throttled' });
    }

    expect(await library.historyOf('kyra.json')).toHaveLength(1);
    expect((await library.listCharacters())[0]?.text).toBe('play 10');

    // Past the interval, the next play save keeps one; a build save always does.
    minute = 1 + PLAY_HISTORY_INTERVAL_MS / 60_000;
    await library.saveCharacter('kyra.json', 'play later', { history: 'throttled' });
    expect(await library.historyOf('kyra.json')).toHaveLength(2);
    minute += 1;
    await library.saveCharacter('kyra.json', 'build edit');
    expect(await library.historyOf('kyra.json')).toHaveLength(3);
  });

  test('keepsVersion and historyDate read version names; other names are refused', () => {
    const at = new Date(Date.UTC(2026, 11, 17, 9, 30, 15, 250));
    const name = historyName(at);

    expect(historyDate(name)?.toISOString()).toBe(at.toISOString());
    expect(historyDate('notes.json')).toBeUndefined();
    expect(isHistoryName(name)).toBe(true);
    expect(isHistoryName('2026-12-17T09-30-15-250Z~2.json')).toBe(true);
    expect(isHistoryName('../kyra.json')).toBe(false);
    expect(keepsVersion([name], new Date(at.getTime() + 60_000), { history: 'throttled' })).toBe(false);
    expect(keepsVersion([name], new Date(at.getTime() + PLAY_HISTORY_INTERVAL_MS), { history: 'throttled' })).toBe(true);
    expect(keepsVersion([name], new Date(at.getTime() + 60_000), undefined)).toBe(true);
    expect(keepsVersion([], at, { history: 'throttled' })).toBe(true);
    // Build edits, saved as they are made, keep a version every five minutes.
    expect(keepsVersion([name], new Date(at.getTime() + 60_000), { history: 'build' })).toBe(false);
    expect(keepsVersion([name], new Date(at.getTime() + BUILD_HISTORY_INTERVAL_MS), { history: 'build' })).toBe(true);
    expect(keepsVersion([name], new Date(at.getTime() + BUILD_HISTORY_INTERVAL_MS), { history: 'throttled' })).toBe(false);
  });

  test('readHistory returns a kept version and refuses names it did not make', async () => {
    const library = new MemoryLibrary();
    library.now = () => new Date(Date.UTC(2026, 0, 1, 12, 0));
    await library.saveCharacter('kyra.json', 'first');
    await library.saveCharacter('kyra.json', 'second');
    const [version] = await library.historyOf('kyra.json');

    expect(await library.readHistory('kyra.json', version ?? '')).toBe('first');
    await expect(library.readHistory('kyra.json', '../../secrets.json')).rejects.toThrow();
    await expect(library.readHistory('kyra.json', '2020-01-01T00-00-00-000Z.json')).rejects.toThrow();
  });

  test('a persisted browser library comes back after a restart, history included; forgetting it clears it', async () => {
    let stored: string | undefined;
    const persistence: LibraryPersistence = {
      load: () => stored,
      save: (text) => {
        stored = text;
      },
      clear: () => {
        stored = undefined;
      },
    };

    const first = await new MemoryStorage(undefined, persistence).choose();
    await first.saveCharacter('kyra.json', 'v1');
    await first.saveCharacter('kyra.json', 'v2');
    first.addHomebrew('pack.json', '{}');
    await first.writeSettings('{"books":["player-core"]}');

    const restarted = new MemoryStorage(undefined, persistence);
    const library = await restarted.restore();
    expect(await library?.listCharacters()).toEqual([{ fileName: 'kyra.json', text: 'v2' }]);
    expect(await library?.historyOf('kyra.json')).toHaveLength(1);
    expect(await library?.readSettings()).toBe('{"books":["player-core"]}');

    await library?.saveCharacter('kyra.json', 'v3');
    expect(JSON.parse(stored ?? '{}')).toBeTruthy();
    expect(await (await new MemoryStorage(undefined, persistence).restore())?.listCharacters()).toEqual([{ fileName: 'kyra.json', text: 'v3' }]);

    await restarted.forget();
    expect(stored).toBeUndefined();
    expect(await new MemoryStorage(undefined, persistence).restore()).toBeUndefined();
  });
});
