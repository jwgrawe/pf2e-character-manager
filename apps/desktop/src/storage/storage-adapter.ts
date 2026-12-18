/**
 * Where the library lives. The engine never touches storage: the UI reads files through a `StorageAdapter` and hands
 * their text to the engine worker. Two implementations: `TauriStorage` (a folder on disk, through Tauri's scoped fs
 * plugin) and `MemoryStorage` (browser development and tests).
 *
 * Library layout:
 *
 *     <library>/
 *       library.json                 settings: enabled books (`LibrarySettings`)
 *       characters/<name>.json       one Pioneer character file per character
 *       characters/.history/<name>/  the last versions of each character file, newest last (`HISTORY_KEEP`)
 *       homebrew/<pack>.json         compiled homebrew packs ({ "pack": manifest, "entries": [...] })
 *       homebrew/<pack>/pack.yaml    homebrew sources (docs/homebrew-format.md), compiled when the library opens
 *
 * Character files are written atomically: the new text goes to `<name>.json.tmp`, which is then renamed over the
 * file, so a crash never leaves half a character. Before a file is replaced or deleted, its previous text is copied
 * into the history folder.
 */
import type { HomebrewItem, HomebrewSourceText } from '../engine/homebrew-sources';

export const CHARACTERS_DIR = 'characters';
export const HOMEBREW_DIR = 'homebrew';
export const SETTINGS_FILE = 'library.json';
export const HISTORY_DIR = '.history';
/** How many earlier versions of each character file the history keeps. */
export const HISTORY_KEEP = 10;
/** The suffix of the temporary file an atomic write goes through. */
export const TEMP_SUFFIX = '.tmp';
/**
 * Play saves (Hit Points, slots, conditions) come often; they keep a version in the history only when the newest one is
 * at least this old, so a session's damage and healing don't push the build's versions out of the last ten.
 */
export const PLAY_HISTORY_INTERVAL_MS = 15 * 60 * 1000;
/**
 * Build edits are saved as they are made (ADR 0017), a few seconds apart while a character is built; they keep a
 * version when the newest one is at least this old. The session's Undo covers the steps in between.
 */
export const BUILD_HISTORY_INTERVAL_MS = 5 * 60 * 1000;

/**
 * How a save treats the history: keep the replaced text always (renames, restores, sheet edits), at most every
 * 5 minutes (`build`: build edits) or at most every 15 minutes (`throttled`: play edits).
 */
export interface SaveOptions {
  readonly history?: 'always' | 'build' | 'throttled';
}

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
  /**
   * Writes `characters/<fileName>` atomically (temporary file, then rename), replacing it if it exists; the text it
   * replaces is kept in the history first. Writing the same text again changes nothing.
   */
  saveCharacter(fileName: string, text: string, options?: SaveOptions): Promise<void>;
  /** Renames `characters/<from>` to `<to>`, with its history; refuses when `<to>` exists. */
  renameCharacter(from: string, to: string): Promise<void>;
  /** Deletes `characters/<fileName>`; its last text stays in the history. */
  deleteCharacter(fileName: string): Promise<void>;
  /** The saved versions of a character file in the history, oldest first (file names: their timestamps). */
  historyOf(fileName: string): Promise<ReadonlyArray<string>>;
  /** One saved version's text from the history (`version`: a name `historyOf` gave). */
  readHistory(fileName: string, version: string): Promise<string>;
  /** What `homebrew/` holds: compiled `.json` packs and source directories with their YAML/JSON files. */
  listHomebrew(): Promise<ReadonlyArray<HomebrewItem>>;
  /** Writes a compiled pack as `homebrew/<fileName>`; refuses to replace one. */
  saveHomebrewPack(fileName: string, text: string): Promise<void>;
  /** Writes a source directory `homebrew/<directory>/` with `files`; refuses to replace one. */
  saveHomebrewSource(directory: string, files: ReadonlyArray<HomebrewSourceText>): Promise<void>;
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

/** Only plain directory names in `homebrew/`: no paths, no hidden folders. */
export function isLibraryDirectoryName(name: string): boolean {
  return /^[^./\\][^/\\]*$/u.test(name);
}

/** Only plain YAML or JSON names inside a homebrew source directory. */
export function isSourceFileName(name: string): boolean {
  return /^[^./\\][^/\\]*\.(?:ya?ml|json)$/u.test(name);
}

/** A history file name for a version saved at `date`: sortable, and valid on every file system. */
export function historyName(date: Date): string {
  return `${date.toISOString().replaceAll(':', '-').replace('.', '-')}.json`;
}

/** The history folder name of a character file: its name without `.json`. */
export function historyFolder(fileName: string): string {
  return fileName.replace(/\.json$/u, '');
}

/** When a history version was saved, read back from its name; undefined for a name not made by `historyName`. */
export function historyDate(version: string): Date | undefined {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z/u.exec(version);

  if (match === null) {
    return undefined;
  }

  const [, day, hours, minutes, seconds, millis] = match;
  const date = new Date(`${day}T${hours}:${minutes}:${seconds}.${millis}Z`);

  return Number.isNaN(date.getTime()) ? undefined : date;
}

/**
 * Whether a throttled save keeps a version: when the newest is older than its interval (`BUILD_HISTORY_INTERVAL_MS`
 * or `PLAY_HISTORY_INTERVAL_MS`), or there is none.
 */
export function keepsVersion(versions: ReadonlyArray<string>, now: Date, options: SaveOptions | undefined): boolean {
  const history = options?.history ?? 'always';

  if (history === 'always') {
    return true;
  }

  const interval = history === 'build' ? BUILD_HISTORY_INTERVAL_MS : PLAY_HISTORY_INTERVAL_MS;
  const newest = versions.toSorted().at(-1);
  const at = newest === undefined ? undefined : historyDate(newest);

  return at === undefined || now.getTime() - at.getTime() >= interval;
}

/** Only history version names `historyName` makes are read: no paths. */
export function isHistoryName(version: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T[\d-]+Z(?:~\d+)?\.json$/u.test(version);
}
