import type { HomebrewItem, HomebrewSourceText } from '../engine/homebrew-sources';
import {
  CHARACTERS_DIR,
  HISTORY_KEEP,
  historyName,
  HOMEBREW_DIR,
  isLibraryDirectoryName,
  isLibraryJsonName,
  isSourceFileName,
  keepsVersion,
} from './storage-adapter';
import type { Library, SaveOptions, StorageAdapter, StoredFile } from './storage-adapter';

function assertJsonName(fileName: string): void {
  if (!isLibraryJsonName(fileName)) {
    throw new Error(`Not a library file name: ${fileName}`);
  }
}

/** An in-memory library: files by folder and name, with the same history and refusals as a folder on disk. */
export class MemoryLibrary implements Library {
  public readonly location: string;
  readonly #folders = new Map<string, Map<string, string>>([
    [CHARACTERS_DIR, new Map()],
    [HOMEBREW_DIR, new Map()],
  ]);
  readonly #sources = new Map<string, ReadonlyArray<HomebrewSourceText>>();
  readonly #history = new Map<string, Array<{ name: string; text: string }>>();
  #settings: string | undefined;
  /** Every write, for tests: `save characters/x.json`, `rename …`, `delete …`. */
  public readonly log: Array<string> = [];
  /** The clock history names are read from; tests replace it. */
  public now: () => Date = () => new Date();

  public constructor(location = 'In-memory library (browser preview)') {
    this.location = location;
  }

  #list(folder: string): ReadonlyArray<StoredFile> {
    return [...(this.#folders.get(folder) ?? new Map<string, string>())]
      .toSorted(([left], [right]) => left.localeCompare(right))
      .map(([fileName, text]) => ({ fileName, text }));
  }

  #characters(): Map<string, string> {
    const folder = this.#folders.get(CHARACTERS_DIR);

    if (folder === undefined) {
      throw new Error('No characters folder');
    }

    return folder;
  }

  #keep(fileName: string, text: string): void {
    const versions = this.#history.get(fileName) ?? [];
    let name = historyName(this.now());

    for (let counter = 2; versions.some((version) => version.name === name); counter += 1) {
      name = name.replace(/(?:~\d+)?\.json$/u, `~${counter}.json`);
    }

    versions.push({ name, text });
    this.#history.set(fileName, versions.slice(-HISTORY_KEEP));
  }

  public async listCharacters(): Promise<ReadonlyArray<StoredFile>> {
    return this.#list(CHARACTERS_DIR);
  }

  public async saveCharacter(fileName: string, text: string, options?: SaveOptions): Promise<void> {
    assertJsonName(fileName);
    const folder = this.#characters();
    const previous = folder.get(fileName);

    if (previous === text) {
      return;
    }

    if (previous !== undefined && keepsVersion(await this.historyOf(fileName), this.now(), options)) {
      this.#keep(fileName, previous);
    }

    folder.set(fileName, text);
    this.log.push(`save characters/${fileName}`);
    this.changed();
  }

  /** Called after every write; a persisted library saves itself here. */
  public changed: () => void = () => undefined;

  /** Everything the library holds, as JSON, for a library kept in the browser's storage. */
  public toJSON(): unknown {
    return {
      folders: [...this.#folders].map(([folder, files]) => [folder, [...files]]),
      sources: [...this.#sources],
      history: [...this.#history],
      settings: this.#settings,
    };
  }

  /** A library read back from `toJSON`'s output. */
  public static fromJSON(json: unknown, location?: string): MemoryLibrary {
    const data = json as {
      readonly folders?: ReadonlyArray<[string, ReadonlyArray<[string, string]>]>;
      readonly sources?: ReadonlyArray<[string, ReadonlyArray<HomebrewSourceText>]>;
      readonly history?: ReadonlyArray<[string, Array<{ name: string; text: string }>]>;
      readonly settings?: string;
    };
    const library = new MemoryLibrary(location);

    for (const [folder, files] of data.folders ?? []) {
      library.#folders.set(folder, new Map(files));
    }

    for (const [directory, files] of data.sources ?? []) {
      library.#sources.set(directory, files);
    }

    for (const [fileName, versions] of data.history ?? []) {
      library.#history.set(fileName, versions);
    }

    library.#settings = data.settings;

    return library;
  }

  public async renameCharacter(from: string, to: string): Promise<void> {
    assertJsonName(from);
    assertJsonName(to);
    const folder = this.#characters();
    const text = folder.get(from);

    if (text === undefined) {
      throw new Error(`No such character file: ${from}`);
    }

    if (folder.has(to)) {
      throw new Error(`A character file named ${to} already exists`);
    }

    folder.delete(from);
    folder.set(to, text);
    const history = this.#history.get(from);

    if (history !== undefined) {
      this.#history.delete(from);
      this.#history.set(to, history);
    }

    this.log.push(`rename characters/${from} → ${to}`);
    this.changed();
  }

  public async deleteCharacter(fileName: string): Promise<void> {
    assertJsonName(fileName);
    const folder = this.#characters();
    const text = folder.get(fileName);

    if (text === undefined) {
      throw new Error(`No such character file: ${fileName}`);
    }

    this.#keep(fileName, text);
    folder.delete(fileName);
    this.log.push(`delete characters/${fileName}`);
    this.changed();
  }

  public async historyOf(fileName: string): Promise<ReadonlyArray<string>> {
    return (this.#history.get(fileName) ?? []).map((version) => version.name);
  }

  public async readHistory(fileName: string, version: string): Promise<string> {
    const found = this.#history.get(fileName)?.find((each) => each.name === version);

    if (found === undefined) {
      throw new Error(`No version ${version} of ${fileName} in the history`);
    }

    return found.text;
  }

  /** A version's text from the history, for tests. */
  public historyText(fileName: string, index: number): string | undefined {
    return this.#history.get(fileName)?.[index]?.text;
  }

  public async listHomebrew(): Promise<ReadonlyArray<HomebrewItem>> {
    const packs: Array<HomebrewItem> = this.#list(HOMEBREW_DIR).map((file) => ({ kind: 'pack', ...file }));
    const sources: Array<HomebrewItem> = [...this.#sources]
      .toSorted(([left], [right]) => left.localeCompare(right))
      .map(([directory, files]) => ({ kind: 'source', directory, files }));

    return [...packs, ...sources];
  }

  /** Puts a homebrew pack in the library, as a user would by copying a file into `homebrew/`. */
  public addHomebrew(fileName: string, text: string): void {
    this.#folders.get(HOMEBREW_DIR)?.set(fileName, text);
  }

  public async saveHomebrewPack(fileName: string, text: string): Promise<void> {
    assertJsonName(fileName);

    if (this.#folders.get(HOMEBREW_DIR)?.has(fileName) === true) {
      throw new Error(`homebrew/${fileName} already exists`);
    }

    this.addHomebrew(fileName, text);
    this.log.push(`save homebrew/${fileName}`);
    this.changed();
  }

  public async saveHomebrewSource(directory: string, files: ReadonlyArray<HomebrewSourceText>): Promise<void> {
    if (!isLibraryDirectoryName(directory) || files.some((file) => !isSourceFileName(file.name))) {
      throw new Error(`Not a homebrew source: ${directory}`);
    }

    if (this.#sources.has(directory)) {
      throw new Error(`homebrew/${directory}/ already exists`);
    }

    this.#sources.set(directory, [...files]);
    this.log.push(`save homebrew/${directory}/`);
    this.changed();
  }

  /** Changes one file of a source directory, as a user editing it would. */
  public editHomebrewSource(directory: string, name: string, text: string): void {
    const files = (this.#sources.get(directory) ?? []).filter((file) => file.name !== name);
    this.#sources.set(directory, [...files, { name, text }]);
  }

  public async readSettings(): Promise<string | undefined> {
    return this.#settings;
  }

  public async writeSettings(text: string): Promise<void> {
    this.#settings = text;
    this.changed();
  }
}

/** Where a browser library is kept between reloads: the browser's local storage, under one key. */
export interface LibraryPersistence {
  load(): string | undefined;
  save(text: string): void;
  clear(): void;
}

/** The browser's localStorage under `key`; a failed write (quota) is thrown, never ignored. */
export function localStoragePersistence(key = 'pf2e-cm.browser-library'): LibraryPersistence {
  return {
    load: () => localStorage.getItem(key) ?? undefined,
    save: (text) => localStorage.setItem(key, text),
    clear: () => localStorage.removeItem(key),
  };
}

/**
 * Storage for browser development and tests: one in-memory library, "chosen" without a dialog. It is lost on reload,
 * unless `persistence` keeps it (the browser preview with `?persist`, which the end-to-end tests use to restart).
 */
export class MemoryStorage implements StorageAdapter {
  public readonly kind = 'memory';
  /** Whether the library survives a reload. */
  public readonly persistent: boolean;
  #library: MemoryLibrary | undefined;
  readonly #remembered: { chosen: boolean } = { chosen: false };
  readonly #persistence: LibraryPersistence | undefined;

  public constructor(library?: MemoryLibrary, persistence?: LibraryPersistence) {
    this.#persistence = persistence;
    this.persistent = persistence !== undefined;
    const saved = persistence?.load();

    this.#library = library ?? (saved === undefined ? undefined : this.#persisted(MemoryLibrary.fromJSON(JSON.parse(saved), PERSISTED_LOCATION)));
    this.#remembered.chosen = this.#library !== undefined;
  }

  #persisted(library: MemoryLibrary): MemoryLibrary {
    const persistence = this.#persistence;

    if (persistence !== undefined) {
      library.changed = () => persistence.save(JSON.stringify(library.toJSON()));
    }

    return library;
  }

  public async restore(): Promise<MemoryLibrary | undefined> {
    return this.#remembered.chosen ? this.#library : undefined;
  }

  public async choose(): Promise<MemoryLibrary> {
    this.#library ??= this.#persisted(new MemoryLibrary(this.persistent ? PERSISTED_LOCATION : undefined));
    this.#remembered.chosen = true;
    this.#library.changed();

    return this.#library;
  }

  public async forget(): Promise<void> {
    this.#remembered.chosen = false;
    this.#persistence?.clear();
  }
}

const PERSISTED_LOCATION = "Browser library (kept in this browser's storage)";
