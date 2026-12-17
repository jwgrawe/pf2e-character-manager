/**
 * App state (Zustand). Routing lives here too, as a typed `Route`: adding the creation and level-up wizards later is
 * a new route variant plus a page, without touching the rest.
 */
import { create } from 'zustand';

import type { BundleIndex } from '../engine/content-index';
import type { ContentIssue } from '../engine/content-loader';
import type { CharacterSummary, GenerateRequest, SheetResult } from '../engine/desktop-engine';
import type { EngineClient } from '../engine/engine-client';
import { characterFileName } from '../storage/storage-adapter';
import type { Library, StorageAdapter } from '../storage/storage-adapter';
import { DEFAULT_SETTINGS, readSettings, writeSettings } from './library-settings';
import type { LibrarySettings } from './library-settings';

export type Route =
  | { readonly name: 'characters' }
  | { readonly name: 'sheet'; readonly id: string }
  | { readonly name: 'settings' }
  | { readonly name: 'about' };
// Planned: { name: 'create' } (creation wizard), { name: 'level-up'; id } — see docs/desktop.md.

export type Phase = 'starting' | 'no-library' | 'opening' | 'ready' | 'failed';

export interface LibraryCharacter {
  readonly fileName: string;
  readonly summary: CharacterSummary;
}

export interface Issue {
  readonly source: string;
  readonly message: string;
}

/** Time-to-first-sheet and friends, in ms since the page started (`performance.now()`). */
export interface Metrics {
  /** Library read, content loaded for its books and characters, character list ready. */
  libraryReadyAt?: number;
  /** How the library's content loaded (fetch + decode, register). */
  libraryContent?: SheetResult['timing']['load'];
  /** The first sheet painted. */
  firstSheetAt?: number;
  /** What the first sheet cost in the worker. */
  firstSheet?: SheetResult['timing'];
  /** From asking for the first sheet to it being painted. */
  firstSheetRequestMs?: number;
}

export interface SheetState {
  readonly status: 'loading' | 'ready' | 'failed';
  readonly result?: SheetResult;
  readonly error?: string;
  readonly requestedAt: number;
}

interface AppState {
  readonly phase: Phase;
  readonly storageKind: string;
  readonly library: Library | undefined;
  /** Why no library is open, when one was expected (the remembered folder is gone or no longer granted). */
  readonly libraryProblem: string | undefined;
  readonly settings: LibrarySettings;
  readonly index: BundleIndex | undefined;
  readonly characters: ReadonlyArray<LibraryCharacter>;
  /** Problems with library files and content; shown, never swallowed. */
  readonly issues: ReadonlyArray<Issue>;
  readonly route: Route;
  readonly sheets: Readonly<Record<string, SheetState>>;
  readonly metrics: Metrics;
  readonly busy: string | undefined;
  readonly fatal: string | undefined;

  start(): Promise<void>;
  chooseLibrary(): Promise<void>;
  forgetLibrary(): Promise<void>;
  navigate(route: Route): void;
  openSheet(id: string): void;
  createCharacter(request: GenerateRequest): Promise<string>;
  importCharacter(text: string): Promise<{ id: string; warnings: ReadonlyArray<string> }>;
  saveBooks(books: ReadonlyArray<string>): Promise<void>;
  markSheetPainted(id: string): void;
}

const LAST_CHARACTER_KEY = 'pf2e-cm.last-character';

let storage: StorageAdapter | undefined;
let engine: EngineClient | undefined;

