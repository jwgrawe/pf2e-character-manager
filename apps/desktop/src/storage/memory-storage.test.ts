import { describe, expect, test } from 'bun:test';

import { MemoryLibrary, MemoryStorage } from './memory-storage';
import { characterFileName, isLibraryJsonName } from './storage-adapter';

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
    expect(library.saveCharacter('../evil.json', '{}')).rejects.toThrow();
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
