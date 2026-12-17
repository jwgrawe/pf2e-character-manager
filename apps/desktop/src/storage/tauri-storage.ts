/**
 * The library as a folder on disk, through Tauri's dialog and fs plugins.
 *
 * Security model (see `src-tauri/capabilities/default.json`): the app has no static filesystem scope. Picking a
 * folder in the dialog grants that folder (recursively) to the fs plugin at runtime; `tauri-plugin-persisted-scope`
 * saves the grant so the same folder is readable after a restart. Everything outside it is refused by Tauri. The
 * fs commands granted are exists, mkdir, read-dir, read-text-file, write-text-file, rename (atomic saves, renaming a
 * character) and remove (deleting a character, pruning its history), all within that runtime scope.
 */
import { join } from '@tauri-apps/api/path';
import { open } from '@tauri-apps/plugin-dialog';
import { exists, mkdir, readDir, readTextFile, remove, rename, writeTextFile } from '@tauri-apps/plugin-fs';

import type { HomebrewItem, HomebrewSourceText } from '../engine/homebrew-sources';
import {
  CHARACTERS_DIR,
  HISTORY_DIR,
  HISTORY_KEEP,
  historyFolder,
  historyName,
  HOMEBREW_DIR,
  isHistoryName,
  isLibraryDirectoryName,
  isLibraryJsonName,
  isSourceFileName,
  keepsVersion,
  SETTINGS_FILE,
  StorageError,
  TEMP_SUFFIX,
} from './storage-adapter';
import type { Library, SaveOptions, StorageAdapter, StoredFile } from './storage-adapter';

const REMEMBERED_KEY = 'pf2e-cm.library-path';

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

class TauriLibrary implements Library {
  public readonly location: string;

  public constructor(location: string) {
    this.location = location;
  }

  async #list(folder: string): Promise<ReadonlyArray<StoredFile>> {
    const dir = await join(this.location, folder);

    if (!(await exists(dir))) {
      return [];
    }

    const entries = await readDir(dir);
    const names = entries
      .filter((entry) => entry.isFile && isLibraryJsonName(entry.name))
      .map((entry) => entry.name)
      .toSorted((left, right) => left.localeCompare(right));