function deps(): { storage: StorageAdapter; engine: EngineClient } {
  if (storage === undefined || engine === undefined) {
    throw new Error('initApp() was not called');
  }

  return { storage, engine };
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function rememberLast(fileName: string): void {
  try {
    localStorage.setItem(LAST_CHARACTER_KEY, fileName);
  } catch {
    // Remembering the last sheet is a convenience; without localStorage the app opens on the list.
  }
}

function lastOpened(): string | undefined {
  try {
    return localStorage.getItem(LAST_CHARACTER_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export const useApp = create<AppState>()((set, get) => {
  const contentIssues = (issues: ReadonlyArray<ContentIssue>): Array<Issue> =>
    issues.map((issue) => ({ source: issue.source, message: issue.message }));

  /** Reads the library: settings, homebrew and characters, then the engine loads what they need. */
  async function open(library: Library): Promise<void> {
    set({ phase: 'opening', library, libraryProblem: undefined, characters: [], sheets: {}, issues: [] });
    const issues: Array<Issue> = [];

    try {
      let settings: LibrarySettings = DEFAULT_SETTINGS;

      try {
        settings = readSettings(await library.readSettings());
      } catch (error) {
        issues.push({ source: 'library.json', message: `${describe(error)} — using the default books` });
      }

      const [homebrew, files] = await Promise.all([library.listHomebrew(), library.listCharacters()]);
      const { engine: client } = deps();
      const configured = await client.call('configure', { books: settings.books, homebrew });
      issues.push(...contentIssues(configured.issues));

      const hydrated = await client.call('hydrate', files);
      issues.push(...hydrated.issues.map((issue) => ({ source: `characters/${issue.fileName}`, message: issue.message })));

      set({
        phase: 'ready',
        settings,
        index: configured.index,
        characters: hydrated.characters,
        issues,
        metrics: { ...get().metrics, libraryReadyAt: performance.now(), libraryContent: hydrated.timing },
      });

      const last = lastOpened();
      const reopen = hydrated.characters.find((character) => character.fileName === last);

      if (reopen !== undefined) {
        get().openSheet(reopen.summary.id);
      }
    } catch (error) {
      set({ phase: 'failed', fatal: describe(error), issues });
    }
  }

  async function loadSheet(id: string): Promise<void> {
    const requestedAt = performance.now();
    set((state) => ({ sheets: { ...state.sheets, [id]: { status: 'loading', requestedAt } } }));

    try {
      const result = await deps().engine.call('sheet', id);
      set((state) => ({ sheets: { ...state.sheets, [id]: { status: 'ready', result, requestedAt } } }));
    } catch (error) {
      set((state) => ({ sheets: { ...state.sheets, [id]: { status: 'failed', error: describe(error), requestedAt } } }));
    }
  }

  function takenNames(): Set<string> {
    return new Set(get().characters.map((character) => character.fileName));
  }

  async function saveNew(summary: CharacterSummary, text: string): Promise<LibraryCharacter> {
    const { library } = get();

    if (library === undefined) {
      throw new Error('No library is open');
    }

    const fileName = characterFileName(summary.name, takenNames());
    await library.saveCharacter(fileName, text);
    const added = { fileName, summary };
    set((state) => ({ characters: [...state.characters, added] }));

    return added;
  }

  return {
    phase: 'starting',
    storageKind: 'unknown',
    library: undefined,
    libraryProblem: undefined,
    settings: DEFAULT_SETTINGS,
    index: undefined,
    characters: [],
    issues: [],
    route: { name: 'characters' },
    sheets: {},
    metrics: {},
    busy: undefined,
    fatal: undefined,

    async start() {
      const { storage: adapter } = deps();
      set({ storageKind: adapter.kind });

      try {
        const library = await adapter.restore();

        if (library === undefined) {
          const problem = 'restoreProblem' in adapter ? (adapter.restoreProblem as string | undefined) : undefined;
          set({ phase: 'no-library', libraryProblem: problem });
        } else {
          await open(library);
        }
      } catch (error) {
        set({ phase: 'no-library', libraryProblem: describe(error) });
      }
    },

    async chooseLibrary() {
      try {
        const library = await deps().storage.choose();

        if (library !== undefined) {
          set({ route: { name: 'characters' } });
          await open(library);
        }
      } catch (error) {
        set({ libraryProblem: describe(error) });
      }
    },

    async forgetLibrary() {
      await deps().storage.forget();
      set({ phase: 'no-library', library: undefined, characters: [], sheets: {}, route: { name: 'characters' } });
    },

    navigate(route) {
      set({ route });
    },

    openSheet(id) {
      const character = get().characters.find((candidate) => candidate.summary.id === id);

      if (character !== undefined) {
        rememberLast(character.fileName);
      }

      set({ route: { name: 'sheet', id } });

      if (get().sheets[id]?.status !== 'ready') {
        void loadSheet(id);
      }
    },

    async createCharacter(request) {
      set({ busy: 'Creating character…' });

      try {
        const created = await deps().engine.call('generate', request);
        const added = await saveNew(created.summary, created.text);
        get().openSheet(added.summary.id);

        return added.summary.id;
      } finally {
        set({ busy: undefined });
      }
    },

    async importCharacter(text) {
      set({ busy: 'Importing character…' });

      try {
        const imported = await deps().engine.call('importFile', text);
        const added = await saveNew(imported.summary, imported.text);

        return { id: added.summary.id, warnings: imported.warnings };
      } finally {
        set({ busy: undefined });
      }
    },

    async saveBooks(books) {
      const { library } = get();

      if (library === undefined) {
        return;
      }

      const settings: LibrarySettings = { ...get().settings, books: [...books] };
      await library.writeSettings(writeSettings(settings));
      set({ settings });
      await open(library);
    },

    markSheetPainted(id) {
      const { metrics, sheets } = get();
      const sheet = sheets[id];

      if (metrics.firstSheetAt !== undefined || sheet?.result === undefined) {
        return;
      }

      const now = performance.now();
      set({
        metrics: { ...metrics, firstSheetAt: now, firstSheet: sheet.result.timing, firstSheetRequestMs: now - sheet.requestedAt },
      });
      console.info(
        `[pf2e-cm] time to first sheet: ${Math.round(now)} ms since start (sheet request ${Math.round(now - sheet.requestedAt)} ms; ` +
          `content fetch ${Math.round(sheet.result.timing.load.fetchMs)} ms, register ${Math.round(sheet.result.timing.load.registerMs)} ms, ` +
          `derive ${Math.round(sheet.result.timing.deriveMs)} ms)`,
      );
    },
  };
});

export function initApp(adapter: StorageAdapter, client: EngineClient): void {
  storage = adapter;
  engine = client;
}
