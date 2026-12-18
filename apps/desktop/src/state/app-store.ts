/**
 * App state (Zustand). Routing lives here too, as a typed `Route`.
 *
 * Characters live in the engine worker (an in-memory repository); the library folder holds their files. Every edit
 * goes to the engine first, which refuses what the rules don't allow; the store then writes the file. Nothing waits
 * for a Save button (ADR 0017):
 *
 * - **sheet edits** (inventory, coins), notes, custom entries and manual adjustments are written at once;
 * - **build edits** (the build page and the creation wizard) and **play edits** (Hit Points, conditions, slots, points,
 *   rests, item modes) are written shortly after the last one (debounced, `SAVE_DELAY_MS`), and at once before
 *   anything else touches the file or the window closes. Their history versions are throttled (build: every 5
 *   minutes, play: every 15) so a session doesn't push older versions out;
 * - a **new character** is written to the library as soon as the creation wizard starts.
 *
 * Every edit to a character's document goes into its session log, so Undo and Redo take back build edits as well as
 * play edits. Play state lives in the character file and the engine's play service; the store keeps no copy of it,
 * only the save status of each character.
 */
import type { CharacterPatch, PlayCommand, Tracker } from '@pioneer/character/domain';
import { create } from 'zustand';

import type { AdjustmentInput, AdjustmentTarget } from '../engine/adjustments';
import type { CustomEntry, NoteSection } from '../engine/character-extras';
import type { BundleIndex } from '../engine/content-index';
import type { ContentIssue } from '../engine/content-loader';
import type {
  BuildView,
  CharacterSummary,
  DailyPreparationsRequest,
  DamageRequest,
  DamageResult,
  EditResult,
  EmbeddedPackOffer,
  GenerateRequest,
  PreparationView,
  ProfileImpact,
  SheetResult,
} from '../engine/desktop-engine';
import { CampaignProfile, profileIdFor } from '../engine/profile';
import type { EngineClient } from '../engine/engine-client';
import type { HomebrewPackStatus, HomebrewSourceText } from '../engine/homebrew-sources';
import { characterFileName } from '../storage/storage-adapter';
import type { Library, SaveOptions, StorageAdapter } from '../storage/storage-adapter';
import { DEFAULT_SETTINGS, readSettingsFile, withCharacterHomebrew, writeSettings } from './library-settings';
import type { LibrarySettings } from './library-settings';

/**
 * The two modes of an open character (ADR 0017, the owner's decision): building it, and playing it. Play has three
 * tabs: Play itself, the full Sheet, and Notes.
 */
export type CharacterMode = 'build' | 'play';

/** Play's tabs (Build is its own page). */
export type SheetMode = 'play' | 'sheet' | 'notes';

/** Where an open character is shown: Build, or one of Play's tabs. */
export type CharacterView = 'build' | SheetMode;

export type Route =
  | { readonly name: 'characters' }
  | { readonly name: 'sheet'; readonly id: string }
  /** The creation wizard, on a draft character not yet in the library. */
  | { readonly name: 'create'; readonly id: string }
  /** Level-up and build editing of a library character. */
  | { readonly name: 'build'; readonly id: string }
  /** Campaign profiles: books, homebrew and optional rules; `id` opens one for editing. */
  | { readonly name: 'profiles'; readonly id?: string }
  | { readonly name: 'settings' }
  | { readonly name: 'about' };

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

export interface BuildState {
  readonly status: 'loading' | 'ready' | 'failed';
  readonly view?: BuildView;
  readonly error?: string;
}

/** The sample homebrew the app ships (the owner's campaign examples), as `scripts/bundle-content.ts` writes it. */
export interface SampleHomebrew {
  readonly directory: string;
  readonly files: ReadonlyArray<HomebrewSourceText>;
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
  /** Every homebrew pack in the library's `homebrew/` folder, loaded or not, with its problems. */
  readonly homebrew: ReadonlyArray<HomebrewPackStatus>;
  /** Problems with library files and content; shown, never swallowed. */
  readonly issues: ReadonlyArray<Issue>;
  readonly route: Route;
  readonly sheets: Readonly<Record<string, SheetState>>;
  readonly builds: Readonly<Record<string, BuildState>>;
  /** The character the creation wizard is building this session (it is in the library from the start). */
  readonly creating: string | undefined;
  /** The save status of each character's file; a failed save keeps its message until the next one works. */
  readonly saves: Readonly<Record<string, SaveState>>;
  /** The save status of `library.json` (campaign profiles, the start-up character). */
  readonly librarySave: SaveState;
  /** Play's tab: Play, Sheet or Notes; kept while in Build, so Play comes back to it. */
  readonly sheetMode: SheetMode;
  /** The mode used last; a character opened without a view, and the start-up character, open in it (Play in its tab). */
  readonly lastMode: CharacterMode;
  readonly metrics: Metrics;
  readonly busy: string | undefined;
  readonly fatal: string | undefined;