    return Promise.all(
      names.map(async (fileName) => {
        const path = await join(dir, fileName);

        try {
          return { fileName, text: await readTextFile(path) };
        } catch (error) {
          throw new StorageError(`Could not read (${describe(error)})`, path, { cause: error });
        }
      }),
    );
  }

  public async listCharacters(): Promise<ReadonlyArray<StoredFile>> {
    return this.#list(CHARACTERS_DIR);
  }

  async #characterPath(fileName: string): Promise<string> {
    if (!isLibraryJsonName(fileName)) {
      throw new StorageError('Not a library file name', fileName);
    }

    return join(this.location, CHARACTERS_DIR, fileName);
  }

  /** Copies `text` (the file's current version) into its history folder, keeping the last `HISTORY_KEEP`. */
  async #keep(fileName: string, text: string): Promise<void> {
    const dir = await join(this.location, CHARACTERS_DIR, HISTORY_DIR, historyFolder(fileName));

    try {
      await mkdir(dir, { recursive: true });
      let name = historyName(new Date());

      for (let counter = 2; await exists(await join(dir, name)); counter += 1) {
        name = name.replace(/(?:~\d+)?\.json$/u, `~${counter}.json`);
      }

      await writeTextFile(await join(dir, name), text);
      const versions = (await readDir(dir))
        .filter((entry) => entry.isFile && entry.name.endsWith('.json'))
        .map((entry) => entry.name)
        .toSorted();

      for (const old of versions.slice(0, Math.max(0, versions.length - HISTORY_KEEP))) {
        await remove(await join(dir, old));
      }
    } catch (error) {
      throw new StorageError(`Could not keep the previous version in the history (${describe(error)})`, dir, { cause: error });
    }
  }

  public async saveCharacter(fileName: string, text: string, options?: SaveOptions): Promise<void> {
    const path = await this.#characterPath(fileName);
    const temporary = `${path}${TEMP_SUFFIX}`;

    try {
      if (await exists(path)) {
        const previous = await readTextFile(path);

        if (previous === text) {
          return;
        }

        if (keepsVersion(await this.historyOf(fileName), new Date(), options)) {
          await this.#keep(fileName, previous);
        }
      }

      // Atomic: a crash leaves either the old file or the new one, never half of one.
      await writeTextFile(temporary, text);
      await rename(temporary, path);
    } catch (error) {
      throw error instanceof StorageError ? error : new StorageError(`Could not save (${describe(error)})`, path, { cause: error });
    }
  }

  public async renameCharacter(from: string, to: string): Promise<void> {
    const source = await this.#characterPath(from);
    const target = await this.#characterPath(to);

    if (await exists(target)) {
      throw new StorageError('A character file with that name already exists', target);
    }

    try {
      await rename(source, target);
      const history = await join(this.location, CHARACTERS_DIR, HISTORY_DIR, historyFolder(from));
      const renamed = await join(this.location, CHARACTERS_DIR, HISTORY_DIR, historyFolder(to));

      if ((await exists(history)) && !(await exists(renamed))) {
        await rename(history, renamed);
      }
    } catch (error) {
      throw new StorageError(`Could not rename (${describe(error)})`, source, { cause: error });
    }
  }

  public async deleteCharacter(fileName: string): Promise<void> {
    const path = await this.#characterPath(fileName);

    try {
      await this.#keep(fileName, await readTextFile(path));
      await remove(path);
    } catch (error) {
      throw error instanceof StorageError ? error : new StorageError(`Could not delete (${describe(error)})`, path, { cause: error });
    }
  }

  public async historyOf(fileName: string): Promise<ReadonlyArray<string>> {
    const dir = await join(this.location, CHARACTERS_DIR, HISTORY_DIR, historyFolder(fileName));

    if (!(await exists(dir))) {
      return [];
    }

    return (await readDir(dir))
      .filter((entry) => entry.isFile && entry.name.endsWith('.json'))
      .map((entry) => entry.name)
      .toSorted();
  }

  public async readHistory(fileName: string, version: string): Promise<string> {
    if (!isLibraryJsonName(fileName) || !isHistoryName(version)) {
      throw new StorageError('Not a history version', `${fileName}/${version}`);
    }

    const path = await join(this.location, CHARACTERS_DIR, HISTORY_DIR, historyFolder(fileName), version);

    try {
      return await readTextFile(path);
    } catch (error) {
      throw new StorageError(`Could not read (${describe(error)})`, path, { cause: error });
    }
  }

  public async listHomebrew(): Promise<ReadonlyArray<HomebrewItem>> {
    const dir = await join(this.location, HOMEBREW_DIR);

    if (!(await exists(dir))) {
      return [];
    }

    const entries = (await readDir(dir)).toSorted((left, right) => left.name.localeCompare(right.name));
    const items: Array<HomebrewItem> = [];

    for (const entry of entries) {
      if (entry.isFile && isLibraryJsonName(entry.name)) {
        const path = await join(dir, entry.name);

        try {
          items.push({ kind: 'pack', fileName: entry.name, text: await readTextFile(path) });
        } catch (error) {
          throw new StorageError(`Could not read (${describe(error)})`, path, { cause: error });
        }
      } else if (entry.isDirectory && isLibraryDirectoryName(entry.name)) {
        const sourceDir = await join(dir, entry.name);
        const names = (await readDir(sourceDir)).filter((file) => file.isFile && isSourceFileName(file.name)).map((file) => file.name);
        const files: Array<HomebrewSourceText> = [];

        for (const name of names.toSorted()) {
          const path = await join(sourceDir, name);

          try {
            files.push({ name, text: await readTextFile(path) });
          } catch (error) {
            throw new StorageError(`Could not read (${describe(error)})`, path, { cause: error });
          }
        }

        items.push({ kind: 'source', directory: entry.name, files });
      }
    }

    return items;
  }

  public async saveHomebrewPack(fileName: string, text: string): Promise<void> {
    if (!isLibraryJsonName(fileName)) {
      throw new StorageError('Not a library file name', fileName);
    }

    const path = await join(this.location, HOMEBREW_DIR, fileName);

    if (await exists(path)) {
      throw new StorageError('A homebrew pack with that name already exists', path);
    }

    try {
      await writeTextFile(path, text);
    } catch (error) {
      throw new StorageError(`Could not save (${describe(error)})`, path, { cause: error });
    }
  }

  public async saveHomebrewSource(directory: string, files: ReadonlyArray<HomebrewSourceText>): Promise<void> {
    if (!isLibraryDirectoryName(directory) || files.some((file) => !isSourceFileName(file.name))) {
      throw new StorageError('Not a homebrew source directory', directory);
    }

    const dir = await join(this.location, HOMEBREW_DIR, directory);

    if (await exists(dir)) {
      throw new StorageError('A homebrew folder with that name already exists', dir);
    }

    try {
      await mkdir(dir, { recursive: true });

      for (const file of files) {
        await writeTextFile(await join(dir, file.name), file.text);
      }
    } catch (error) {
      throw new StorageError(`Could not save (${describe(error)})`, dir, { cause: error });
    }
  }

  public async readSettings(): Promise<string | undefined> {
    const path = await join(this.location, SETTINGS_FILE);

    return (await exists(path)) ? readTextFile(path) : undefined;
  }

  public async writeSettings(text: string): Promise<void> {
    const path = await join(this.location, SETTINGS_FILE);

    try {
      await writeTextFile(path, text);
    } catch (error) {
      throw new StorageError(`Could not save settings (${describe(error)})`, path, { cause: error });
    }
  }
}

/** Creates the library's folders when missing; throws when the folder is not reachable (for example, not granted). */
async function openLibrary(location: string): Promise<TauriLibrary> {
  if (!(await exists(location))) {
    throw new StorageError('The library folder no longer exists', location);
  }

  for (const folder of [CHARACTERS_DIR, HOMEBREW_DIR]) {
    const path = await join(location, folder);

    if (!(await exists(path))) {
      await mkdir(path, { recursive: true });
    }
  }

  return new TauriLibrary(location);
}

export class TauriStorage implements StorageAdapter {
  public readonly kind = 'tauri';
  /** Why the remembered library could not be opened, for the first-run screen. */
  public restoreProblem: string | undefined;

  public async restore(): Promise<Library | undefined> {
    const remembered = localStorage.getItem(REMEMBERED_KEY);
    this.restoreProblem = undefined;

    if (remembered === null) {
      return undefined;
    }

    try {
      return await openLibrary(remembered);
    } catch (error) {
      this.restoreProblem = `Could not open the library at ${remembered}: ${describe(error)}. Choose it again to re-grant access.`;

      return undefined;
    }
  }

  public async choose(): Promise<Library | undefined> {
    const picked = await open({ directory: true, recursive: true, title: 'Choose a library folder for your characters' });

    if (picked === null || Array.isArray(picked)) {
      return undefined;
    }

    const library = await openLibrary(picked);
    localStorage.setItem(REMEMBERED_KEY, picked);
    this.restoreProblem = undefined;

    return library;
  }

  public async forget(): Promise<void> {
    localStorage.removeItem(REMEMBERED_KEY);
  }
}

/** Whether the page runs inside the Tauri shell (as opposed to a plain browser on the Vite dev server). */
export function inTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}
