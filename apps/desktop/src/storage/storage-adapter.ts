/**
 * Where the library lives. The engine never touches storage: the UI reads files through a `StorageAdapter` and hands
 * their text to the engine worker. Two implementations: `TauriStorage` (a folder on disk, through Tauri's scoped fs
 * plugin) and `MemoryStorage` (browser development and tests).
 *
 * Library layout:
 *
 *     <library>/
 *       library.json          settings: enabled books (`LibrarySettings`)
 *       characters/<name>.json one Pioneer character file per character
 *       homebrew/<pack>.json   homebrew content packs ({ "pack": manifest, "entries": [...] })
 */

export const CHARACTERS_DIR = 'characters';
export const HOMEBREW_DIR = 'homebrew';
export const SETTINGS_FILE = 'library.json';

/** A JSON file the library holds, by its name within its folder. */
export interface StoredFile {
  readonly fileName: string;
  readonly text: string;
}

/** One opened library folder. */
export interface Library {
  /** Where it is, for display: a filesystem path, or a label for an in-memory library. */
  readonly location: string;
  listCharacters(): Promise<ReadonlyArray<StoredFile>>;
  /** Writes `characters/<fileName>`, replacing it if it exists. */
  saveCharacter(fileName: string, text: string): Promise<void>;
  listHomebrew(): Promise<ReadonlyArray<StoredFile>>;
  /** `library.json`'s text, or undefined when there is none yet. */
  readSettings(): Promise<string | undefined>;
  writeSettings(text: string): Promise<void>;
}

export interface StorageAdapter {
  /** `tauri` or `memory`; shown in diagnostics. */
  readonly kind: string;
  /** The library chosen last time, opened again; undefined when there is none or it is no longer reachable. */
  restore(): Promise<Library | undefined>;
  /** Asks the user for a library folder and opens it; undefined when they cancel. */
  choose(): Promise<Library | undefined>;
  /** Forgets the remembered library (the folder itself is left alone). */
  forget(): Promise<void>;
}

/** Thrown when a library is reachable but a read or write failed; carries the path for the message. */
export class StorageError extends Error {
  public readonly path: string;

  public constructor(message: string, path: string, options?: ErrorOptions) {
    super(`${message}: ${path}`, options);
    this.name = 'StorageError';
    this.path = path;
  }
}

/** A file name for a new character: its name as a slug, made unique against `taken`. */
export function characterFileName(name: string, taken: ReadonlySet<string>): string {
  const slug =
    name
      .normalize('NFKD')
      .replaceAll(/[\u0300-\u036f]/gu, '')
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/gu, '-')
      .replaceAll(/^-+|-+$/gu, '')
      .slice(0, 60) || 'character';

  let candidate = `${slug}.json`;

  for (let counter = 2; taken.has(candidate); counter += 1) {
    candidate = `${slug}-${counter}.json`;
  }

  return candidate;
}

/** Only plain `.json` file names are read or written: no paths, no hidden files. */
export function isLibraryJsonName(fileName: string): boolean {
  return /^[^./\\][^/\\]*\.json$/u.test(fileName);
}
