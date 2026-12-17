/**
 * The library as a folder on disk, through Tauri's dialog and fs plugins.
 *
 * Security model (see `src-tauri/capabilities/default.json`): the app has no static filesystem scope. Picking a
 * folder in the dialog grants that folder (recursively) to the fs plugin at runtime; `tauri-plugin-persisted-scope`
 * saves the grant so the same folder is readable after a restart. Everything outside it is refused by Tauri.
 */
import { join } from '@tauri-apps/api/path';
import { open } from '@tauri-apps/plugin-dialog';
import { exists, mkdir, readDir, readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';

import { CHARACTERS_DIR, HOMEBREW_DIR, isLibraryJsonName, SETTINGS_FILE, StorageError } from './storage-adapter';
import type { Library, StorageAdapter, StoredFile } from './storage-adapter';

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

  public async saveCharacter(fileName: string, text: string): Promise<void> {
    if (!isLibraryJsonName(fileName)) {
      throw new StorageError('Not a library file name', fileName);
    }

    const path = await join(this.location, CHARACTERS_DIR, fileName);

    try {
      await writeTextFile(path, text);
    } catch (error) {
      throw new StorageError(`Could not save (${describe(error)})`, path, { cause: error });
    }
  }

  public async listHomebrew(): Promise<ReadonlyArray<StoredFile>> {
    return this.#list(HOMEBREW_DIR);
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