  start(): Promise<void>;
  chooseLibrary(): Promise<void>;
  forgetLibrary(): Promise<void>;
  navigate(route: Route): void;
  /** Opens a character in `view`: Build, or one of Play's tabs; absent, the mode used last (Play in the tab used last). */
  openCharacter(id: string, view?: CharacterView): void;
  /** Opens a character in a mode: Build, or Play in the tab used last. */
  openMode(id: string, mode: CharacterMode): void;
  /** Opens a character's sheet page in its current mode (Sheet, Play or Notes). */
  openSheet(id: string): void;
  /** Makes `id` the character opened when the app starts (only one can be), or clears it with `on` false. */
  setStartCharacter(id: string, on: boolean): Promise<void>;
  createCharacter(request: GenerateRequest, profile?: string): Promise<string>;
  importCharacter(text: string, profile?: string): Promise<{ id: string; warnings: ReadonlyArray<string>; embedded: ReadonlyArray<EmbeddedPackOffer> }>;
  markSheetPainted(id: string): void;

  /** What a proposed version of a profile would do to its characters (nothing is changed). */
  profileImpact(profile: CampaignProfile): Promise<ProfileImpact>;
  /** What moving a character to another profile would do to it. */
  moveImpact(id: string, profile: string): Promise<ProfileImpact>;
  /** Saves an edited profile (refused while it is locked); its characters are worked out again. */
  saveProfile(profile: CampaignProfile): Promise<void>;
  /** A new profile named `name`, a copy of `from` when given (its lock off); returns its id. */
  createProfile(name: string, from?: string): Promise<string>;
  /** Locks or unlocks a profile. */
  setProfileLocked(id: string, locked: boolean): Promise<void>;
  /** The profile new characters go to. */
  setDefaultProfile(id: string): Promise<void>;
  /** Deletes a profile; its characters move to `reassignTo` first, and it is refused when it has some and none is given. */
  deleteProfile(id: string, reassignTo?: string): Promise<void>;
  /** Moves a character to another profile; the file is written at once. */
  moveCharacter(id: string, profile: string): Promise<void>;

  /** Sets a character's note sections; written at once. */
  setNotes(id: string, sections: ReadonlyArray<NoteSection>): Promise<void>;
  /** Sets or (with empty text) removes the note on a pick, item, spell or custom entry; written at once. */
  setEntryNote(id: string, key: string, text: string): Promise<void>;
  /** Sets a character's custom entries; written at once. */
  setCustomEntries(id: string, entries: ReadonlyArray<CustomEntry>): Promise<void>;
  /** What a manual adjustment can target on this character's sheet. */
  adjustmentTargets(id: string): Promise<ReadonlyArray<AdjustmentTarget>>;
  /** Labelled manual adjustments; written at once. */
  addAdjustment(id: string, input: AdjustmentInput): Promise<void>;
  toggleAdjustment(id: string, adjustment: string, enabled: boolean): Promise<void>;
  removeAdjustment(id: string, adjustment: string): Promise<void>;

  /** Starts the creation wizard on a new character in `profile` (the default one when absent), written at once. */
  startWizard(profile?: string): Promise<void>;
  /** Leaves the wizard for the new character's sheet (everything is already saved). */
  finishWizard(): Promise<void>;
  /** Deletes the character the wizard was building (a last copy stays in the history). */
  cancelWizard(): Promise<void>;
  /** Opens the level-up / build page of a library character. */
  openBuild(id: string): void;

