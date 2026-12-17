import type { HomebrewItem, HomebrewSourceText } from '../engine/homebrew-sources';
import {
  CHARACTERS_DIR,
  HISTORY_KEEP,
  historyName,
  HOMEBREW_DIR,
  isLibraryDirectoryName,
  isLibraryJsonName,
  isSourceFileName,
} from './storage-adapter';
import type { Library, StorageAdapter, StoredFile } from './storage-adapter';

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

  public async saveCharacter(fileName: string, text: string): Promise<void> {
    assertJsonName(fileName);
    const folder = this.#characters();
    const previous = folder.get(fileName);

    if (previous === text) {
      return;
    }

    if (previous !== undefined) {
      this.#keep(fileName, previous);
    }

    folder.set(fileName, text);
    this.log.push(`save characters/${fileName}`);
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
  }

  public async historyOf(fileName: string): Promise<ReadonlyArray<string>> {
    return (this.#history.get(fileName) ?? []).map((version) => version.name);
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
  }
}

/** Storage for browser development and tests: one in-memory library, "chosen" without a dialog; lost on reload. */
export class MemoryStorage implements StorageAdapter {
  public readonly kind = 'memory';
  #library: MemoryLibrary | undefined;
  readonly #remembered: { chosen: boolean } = { chosen: false };

  public constructor(library?: MemoryLibrary) {
    this.#library = library;
    this.#remembered.chosen = library !== undefined;
  }

  public async restore(): Promise<MemoryLibrary | undefined> {
    return this.#remembered.chosen ? this.#library : undefined;
  }

  public async choose(): Promise<MemoryLibrary> {
    this.#library ??= new MemoryLibrary();
    this.#remembered.chosen = true;

    return this.#library;
  }

  public async forget(): Promise<void> {
    this.#remembered.chosen = false;
  }
}
