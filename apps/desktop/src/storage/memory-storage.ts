import { CHARACTERS_DIR, HOMEBREW_DIR, isLibraryJsonName } from './storage-adapter';
import type { Library, StorageAdapter, StoredFile } from './storage-adapter';

/** An in-memory library: files by folder and name. */
export class MemoryLibrary implements Library {
  public readonly location: string;
  readonly #folders = new Map<string, Map<string, string>>([
    [CHARACTERS_DIR, new Map()],
    [HOMEBREW_DIR, new Map()],
  ]);
  #settings: string | undefined;

  public constructor(location = 'In-memory library (browser preview)') {
    this.location = location;
  }

  #list(folder: string): ReadonlyArray<StoredFile> {
    return [...(this.#folders.get(folder) ?? new Map<string, string>())]
      .toSorted(([left], [right]) => left.localeCompare(right))
      .map(([fileName, text]) => ({ fileName, text }));
  }

  public async listCharacters(): Promise<ReadonlyArray<StoredFile>> {
    return this.#list(CHARACTERS_DIR);
  }

  public async saveCharacter(fileName: string, text: string): Promise<void> {
    if (!isLibraryJsonName(fileName)) {
      throw new Error(`Not a library file name: ${fileName}`);
    }

    this.#folders.get(CHARACTERS_DIR)?.set(fileName, text);
  }

  public async listHomebrew(): Promise<ReadonlyArray<StoredFile>> {
    return this.#list(HOMEBREW_DIR);
  }

  /** Puts a homebrew pack in the library, as a user would by copying a file into `homebrew/`. */
  public addHomebrew(fileName: string, text: string): void {
    this.#folders.get(HOMEBREW_DIR)?.set(fileName, text);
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