  /** One edit through the engine. `save`: write the file at once (sheet edits); otherwise shortly after (build edits). */
  edit(id: string, patch: CharacterPatch, options?: { readonly save?: boolean }): Promise<EditResult>;
  /** One play edit (Hit Points, a condition, a slot, an item's mode), logged for undo and saved shortly after. */
  playEdit(id: string, command: PlayCommand): Promise<EditResult>;
  /** Damage of one type, with the character's weaknesses and resistances applied by the engine. */
  damage(id: string, request: DamageRequest): Promise<DamageResult>;
  /** Takes back the last edit of this session (play, build or sheet); saved shortly after. */
  undo(id: string): Promise<EditResult>;
  redo(id: string): Promise<EditResult>;
  setTrackers(id: string, trackers: ReadonlyArray<Tracker>): Promise<EditResult>;
  setTrackerHeld(id: string, tracker: string, held: number): Promise<EditResult>;
  /** Daily preparations with the day's item modes and prepared spells, as one edit. */
  dailyPreparations(id: string, request: DailyPreparationsRequest): Promise<EditResult>;
  /** What daily preparations asks about: item modes and prepared slots, with their options. */
  preparation(id: string): Promise<PreparationView>;
  /** Writes pending saves now (before the app closes, or anything else writes the file). */
  flushSaves(): Promise<void>;
  /** The saved versions of a character's file, oldest first. */
  historyOf(id: string): Promise<ReadonlyArray<string>>;
  /** The text of a kept version of a character's file. */
  readVersion(id: string, version: string): Promise<string>;
  /** Puts an earlier version back; the current text goes into the history first, so this can be undone. */
  restoreVersion(id: string, version: string): Promise<void>;
  renameCharacter(id: string, name: string): Promise<void>;
  duplicateCharacter(id: string): Promise<string>;
  deleteCharacter(id: string): Promise<void>;

  /** Reads the library's homebrew folder again and reloads it; open sheets and builds are worked out again. */
  reloadHomebrew(): Promise<void>;
  /** Writes the shipped sample homebrew into `homebrew/` and reloads. */
  importSampleHomebrew(sample?: SampleHomebrew): Promise<void>;
  /** Writes a homebrew pack carried by an imported character file into `homebrew/` and reloads. */
  saveEmbeddedHomebrew(offer: EmbeddedPackOffer): Promise<void>;

  loadSheet(id: string): Promise<void>;
  loadBuild(id: string): Promise<void>;
}

export type SaveState =
  | { readonly status: 'pending' | 'saving' | 'saved' }
  | { readonly status: 'failed'; readonly error: string };

/** How long after the last build or play edit its file is written. */
export const SAVE_DELAY_MS = 600;

/** The mode used last (Build or Play) and Play's tab, kept by the webview. */
const MODE_KEY = 'pf2e-cm.character-mode';
const PLAY_TAB_KEY = 'pf2e-cm.play-view';
/** Before the two modes: the view used last (Build, Sheet, Play or Notes), and before that the sheet page's mode. */
const OLD_VIEW_KEYS = ['pf2e-cm.character-view', 'pf2e-cm.sheet-mode'] as const;
export const SAMPLE_HOMEBREW_FILE = 'samples/our-campaign.json';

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

function isTab(value: unknown): value is SheetMode {
  return value === 'sheet' || value === 'play' || value === 'notes';
}

function stored(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** The view kept by an older version, if any. */
function oldView(): string | null {
  return OLD_VIEW_KEYS.map(stored).find((value) => value !== null) ?? null;
}

/** The mode used last; Play the first time. */
function storedMode(): CharacterMode {
  const mode = stored(MODE_KEY) ?? oldView();

  return mode === 'build' ? 'build' : 'play';
}

/** Play's tab used last; Play the first time. */
function storedTab(): SheetMode {
  const tab = stored(PLAY_TAB_KEY) ?? oldView();

  return isTab(tab) ? tab : 'play';
}

function remember(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // Remembering the mode is a convenience; without storage characters open in Play.
  }
}

/** Fetches the sample homebrew shipped with the app (under the content bundles). */
async function fetchSample(): Promise<SampleHomebrew> {
  const base = typeof import.meta.env === 'undefined' ? '/' : import.meta.env.BASE_URL;
  const response = await fetch(`${base}content/${SAMPLE_HOMEBREW_FILE}`);

  if (!response.ok) {
    throw new Error(`The sample homebrew is missing from this build (HTTP ${response.status})`);
  }

  return (await response.json()) as SampleHomebrew;
}

export const useApp = create<AppState>()((set, get) => {
  const contentIssues = (issues: ReadonlyArray<ContentIssue>): Array<Issue> =>
    issues.map((issue) => ({ source: issue.source, message: issue.message }));

  /** Edits run one at a time: each reads the version the one before wrote. */
  let queue: Promise<unknown> = Promise.resolve();
  /** Saves waiting for their delay, by character, with the kind of edit that keeps the most history. */
  const pendingSaves = new Map<string, { readonly timer: ReturnType<typeof setTimeout>; readonly history: 'build' | 'throttled' }>();

  function setSave(id: string, state: SaveState): void {
    set((current) => ({ saves: { ...current.saves, [id]: state } }));
  }

  /** Writes a character's pending edits now: the file text the engine has, with throttled history. */
  async function saveNow(id: string): Promise<void> {
    const pending = pendingSaves.get(id);

    if (pending === undefined) {
      return;
    }

    clearTimeout(pending.timer);
    pendingSaves.delete(id);
    setSave(id, { status: 'saving' });

    try {
      const text = await deps().engine.call('fileText', id);
      await write(id, text, { history: pending.history });
    } catch (error) {
      setSave(id, { status: 'failed', error: describe(error) });
      throw error;
    }
  }

  /** Saves a character after `SAVE_DELAY_MS` without another edit. Build edits keep history versions more often. */
  function scheduleSave(id: string, kind: 'build' | 'play'): void {
    if (fileOf(id) === undefined) {
      return;
    }

    const previous = pendingSaves.get(id);
    clearTimeout(previous?.timer);
    pendingSaves.set(id, {
      timer: setTimeout(() => {
        void serial(async () => saveNow(id)).catch(() => undefined);
      }, SAVE_DELAY_MS),
      history: kind === 'build' || previous?.history === 'build' ? 'build' : 'throttled',
    });
    setSave(id, { status: 'pending' });
  }

  /** Writes every pending save; failures are kept in `saves` and thrown. */
  async function flushPending(): Promise<void> {
    for (const id of [...pendingSaves.keys()]) {
      await saveNow(id);
    }
  }

  /** A play edit's result: summary and views now, the file shortly. */
  async function playApplied(id: string, result: EditResult): Promise<EditResult> {
    updateSummary(result.summary);
    scheduleSave(id, 'play');
    await refresh(id);

    return result;
  }

  function serial<T>(task: () => Promise<T>): Promise<T> {
    const next = queue.then(task, task);
    queue = next.catch(() => undefined);

    return next;
  }

  function requireLibrary(): Library {
    const { library } = get();

    if (library === undefined) {
      throw new Error('No library is open');
    }

    return library;
  }

  function fileOf(id: string): string | undefined {
    return get().characters.find((character) => character.summary.id === id)?.fileName;
  }

  function updateSummary(summary: CharacterSummary): void {
    set((state) => ({
      characters: state.characters.map((character) => (character.summary.id === summary.id ? { ...character, summary } : character)),
    }));
  }

  /** Reads the library's homebrew and hands it to the engine with the enabled books. */
  async function configure(library: Library, settings: LibrarySettings): Promise<{ issues: Array<Issue>; index: BundleIndex }> {
    const homebrew = await library.listHomebrew();
    const configured = await deps().engine.call('configure', { profiles: settings.profiles, defaultProfile: settings.defaultProfile, homebrew });
    set({ homebrew: configured.homebrew });

    return { issues: contentIssues(configured.issues), index: configured.index };
  }

  /** Reads the library: settings, homebrew and characters, then the engine loads what they need. */
  async function open(library: Library): Promise<void> {
    set({ phase: 'opening', library, libraryProblem: undefined, characters: [], sheets: {}, builds: {}, issues: [], saves: {}, creating: undefined });
    const issues: Array<Issue> = [];

    try {
      let settings: LibrarySettings = DEFAULT_SETTINGS;
      let upgradedFrom: number | undefined;

      try {
        const read = readSettingsFile(await library.readSettings());
        settings = read.settings;
        upgradedFrom = read.upgradedFrom;
      } catch (error) {
        issues.push({ source: 'library.json', message: `${describe(error)} — using a default profile with the default books; the file is left as it is` });
      }

      const files = await library.listCharacters();

      if (upgradedFrom === 1) {
        // Homebrew used to be enabled per character: the default profile allows every pack a character used.
        settings = withCharacterHomebrew(settings, files.map((file) => characterHomebrew(file.text)));
      }

      if (upgradedFrom !== undefined) {
        await library.writeSettings(writeSettings(settings));
      }

      const configured = await configure(library, settings);
      issues.push(...configured.issues);
      const hydrated = await deps().engine.call('hydrate', files);
      issues.push(...hydrated.issues.map((issue) => ({ source: `characters/${issue.fileName}`, message: issue.message })));

      set({
        phase: 'ready',
        settings,
        index: configured.index,
        characters: hydrated.characters,
        issues,
        metrics: { ...get().metrics, libraryReadyAt: performance.now(), libraryContent: hydrated.timing },
      });

      // The character marked "Open this character when the app starts", in the view used last.
      const start = hydrated.characters.find((character) => character.fileName === settings.startCharacter);

      if (start !== undefined) {
        get().openCharacter(start.summary.id);
      } else if (settings.startCharacter !== undefined) {
        issues.push({ source: 'library.json', message: `The start-up character, characters/${settings.startCharacter}, is not in the library` });
        set({ issues });
      }
    } catch (error) {
      set({ phase: 'failed', fatal: describe(error), issues });
    }
  }

  function takenNames(): Set<string> {
    return new Set(get().characters.map((character) => character.fileName));
  }

  async function saveNew(summary: CharacterSummary, text: string): Promise<LibraryCharacter> {
    const library = requireLibrary();
    const fileName = characterFileName(summary.name, takenNames());
    await library.saveCharacter(fileName, text);
    const added = { fileName, summary };
    set((state) => ({ characters: [...state.characters, added] }));

    return added;
  }

  /** Writes a library character's file. */
  async function write(id: string, text: string, options?: SaveOptions): Promise<void> {
    const fileName = fileOf(id);

    if (fileName === undefined) {
      return;
    }

    await requireLibrary().saveCharacter(fileName, text, options);
    setSave(id, { status: 'saved' });
  }

  /** Works out the sheet and build again for `id`, where they are shown. */
  async function refresh(id: string): Promise<void> {
    const { sheets, builds, route } = get();
    const build = builds[id] !== undefined;
    const sheet = sheets[id] !== undefined || (route.name === 'sheet' && route.id === id) || route.name === 'create' || route.name === 'build';
    // The worker answers in order. In Build, the build first, so a pick shows in its cell before the sheet is worked
    // out; in Play, the sheet first, and the build after it only for the Build button's count of open choices.
    const playing = route.name === 'sheet';
    const wanted: Array<Promise<void>> = [];

    if (playing && sheet) {
      wanted.push(get().loadSheet(id));
    }

    if (build) {
      wanted.push(get().loadBuild(id));
    }

    if (!playing && sheet) {
      wanted.push(get().loadSheet(id));
    }

    await Promise.all(wanted);
  }

  /** Applies an edit's result: summary, file (now, or shortly for build edits), views. */
  async function applied(id: string, result: EditResult, save: boolean): Promise<EditResult> {
    updateSummary(result.summary);

    if (fileOf(id) !== undefined) {
      if (save) {
        // Written whole: build or play edits waiting for their delay go with it.
        clearTimeout(pendingSaves.get(id)?.timer);
        pendingSaves.delete(id);
        await write(id, result.text);
      } else {
        scheduleSave(id, 'build');
      }
    }

    await refresh(id);

    return result;
  }

  /** Writes `library.json` with `settings` (only), keeping its save status. */
  async function writeLibrarySettings(settings: LibrarySettings): Promise<void> {
    set({ librarySave: { status: 'saving' } });

    try {
      await requireLibrary().writeSettings(writeSettings(settings));
      set({ settings, librarySave: { status: 'saved' } });
    } catch (error) {
      set({ librarySave: { status: 'failed', error: describe(error) } });
      throw error;
    }
  }

  /** Writes `library.json` with `settings`, hands the profiles to the engine and works open sheets and builds out again. */
  async function writeProfiles(settings: LibrarySettings): Promise<void> {
    // Checked before anything changes: an invalid profile is refused with zod's message.
    writeSettings(settings);

    await serial(async () => {
      await deps().engine.call('setProfiles', settings.profiles, settings.defaultProfile);
      await writeLibrarySettings(settings);
      const summaries = await Promise.all(get().characters.map(async (character) => deps().engine.call('summary', character.summary.id).catch(() => character.summary)));
      set((state) => ({ characters: state.characters.map((character) => summaries.find((summary) => summary.id === character.summary.id) === undefined ? character : { ...character, summary: summaries.find((summary) => summary.id === character.summary.id) ?? character.summary }) }));
    });

    const ids = new Set([...Object.keys(get().sheets), ...Object.keys(get().builds)]);
    await Promise.all([...ids].map(async (id) => refresh(id)));
  }

  return {
    phase: 'starting',
    storageKind: 'unknown',
    library: undefined,
    libraryProblem: undefined,
    settings: DEFAULT_SETTINGS,
    index: undefined,
    characters: [],
    homebrew: [],
    issues: [],
    route: { name: 'characters' },
    sheets: {},
    builds: {},
    creating: undefined,
    saves: {},
    librarySave: { status: 'saved' },
    sheetMode: storedTab(),
    lastMode: storedMode(),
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
      set({ phase: 'no-library', library: undefined, characters: [], sheets: {}, builds: {}, route: { name: 'characters' } });
    },

    navigate(route) {
      set({ route });
    },

    openMode(id, mode) {
      get().openCharacter(id, mode === 'build' ? 'build' : get().sheetMode);
    },

    openCharacter(id, view = get().lastMode === 'build' ? 'build' : get().sheetMode) {
      const mode: CharacterMode = view === 'build' ? 'build' : 'play';
      remember(MODE_KEY, mode);
      set({ lastMode: mode });

      if (view === 'build') {
        if (get().creating === id) {
          set({ route: { name: 'create', id } });
          void get().loadBuild(id);
        } else {
          get().openBuild(id);
        }

        return;
      }

      remember(PLAY_TAB_KEY, view);
      set({ sheetMode: view });
      get().openSheet(id);
    },

    openSheet(id) {
      set({ route: { name: 'sheet', id } });

      if (get().sheets[id]?.status !== 'ready') {
        void get().loadSheet(id);
      }
    },

    async setStartCharacter(id, on) {
      const fileName = fileOf(id);

      if (fileName === undefined) {
        throw new Error('The character is not in the library');
      }

      const { settings } = get();
      const { startCharacter: _previous, ...rest } = settings;
      await serial(async () => writeLibrarySettings(on ? { ...rest, startCharacter: fileName } : settings.startCharacter === fileName ? rest : settings));
    },

    async loadSheet(id) {
      const requestedAt = performance.now();
      set((state) => ({ sheets: { ...state.sheets, [id]: { ...state.sheets[id], status: state.sheets[id]?.result === undefined ? 'loading' : 'ready', requestedAt } } }));

      try {
        const result = await deps().engine.call('sheet', id);
        set((state) => ({ sheets: { ...state.sheets, [id]: { status: 'ready', result, requestedAt } } }));
      } catch (error) {
        set((state) => ({ sheets: { ...state.sheets, [id]: { status: 'failed', error: describe(error), requestedAt } } }));
      }
    },

    async loadBuild(id) {
      set((state) => ({ builds: { ...state.builds, [id]: { ...state.builds[id], status: state.builds[id]?.view === undefined ? 'loading' : 'ready' } } }));

      try {
        const view = await deps().engine.call('build', id);
        set((state) => ({ builds: { ...state.builds, [id]: { status: 'ready', view } } }));
      } catch (error) {
        set((state) => ({ builds: { ...state.builds, [id]: { status: 'failed', error: describe(error) } } }));
      }
    },

    async createCharacter(request, profile) {
      set({ busy: 'Creating character…' });

      try {
        const created = await deps().engine.call('generate', request, profile ?? get().settings.defaultProfile);
        const added = await saveNew(created.summary, created.text);
        get().openSheet(added.summary.id);

        return added.summary.id;
      } finally {
        set({ busy: undefined });
      }
    },

    async importCharacter(text, profile) {
      set({ busy: 'Importing character…' });

      try {
        const imported = await deps().engine.call('importFile', text, profile);
        const added = await saveNew(imported.summary, imported.text);

        return { id: added.summary.id, warnings: imported.warnings, embedded: imported.embedded };
      } finally {
        set({ busy: undefined });
      }
    },

    async profileImpact(profile) {
      return serial(async () => deps().engine.call('profileImpact', profile));
    },

    async moveImpact(id, profile) {
      return serial(async () => deps().engine.call('moveImpact', id, profile));
    },

    async saveProfile(profile) {
      const parsed = CampaignProfile.parse(profile);
      const current = get().settings.profiles.find((each) => each.id === parsed.id);

      if (current?.locked === true) {
        throw new Error(`The profile "${current.name}" is locked: unlock it to change it`);
      }

      await writeProfiles({
        ...get().settings,
        profiles: current === undefined ? [...get().settings.profiles, parsed] : get().settings.profiles.map((each) => (each.id === parsed.id ? parsed : each)),
      });
    },

    async createProfile(name, from) {
      const { settings } = get();
      const source = from === undefined ? undefined : settings.profiles.find((each) => each.id === from);
      const id = profileIdFor(name, new Set(settings.profiles.map((each) => each.id)));
      const books = source?.books ?? settings.profiles.find((each) => each.id === settings.defaultProfile)?.books ?? [];
      const profile = CampaignProfile.parse({ ...(source ?? {}), id, name, books, locked: false });
      await writeProfiles({ ...settings, profiles: [...settings.profiles, profile] });

      return id;
    },

    async setProfileLocked(id, locked) {
      const { settings } = get();
      await writeProfiles({ ...settings, profiles: settings.profiles.map((each) => (each.id === id ? { ...each, locked } : each)) });
    },

    async setDefaultProfile(id) {
      const { settings } = get();

      if (!settings.profiles.some((each) => each.id === id)) {
        throw new Error(`No profile ${id}`);
      }

      await writeProfiles({ ...settings, defaultProfile: id });
    },

    async deleteProfile(id, reassignTo) {
      const { settings, characters } = get();
      const profile = settings.profiles.find((each) => each.id === id);

      if (profile === undefined) {
        return;
      }

      if (settings.profiles.length === 1) {
        throw new Error('A library keeps at least one profile');
      }

      const using = characters.filter((character) => character.summary.profile === id);

      if (using.length > 0) {
        if (reassignTo === undefined || reassignTo === id || !settings.profiles.some((each) => each.id === reassignTo)) {
          throw new Error(`${using.length} character${using.length === 1 ? ' uses' : 's use'} "${profile.name}": move ${using.length === 1 ? 'it' : 'them'} to another profile first`);
        }

        for (const character of using) {
          await get().moveCharacter(character.summary.id, reassignTo);
        }
      }

      const remaining = settings.profiles.filter((each) => each.id !== id);
      const defaultProfile = settings.defaultProfile === id ? (reassignTo ?? remaining[0]?.id ?? '') : settings.defaultProfile;
      await writeProfiles({ ...settings, profiles: remaining, defaultProfile });
    },

    async moveCharacter(id, profile) {
      await serial(async () => {
        await flushPending();
        // Written at once, as a play save is: unsaved build edits go with it.
        await applied(id, await deps().engine.call('setProfile', id, profile), true);
      });
    },

    async setNotes(id, sections) {
      await serial(async () => applied(id, await deps().engine.call('setNotes', id, sections), true));
    },

    async setEntryNote(id, key, text) {
      await serial(async () => applied(id, await deps().engine.call('setEntryNote', id, key, text), true));
    },

    async setCustomEntries(id, entries) {
      await serial(async () => applied(id, await deps().engine.call('setCustomEntries', id, entries), true));
    },

    async adjustmentTargets(id) {
      return serial(async () => deps().engine.call('adjustmentTargets', id));
    },

    async addAdjustment(id, input) {
      await serial(async () => applied(id, await deps().engine.call('addAdjustment', id, input), true));
    },

    async toggleAdjustment(id, adjustment, enabled) {
      await serial(async () => applied(id, await deps().engine.call('toggleAdjustment', id, adjustment, enabled), true));
    },

    async removeAdjustment(id, adjustment) {
      await serial(async () => applied(id, await deps().engine.call('removeAdjustment', id, adjustment), true));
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

    async startWizard(profile) {
      const previous = get().creating;

      if (previous !== undefined && fileOf(previous) !== undefined) {
        set({ route: { name: 'create', id: previous } });

        return;
      }

      set({ busy: 'Starting a new character…' });

      try {
        // Saved at once, like every other edit: the new character is in the library from its first choice.
        const created = await serial(async () => {
          const draft = await deps().engine.call('createDraft', '', profile ?? get().settings.defaultProfile);
          await saveNew(draft.summary, draft.text);

          return draft.summary.id;
        });
        set({ creating: created, route: { name: 'create', id: created } });
        await Promise.all([get().loadBuild(created), get().loadSheet(created)]);
      } finally {
        set({ busy: undefined });
      }
    },

    async finishWizard() {
      const { creating } = get();

      if (creating === undefined) {
        return;
      }

      await get().flushSaves();
      set({ creating: undefined });
      get().openCharacter(creating, 'sheet');
    },

    async cancelWizard() {
      const { creating } = get();

      if (creating === undefined) {
        return;
      }

      await get().deleteCharacter(creating);
      set({ creating: undefined, route: { name: 'characters' } });
    },

    openBuild(id) {
      set({ route: { name: 'build', id } });
      void get().loadBuild(id);

      if (get().sheets[id]?.status !== 'ready') {
        void get().loadSheet(id);
      }
    },

    async edit(id, patch, options = {}) {
      return serial(async () => applied(id, await deps().engine.call('edit', id, patch), options.save === true));
    },

    async playEdit(id, command) {
      return serial(async () => playApplied(id, await deps().engine.call('playEdit', id, command)));
    },

    async damage(id, request) {
      return serial(async () => {
        const result = await deps().engine.call('damage', id, request);
        await playApplied(id, result);

        return result;
      });
    },

    async undo(id) {
      return serial(async () => playApplied(id, await deps().engine.call('undo', id)));
    },

    async redo(id) {
      return serial(async () => playApplied(id, await deps().engine.call('redo', id)));
    },

    async setTrackers(id, trackers) {
      return serial(async () => playApplied(id, await deps().engine.call('setTrackers', id, trackers)));
    },

    async setTrackerHeld(id, tracker, held) {
      return serial(async () => playApplied(id, await deps().engine.call('setTrackerHeld', id, tracker, held)));
    },

    async dailyPreparations(id, request) {
      return serial(async () => playApplied(id, await deps().engine.call('dailyPreparations', id, request)));
    },

    async preparation(id) {
      return serial(async () => deps().engine.call('preparation', id));
    },

    async flushSaves() {
      await serial(flushPending);
    },

    async historyOf(id) {
      const fileName = fileOf(id);

      return fileName === undefined ? [] : requireLibrary().historyOf(fileName);
    },

    async readVersion(id, version) {
      const fileName = fileOf(id);

      if (fileName === undefined) {
        throw new Error('The character is not in the library');
      }

      return requireLibrary().readHistory(fileName, version);
    },

    async restoreVersion(id, version) {
      const fileName = fileOf(id);

      if (fileName === undefined) {
        return;
      }

      await serial(async () => {
        await flushPending();
        const library = requireLibrary();
        const text = await library.readHistory(fileName, version);
        // The engine reads it first: a version that can no longer be read is refused before anything is written.
        const summary = await deps().engine.call('reload', id, text);
        await write(id, text);
        updateSummary(summary);
        await refresh(id);
      });
    },

    async renameCharacter(id, name) {
      const trimmed = name.trim();

      if (trimmed === '' || fileOf(id) === undefined) {
        return;
      }

      await serial(async () => {
        // The file name as it is now: a rename queued behind another one starts from the name that one gave.
        const from = fileOf(id);

        if (from === undefined) {
          return;
        }

        await flushPending();
        const library = requireLibrary();
        const result = await deps().engine.call('edit', id, { field: 'name', value: trimmed } as CharacterPatch);
        const taken = takenNames();
        taken.delete(from);
        const to = characterFileName(trimmed, taken);

        if (to !== from) {
          await library.renameCharacter(from, to);
          set((state) => ({ characters: state.characters.map((character) => (character.summary.id === id ? { ...character, fileName: to } : character)) }));

          if (get().settings.startCharacter === from) {
            await writeLibrarySettings({ ...get().settings, startCharacter: to });
          }
        }

        await applied(id, result, true);
      });
    },

    async duplicateCharacter(id) {
      const name = get().characters.find((character) => character.summary.id === id)?.summary.name ?? 'Character';

      return serial(async () => {
        await flushPending();
        const copy = await deps().engine.call('duplicate', id, `${name} (copy)`);
        const added = await saveNew(copy.summary, copy.text);

        return added.summary.id;
      });
    },

    async deleteCharacter(id) {
      const fileName = fileOf(id);

      if (fileName === undefined) {
        return;
      }

      await serial(async () => {
        clearTimeout(pendingSaves.get(id)?.timer);
        pendingSaves.delete(id);
        await requireLibrary().deleteCharacter(fileName);
        await deps().engine.call('discard', id);

        if (get().settings.startCharacter === fileName) {
          const { startCharacter: _gone, ...rest } = get().settings;
          await writeLibrarySettings(rest);
        }

        set((state) => {
          const { [id]: _sheet, ...sheets } = state.sheets;
          const { [id]: _build, ...builds } = state.builds;

          return {
            characters: state.characters.filter((character) => character.summary.id !== id),
            sheets,
            builds,
            route: state.route.name === 'characters' ? state.route : { name: 'characters' },
          };
        });
      });
    },

    async reloadHomebrew() {
      const library = requireLibrary();
      set({ busy: 'Reloading homebrew…' });

      try {
        await serial(async () => {
          const { issues } = await configure(library, get().settings);
          // Library-file problems stay; content and homebrew problems are replaced by the new ones.
          const kept = get().issues.filter((issue) => issue.source.startsWith('characters/') || issue.source === 'library.json');
          set({ issues: [...kept, ...issues] });
        });

        const ids = new Set([...Object.keys(get().sheets), ...Object.keys(get().builds)]);
        await Promise.all([...ids].map(async (id) => refresh(id)));
      } finally {
        set({ busy: undefined });
      }
    },

    async importSampleHomebrew(sample) {
      const files = sample ?? (await fetchSample());
      await requireLibrary().saveHomebrewSource(files.directory, files.files);
      await get().reloadHomebrew();
    },

    async saveEmbeddedHomebrew(offer) {
      await requireLibrary().saveHomebrewPack(offer.fileName, offer.text);
      await get().reloadHomebrew();
    },
  };
});

/** The engine, for read-only queries pages make themselves (a slot's options, an entry's details, the item list). */
export function engineClient(): EngineClient {
  return deps().engine;
}

/** The homebrew packs a character file's character uses (`character.packs`); none for a file that can't be read. */
function characterHomebrew(text: string): Array<string> {
  try {
    const packs = (JSON.parse(text) as { readonly character?: { readonly packs?: unknown } }).character?.packs;

    return Array.isArray(packs) ? packs.filter((pack): pack is string => typeof pack === 'string') : [];
  } catch {
    return [];
  }
}

export function initApp(adapter: StorageAdapter, client: EngineClient): void {
  storage = adapter;
  engine = client;
}
