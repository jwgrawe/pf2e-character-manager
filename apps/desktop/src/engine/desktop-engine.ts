/**
 * The desktop app's engine host: content, an in-memory character repository and the character application services,
 * answering in plain serialisable data. It runs inside the engine Web Worker (`engine.worker.ts`) and directly in
 * tests. It does no file I/O: the UI reads and writes the library through a `StorageAdapter` and hands file text here.
 *
 * Content is per character: the enabled books, the books its file names, and the homebrew packs enabled for it
 * (`document.packs`). Builder views (`build`, `options`, `detail`), the sheet's inventory and modes, and every edit go
 * through the character domain, so the app offers and accepts exactly what the engine does.
 */
import {
  CharacterService,
  GenerateCharacterService,
  InMemoryCharacterRepository,
  InMemoryEmbeddedHomebrew,
  PioneerFileService,
  PlayService,
} from '@pioneer/character/application';
import type { CharacterContentSource } from '@pioneer/character/application';
import {
  ANCESTRY_SLOT,
  BACKGROUND_SLOT,
  Character,
  CharacterCommand,
  CharacterId,
  CharacterName,
  CharacterPatchSchema,
  characterStatisticInputs,
  characterStatistics,
  characterStrikeRules,
  CLASS_SLOT,
  characterDefences,
  currentHitPoints,
  HERITAGE_SLOT,
  isPreparedSlotKey,
  itemContent,
  PlayCommandSchema,
  PlayStateSchema,
  preparedReads,
  preparedSlots,
  slotContent,
  TrackersSchema,
  trackerUseKey,
} from '@pioneer/character/domain';
import type {
  CharacterDocument,
  CharacterPatch,
  GenerateCharacterBody,
  PlayCommand,
  PlayState,
  SlotContent,
  Tracker,
} from '@pioneer/character/domain';
import { ContentReference, readPioneerCharacter } from '@pioneer/interop/pioneer';
import { applyDamage, cryptoRandom, DiceExpressionText, parseDiceExpression, rollDice } from '@pioneer/rules/dice';
import { damageTargetOf, deriveStrikes } from '@pioneer/rules/engine';
import type { ContentRegistry, ContentSource } from '@pioneer/rules/rule-elements';
import { AncestryId, ContentId, PackId } from '@pioneer/rules/sdk';
import type { Selector } from '@pioneer/rules/sdk';
import { newId, systemClock, UserId } from '@pioneer/shared/kernel';
import type { Clock } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { buildSlots, entryPackIndex, slotOptions } from './build-view';
import type { BuildContext, OptionView, SlotView } from './build-view';
import { BundledContent } from './content-loader';
import type { BundleFetcher, ContentIssue, LoadTiming } from './content-loader';
import type { BundleIndex } from './content-index';
import type { HomebrewItem, HomebrewPackStatus } from './homebrew-sources';
import { inventoryView, shopItems, spellListViews, toggleViews } from './inventory-view';
import type { InventoryView, ShopItemView, SpellListView, ToggleView } from './inventory-view';
import { englishMessage } from './messages';
import { playLabel } from './play-labels';
import { playView } from './play-view';
import type { PlayView } from './play-view';
import { richTextView } from './rich-text-view';
import type { BlockView } from './rich-text-view';
import {
  attributeViews,
  failedStatistics,
  humanise,
  nameIndex,
  skillViews,
  statView,
  strikeView,
} from './sheet-view';
import type { SheetView, SpellcastingView, ViewContext } from './sheet-view';

/** The one local user: a desktop library has a single owner, so every character belongs to it. */
export const LOCAL_USER = UserId.parse('00000000-0000-4000-8000-00000000d35c');

export interface CharacterSummary {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly ancestry: string | undefined;
  readonly heritage: string | undefined;
  readonly background: string | undefined;
  readonly className: string | undefined;
  /** The packs the character's file names content from (official books and homebrew). */
  readonly packs: ReadonlyArray<string>;
  /** The homebrew packs enabled for the character. */
  readonly homebrew: ReadonlyArray<string>;
}

/** A character file the library holds. */
export interface CharacterFileText {
  readonly fileName: string;
  readonly text: string;
}

export interface FileIssue {
  readonly fileName: string;
  readonly message: string;
}

export interface ConfigureRequest {
  readonly books: ReadonlyArray<string>;
  readonly homebrew: ReadonlyArray<HomebrewItem>;
}

export interface ConfigureResult {
  readonly index: BundleIndex;
  readonly issues: ReadonlyArray<ContentIssue>;
  /** Every homebrew pack the library holds, loaded or not, with its problems. */
  readonly homebrew: ReadonlyArray<HomebrewPackStatus>;
}

export interface HydrateResult {
  /** Each loaded character with the file it came from. */
  readonly characters: ReadonlyArray<{ readonly fileName: string; readonly summary: CharacterSummary }>;
  readonly issues: ReadonlyArray<FileIssue>;
  /** How the content for the library's books loaded. */
  readonly timing: LoadTiming;
}

/** A homebrew pack a character file carries, which the library does not have. */
export interface EmbeddedPackOffer {
  readonly id: string;
  readonly title: string;
  readonly entries: number;
  /** The pack as a library file (`homebrew/<id>.json`). */
  readonly fileName: string;
  readonly text: string;
}

/** A new character and the file text to save for it. */
export interface SavedCharacter {
  readonly summary: CharacterSummary;
  readonly text: string;
  /** Warnings about the import: content the file names that no loaded pack has, embedded homebrew. */
  readonly warnings: ReadonlyArray<string>;
  /** Embedded homebrew packs the library lacks, offered for saving into `homebrew/`. */
  readonly embedded: ReadonlyArray<EmbeddedPackOffer>;
}

/** What an edit did: the character's new summary and file text, and the picks it cleared downstream. */
export interface EditResult {
  readonly summary: CharacterSummary;
  readonly text: string;
  readonly cleared: ReadonlyArray<string>;
}

export interface GenerateRequest {
  readonly name?: string;
  readonly role?: string;
  readonly seed?: number;
}

export interface SheetTiming {
  readonly load: LoadTiming;
  readonly deriveMs: number;
}

export interface SheetResult {
  readonly view: SheetView;
  readonly timing: SheetTiming;
  readonly contentIssues: ReadonlyArray<ContentIssue>;
  readonly hitPoints: { readonly current: number | undefined; readonly max: number | undefined; readonly temp: number };
  readonly inventory: InventoryView;
  readonly toggles: ReadonlyArray<ToggleView>;
  readonly spells: ReadonlyArray<SpellListView>;
  /** The "at the table" view: Hit Points, conditions, slots, points, uses. */
  readonly play: PlayView;
  /** This session's play edits, newest last, and whether they can be undone or redone. */
  readonly log: PlayLogView;
}

export interface PlayLogView {
  readonly entries: ReadonlyArray<{ readonly label: string; readonly at: string }>;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** The label of the edit Undo takes back, and the one Redo makes again. */
  readonly undo?: string;
  readonly redo?: string;
}

/** Damage as the table gives it: an amount of one type, before the character's immunities, weaknesses and resistances. */
export interface DamageRequest {
  readonly amount: number;
  /** A damage type (`fire`, `slashing`…); untyped when absent. */
  readonly type?: string;
  /** Persistent damage is a condition, not taken now; only immediate damage is applied here. */
  readonly critical?: boolean;
}

export interface DamageResult extends EditResult {
  /** What was taken after immunities, weaknesses and resistances, and why it differs from the amount. */
  readonly taken: number;
  readonly lines: ReadonlyArray<string>;
}

/** One prepared slot daily preparations can change, with what it may hold. */
export interface PreparationSlotView {
  readonly slot: string;
  readonly entry: string;
  readonly rank: string;
  /** The pool the slot is kept in (a wizard's curriculum slot), in words; undefined for one of the entry's own. */
  readonly pool: string | undefined;
  readonly current: string | undefined;
  readonly currentName: string | undefined;
  readonly options: ReadonlyArray<{ readonly value: string; readonly label: string }>;
}

/** What daily preparations asks about: item modes (an item's daily mode) and the spells to prepare. */
export interface PreparationView {
  readonly modes: ReadonlyArray<ToggleView>;
  readonly prepared: ReadonlyArray<PreparationSlotView>;
}

export interface DailyPreparationsRequest {
  /** Item modes to set before preparing, by toggle key. */
  readonly modes?: ReadonlyArray<{ readonly toggle: string; readonly on: boolean; readonly suboption?: string }>;
  /** Prepared slots to change. */
  readonly prepared?: ReadonlyArray<{ readonly slot: string; readonly selection: string }>;
}

export interface BuildView {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  /** Every slot from 1st to 20th level, each at the level it opens. */
  readonly slots: ReadonlyArray<SlotView>;
  /** Picks kept for slots the character no longer has. */
  readonly hidden: ReadonlyArray<SlotView>;
  /** Open slots at or below the character's level, and picks that need re-selection. */
  readonly open: number;
  readonly invalid: number;
  /** The homebrew packs enabled for the character, and those the library could add. */
  readonly homebrew: { readonly enabled: ReadonlyArray<string>; readonly available: ReadonlyArray<{ readonly id: string; readonly title: string }> };
  readonly issues: ReadonlyArray<string>;
}

export interface EntryDetailView {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly level: number | undefined;
  readonly rarity: string | undefined;
  readonly traits: ReadonlyArray<string>;
  readonly source: string | undefined;
  readonly homebrew: boolean;
  readonly facts: ReadonlyArray<{ readonly label: string; readonly value: string }>;
  readonly description: ReadonlyArray<BlockView>;
}

/** The pack ids a Pioneer character file names content from (`{ "source": <pack>, "slug": … }`). */
export function referencedPacks(json: unknown): Set<string> {
  const packs = new Set<string>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (value !== null && typeof value === 'object') {
      const reference = ContentReference.safeParse(value);

      if (reference.success) {
        packs.add(String(reference.data.source));
      } else {
        Object.values(value).forEach(visit);
      }
    }
  };

  visit((json as { readonly character?: unknown } | undefined)?.character ?? json);

  return packs;
}

function messageOf(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ');
  }

  if (error !== null && typeof error === 'object' && 'issues' in error && Array.isArray(error.issues)) {
    // The kernel's ValidationError: field issues carrying message descriptors.
    return (error.issues as ReadonlyArray<{ readonly message?: { readonly key: string; readonly params?: never } }>)
      .map((issue) => (issue.message === undefined ? 'invalid' : englishMessage(issue.message)))
      .join('; ');
  }

  return error instanceof Error ? error.message : String(error);
}

type Loaded = Awaited<ReturnType<BundledContent['registry']>>;

const ATTRIBUTE_NAMES: Readonly<Record<string, string>> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

/** The most registries kept: one per distinct content set (characters with the same books and homebrew share one). */
const REGISTRY_CACHE = 8;

/** The most play edits a character's session log keeps for undo. */
const PLAY_LOG_MAX = 50;

interface PlayLogEntry {
  readonly label: string;
  readonly at: string;
  /** The character as it was before the edit (play state and build: daily preparations may change prepared spells). */
  readonly before: CharacterDocument;
  /** The character as the edit left it, for Redo. */
  readonly after: CharacterDocument;
}

interface PlayLog {
  readonly done: Array<PlayLogEntry>;
  readonly undone: Array<PlayLogEntry>;
}

export class DesktopEngine {
  readonly #content: BundledContent;
  readonly #clock: Clock;
  readonly #repository = new InMemoryCharacterRepository();
  readonly #homebrewStore = new InMemoryEmbeddedHomebrew();
  /** Packs each character's file names (official and homebrew), as read. */
  readonly #characterPacks = new Map<string, ReadonlySet<string>>();
  #books: ReadonlyArray<string> = [];
  #official = new Set<string>();
  #homebrew: ReadonlyArray<HomebrewPackStatus> = [];
  readonly #registries = new Map<string, Promise<Loaded>>();
  #nameCache: { registry: ContentRegistry; names: ReadonlyMap<string, string> } | undefined;
  /** Each character's play edits this session, for the log and undo. */
  readonly #playLogs = new Map<string, PlayLog>();
  /** The last build timeline worked out per character, for the document (play state aside) and registry it read. */
  readonly #timelines = new Map<string, { readonly key: string; readonly registry: ContentRegistry; readonly result: ReturnType<typeof buildSlots> }>();

  public constructor(fetcher: BundleFetcher, clock: Clock = systemClock) {
    this.#content = new BundledContent(fetcher);
    this.#clock = clock;
  }

  /** Sets the enabled books and loads the library's homebrew (compiled packs and sources). */
  public async configure({ books, homebrew }: ConfigureRequest): Promise<ConfigureResult> {
    const index = await this.#content.index();
    this.#official = new Set(index.packs.map((pack) => pack.id));
    const issues: Array<ContentIssue> = books
      .filter((book) => !this.#official.has(book))
      .map((book) => ({ source: book, message: 'Enabled in settings, but this build has no such book' }));

    this.#books = books.filter((book) => this.#official.has(book));
    this.#homebrew = await this.#content.loadHomebrew(homebrew);
    this.#registries.clear();

    for (const status of this.#homebrew) {
      for (const problem of status.problems) {
        issues.push({
          source: problem.file,
          message: [problem.entry, problem.path].filter((part) => part !== undefined && part !== '').join(' › ') + (problem.entry === undefined && problem.path === undefined ? problem.message : `: ${problem.message}`),
        });
      }
    }

    return { index, issues, homebrew: this.#homebrew };
  }

  /** The homebrew pack ids that loaded. */
  #loadedHomebrew(): Set<string> {
    return new Set(this.#content.homebrewPacks().map((pack) => String(pack.id)));
  }

  /** A registry over the official packs `official` names and the homebrew packs `homebrew` names, cached. */
  async #registry(official: Iterable<string>, homebrew: Iterable<string>): Promise<Loaded> {
    const books = [...new Set(official)].filter((id) => this.#official.has(id)).toSorted();
    const loaded = this.#loadedHomebrew();
    const brewed = [...new Set(homebrew)].filter((id) => loaded.has(id)).toSorted();
    const key = `${books.join(',')}|${brewed.join(',')}`;
    let pending = this.#registries.get(key);

    if (pending === undefined) {
      pending = this.#content.registry(books, new Set(brewed));
      this.#registries.set(key, pending);
      pending.catch(() => this.#registries.delete(key));

      if (this.#registries.size > REGISTRY_CACHE) {
        const [oldest] = this.#registries.keys();

        if (oldest !== undefined && oldest !== key) {
          this.#registries.delete(oldest);
        }
      }
    }

    return pending;
  }

  /** The content for no character in particular: the enabled books and every loaded homebrew pack. */
  async #base(extra: Iterable<string> = []): Promise<Loaded> {
    return this.#registry([...this.#books, ...extra], this.#loadedHomebrew());
  }

  /** The content one character is worked out over: the enabled books, the packs its file names, its homebrew. */
  async #forCharacter(document: CharacterDocument): Promise<Loaded> {
    const named = this.#characterPacks.get(String(document.id)) ?? new Set<string>();

    return this.#registry([...this.#books, ...named], [...named, ...document.packs.map(String)]);
  }

  #names(registry: ContentRegistry): ReadonlyMap<string, string> {
    if (this.#nameCache?.registry !== registry) {
      this.#nameCache = { registry, names: nameIndex(registry) };
    }

    return this.#nameCache.names;
  }

  /** The content the services read: the base registry, and per character its own. */
  #source(): CharacterContentSource {
    return {
      registry: async () => (await this.#base()).registry,
      forCharacter: (character: Character): ContentSource => ({
        registry: async () => (await this.#forCharacter(character.document)).registry,
      }),
    };
  }

  #services(): { characters: CharacterService; files: PioneerFileService; generator: GenerateCharacterService; play: PlayService } {
    const content = this.#source();
    const books: ContentSource = { registry: async () => (await this.#registry(this.#books, [])).registry };

    return {
      characters: new CharacterService(this.#repository, content, this.#clock),
      files: new PioneerFileService({
        repository: this.#repository,
        content,
        clock: this.#clock,
        homebrew: this.#homebrewStore,
      }),
      generator: new GenerateCharacterService(this.#repository, books, this.#clock),
      play: new PlayService(this.#repository, content, this.#clock),
    };
  }

  async #character(id: string): Promise<Character> {
    return this.#services().characters.get(LOCAL_USER, CharacterId.parse(id));
  }

  #summary(character: Character, registry: ContentRegistry): CharacterSummary {
    const names = this.#names(registry);
    const { choices } = character.document.build;
    const name = (slot: string): string | undefined => {
      const id = choices[slot as keyof typeof choices];

      return id === undefined ? undefined : (names.get(String(id)) ?? 'Unknown (content not loaded)');
    };

    return {
      id: String(character.id),
      name: String(character.document.name),
      level: Number(character.document.level),
      ancestry: name(ANCESTRY_SLOT),
      heritage: name(HERITAGE_SLOT),
      background: name(BACKGROUND_SLOT),
      className: name(CLASS_SLOT),
      packs: [...(this.#characterPacks.get(String(character.id)) ?? [])].toSorted(),
      homebrew: character.document.packs.map(String),
    };
  }

  async #summaryOf(character: Character): Promise<CharacterSummary> {
    return this.#summary(character, (await this.#forCharacter(character.document)).registry);
  }

  /** Pack titles by id, and which are homebrew, over `registry`. */
  #packInfo(registry: ContentRegistry): Map<string, { title: string; homebrew: boolean }> {
    return new Map(
      registry.packs.map((pack) => [String(pack.id), { title: String(pack.manifest.title), homebrew: String(pack.manifest.license) === 'homebrew' }]),
    );
  }

  /** The embedded homebrew packs of a file that the library's homebrew does not have, as library files. */
  #embeddedOffers(raw: unknown): Array<EmbeddedPackOffer> {
    const embedded = (raw as { readonly homebrew?: ReadonlyArray<{ readonly pack: { readonly id: string; readonly title?: string }; readonly entries: ReadonlyArray<unknown> }> }).homebrew ?? [];
    const library = new Set(this.#homebrew.flatMap((status) => (status.id === undefined ? [] : [status.id])));

    return embedded
      .filter(({ pack }) => !library.has(pack.id))
      .map(({ pack, entries }) => ({
        id: pack.id,
        title: pack.title ?? pack.id,
        entries: entries.length,
        fileName: `${pack.id}.json`,
        text: `${JSON.stringify({ pack, entries }, null, 2)}\n`,
      }));
  }

  /** Reads a Pioneer character file into the repository as a new character, with what it warns about. */
  async #importText(text: string): Promise<{ character: Character; warnings: Array<string>; embedded: Array<EmbeddedPackOffer> }> {
    const raw: unknown = JSON.parse(text);
    const packs = referencedPacks(raw);
    const { files } = this.#services();
    const json = z.json().parse(raw);

    // Load the books the file names before reading it, so its content resolves.
    await this.#base(packs);

    const preview = await files.preview(LOCAL_USER, json);
    const character = await files.import(LOCAL_USER, json);
    this.#characterPacks.set(String(character.id), packs);

    const warnings = preview.unmatched.map(
      (group) =>
        `${group.entries.length} ${group.kind} entr${group.entries.length === 1 ? 'y' : 'ies'} not found in any loaded pack: ${group.entries
          .slice(0, 5)
          .map((entry) => `${entry.source}/${entry.slug}`)
          .join(', ')}`,
    );
    const embedded = this.#embeddedOffers(raw);

    if (embedded.length > 0) {
      warnings.push(
        `The file carries homebrew the library lacks (${embedded.map((pack) => pack.title).join(', ')}); save it into the homebrew folder to use it.`,
      );
    }

    return { character, warnings, embedded };
  }

  /** Loads the library's character files. A file that cannot be read is reported and skipped; the rest still load. */
  public async hydrate(files: ReadonlyArray<CharacterFileText>): Promise<HydrateResult> {
    const characters: Array<{ fileName: string; summary: CharacterSummary }> = [];
    const issues: Array<FileIssue> = [];

    for (const { fileName, text } of files) {
      try {
        const { character, warnings } = await this.#importText(text);
        characters.push({ fileName, summary: await this.#summaryOf(character) });
        issues.push(...warnings.map((message) => ({ fileName, message })));
      } catch (error) {
        issues.push({ fileName, message: messageOf(error) });
      }
    }

    const { timing } = await this.#base();

    return { characters, issues, timing };
  }

  /** A character's file text: the Pioneer character format, content named by pack and slug. */
  async #fileText(id: CharacterId): Promise<string> {
    const named = this.#characterPacks.get(String(id)) ?? new Set<string>();
    // Named against every loaded pack, not only the character's: a pick from a homebrew pack it no longer uses is
    // kept in the file (and flagged on the sheet), never lost.
    const content: ContentSource = { registry: async () => (await this.#base(named)).registry };
    const files = new PioneerFileService({ repository: this.#repository, content, clock: this.#clock, homebrew: this.#homebrewStore });
    const file = await files.export(LOCAL_USER, id);

    return `${JSON.stringify(file, null, 2)}\n`;
  }

  async #saved(character: Character, cleared: ReadonlyArray<string> = []): Promise<EditResult> {
    return { summary: await this.#summaryOf(character), text: await this.#fileText(character.id), cleared };
  }

  /** A new level-1 character made by the character generator from the enabled books. */
  public async generate(request: GenerateRequest): Promise<SavedCharacter> {
    const body: GenerateCharacterBody = {
      ...(request.name === undefined || request.name.trim() === '' ? {} : { name: request.name.trim() }),
      ...(request.role === undefined ? {} : { role: request.role }),
      ...(request.seed === undefined ? {} : { seed: request.seed }),
    } as GenerateCharacterBody;
    const { generator } = this.#services();
    const { character } = await generator.generate(LOCAL_USER, body);
    const text = await this.#fileText(character.id);

    this.#characterPacks.set(String(character.id), referencedPacks(JSON.parse(text)));

    return { summary: await this.#summaryOf(character), text, warnings: [], embedded: [] };
  }

  /**
   * A new, empty level-1 character for the creation wizard: named, with nothing picked (not even an ancestry) and at
   * full Hit Points (no damage taken). It lives in the engine only until the wizard saves its file.
   */
  public async createDraft(name: string): Promise<EditResult> {
    const { registry } = await this.#base();
    const [ancestry] = registry.ancestries();

    if (ancestry === undefined) {
      throw new Error('No ancestry is loaded: enable a book with ancestries in Settings');
    }

    const now = this.#clock.now();
    const created = Character.create({
      id: CharacterId.parse(newId()),
      ownerId: LOCAL_USER,
      name: CharacterName.parse(name.trim() === '' ? 'New character' : name.trim()),
      ancestry: AncestryId.parse(ancestry.id),
      now,
    }).apply({ field: 'clearSlot', slot: ANCESTRY_SLOT } as CharacterPatch, now);
    const character = await this.#repository.insert(created, { actor: LOCAL_USER, command: CharacterCommand.CreateCharacter });
    this.#characterPacks.set(String(character.id), new Set());

    return this.#saved(character);
  }

  /** A character from a Pioneer character file the user picked; the returned text is what the library saves. */
  public async importFile(text: string): Promise<SavedCharacter> {
    const { character, warnings, embedded } = await this.#importText(text);

    return { summary: await this.#summaryOf(character), text: await this.#fileText(character.id), warnings, embedded };
  }

  /** A copy of a character as a new one, named `name`. */
  public async duplicate(id: string, name: string): Promise<SavedCharacter> {
    const text = await this.#fileText(CharacterId.parse(id));
    const copy = await this.importFile(text);
    const renamed = await this.edit(copy.summary.id, { field: 'name', value: name } as CharacterPatch);

    return { ...copy, summary: renamed.summary, text: renamed.text };
  }

  /** Puts a character back as its saved file has it: unsaved edits are dropped. */
  public async reload(id: string, text: string): Promise<CharacterSummary> {
    const current = await this.#character(id);
    const read = readPioneerCharacter(JSON.parse(text), { id: current.id, ownerId: LOCAL_USER });

    if (!read.ok) {
      throw new Error(`The saved file can no longer be read (${read.problem})`);
    }

    const saved = await this.#restore(id, read.character);
    this.#characterPacks.set(id, referencedPacks(JSON.parse(text)));
    this.#playLogs.delete(id);

    return this.#summaryOf(saved);
  }

  /** Replaces a character's document, play state included, as `document` has it. */
  async #restore(id: string, document: CharacterDocument): Promise<Character> {
    const current = await this.#character(id);
    const now = this.#clock.now();
    const replaced = new Character({ document, version: current.version, createdAt: current.createdAt, updatedAt: now });
    const saved = await this.#repository.update(replaced, current.version, { actor: LOCAL_USER, command: CharacterCommand.ImportPioneer });
    await this.#writePlay(id, document.play);

    return saved;
  }

  /** Writes a character's play state outright (a restore, trackers set by hand), checked against the schema. */
  async #writePlay(id: string, play: PlayState): Promise<void> {
    const characterId = CharacterId.parse(id);
    const stored = await this.#repository.findPlay(characterId);

    if (stored !== undefined) {
      await this.#repository.updatePlay({
        id: characterId,
        play: PlayStateSchema.parse(play),
        expectedRevision: stored.revision,
        audit: { actor: LOCAL_USER, command: CharacterCommand.ImportPioneer },
        now: this.#clock.now(),
      });
    }
  }

  /** Forgets a character (a draft the wizard cancelled, or one deleted from the library). */
  public async discard(id: string): Promise<void> {
    this.#playLogs.delete(id);
    await this.#repository.archive(CharacterId.parse(id), this.#clock.now(), { actor: LOCAL_USER, command: CharacterCommand.ArchiveCharacter });
    this.#characterPacks.delete(id);
  }

  /** The file text of a character as it is now. */
  public async fileText(id: string): Promise<string> {
    return this.#fileText(CharacterId.parse(id));
  }

  /**
   * One build or inventory edit through the character service: refused with the engine's reason when it is not
   * allowed. A pick that leaves picks within it unoffered clears them, and says which.
   */
  public async edit(id: string, patch: CharacterPatch): Promise<EditResult> {
    const parsed = CharacterPatchSchema.safeParse(patch);

    if (!parsed.success) {
      throw new Error(`Not an edit the engine knows: ${messageOf(parsed.error)}`);
    }

    const current = await this.#character(id);
    this.#playLogs.delete(id);

    try {
      const { character, cleared } = await this.#services().characters.patch(LOCAL_USER, current.id, {
        expectedVersion: current.version,
        patch: parsed.data,
      });
      const { registry } = await this.#forCharacter(character.document);
      const names = this.#names(registry);

      return this.#saved(
        character,
        cleared.map((pick) => {
          const { slot, selection } = pick as unknown as { readonly slot: string; readonly selection: string };

          return `${names.get(String(selection)) ?? humanise(String(selection))} (${humanise(String(slot).split(':')[0] ?? String(slot))})`;
        }),
      );
    } catch (error) {
      throw new Error(messageOf(error), { cause: error });
    }
  }

  /** One play edit through the play service, logged for undo: refused with the engine's reason when not allowed. */
  public async playEdit(id: string, command: PlayCommand): Promise<EditResult> {
    const { document } = await this.#character(id);
    const names = new Map(this.#names((await this.#forCharacter(document)).registry));

    // Item activations and wands are counted per inventory line: name them by the line's item.
    for (const line of document.inventory.items) {
      names.set(String(line.id), names.get(String(line.item)) ?? 'an item');
    }

    return this.#logged(id, playLabel(command, names), async () => this.#applyPlay(id, command));
  }

  /** One play edit, unlogged. A condition added without an instance id gets one. */
  async #applyPlay(id: string, command: PlayCommand): Promise<void> {
    const withId =
      command.field === 'addCondition' && (command.condition as { readonly id?: unknown }).id === undefined
        ? { ...command, condition: { ...command.condition, id: newId() } }
        : command;
    const parsed = PlayCommandSchema.safeParse(withId);

    if (!parsed.success) {
      throw new Error(`Not a play edit the engine knows: ${messageOf(parsed.error)}`);
    }

    const characterId = CharacterId.parse(id);
    const { play } = this.#services();

    try {
      const { revision } = await play.get(LOCAL_USER, characterId);
      await play.patch(LOCAL_USER, characterId, { expectedRevision: revision, command: parsed.data });
    } catch (error) {
      throw new Error(messageOf(error), { cause: error });
    }
  }

  /** Runs `change` as one entry of the character's play log: Undo puts the character back as it was before. */
  async #logged(id: string, label: string, change: () => Promise<void>): Promise<EditResult> {
    const before = (await this.#character(id)).document;
    await change();
    const after = await this.#character(id);
    const log = this.#playLogs.get(id) ?? { done: [], undone: [] };

    log.done.push({ label, at: new Date(this.#clock.now().epochMilliseconds).toISOString(), before, after: after.document });
    log.done.splice(0, Math.max(0, log.done.length - PLAY_LOG_MAX));
    log.undone.length = 0;
    this.#playLogs.set(id, log);

    return this.#saved(after);
  }

  /** Takes back the last play edit of this session. */
  public async undoPlay(id: string): Promise<EditResult> {
    const log = this.#playLogs.get(id);
    const last = log?.done.pop();

    if (log === undefined || last === undefined) {
      throw new Error('Nothing to undo');
    }

    log.undone.push(last);

    return this.#saved(await this.#restore(id, last.before));
  }

  /** Makes the last undone play edit again. */
  public async redoPlay(id: string): Promise<EditResult> {
    const log = this.#playLogs.get(id);
    const next = log?.undone.pop();

    if (log === undefined || next === undefined) {
      throw new Error('Nothing to redo');
    }

    log.done.push(next);

    return this.#saved(await this.#restore(id, next.after));
  }

  #logView(id: string): PlayLogView {
    const log = this.#playLogs.get(id);
    const done = log?.done ?? [];
    const undone = log?.undone ?? [];
    const undo = done.at(-1)?.label;
    const redo = undone.at(-1)?.label;

    return {
      entries: done.map(({ label, at }) => ({ label, at })),
      canUndo: undo !== undefined,
      canRedo: redo !== undefined,
      ...(undo === undefined ? {} : { undo }),
      ...(redo === undefined ? {} : { redo }),
    };
  }

  /**
   * Damage of one type, as the table gives it: the character's immunities, weaknesses and resistances (those that
   * apply now) are applied by the engine's damage pipeline, then temporary Hit Points take it first.
   */
  public async damage(id: string, request: DamageRequest): Promise<DamageResult> {
    if (!Number.isInteger(request.amount) || request.amount < 0 || request.amount > 32_767) {
      throw new Error('Damage is a whole number from 0 to 32767');
    }

    const type = request.type?.trim().toLowerCase() ?? '';

    if (type !== '' && !/^[a-z-]+$/u.test(type)) {
      throw new Error(`Not a damage type: ${request.type}`);
    }

    const parsed = parseDiceExpression(DiceExpressionText.parse(`${request.amount}${type === '' ? '' : `[${type}]`}`));

    if (!parsed.ok) {
      throw new Error(`Not a damage type: ${request.type} (${englishMessage(parsed.error as never)})`);
    }

    const { document } = await this.#character(id);
    const { registry } = await this.#forCharacter(document);
    const slots = slotContentOf(registry);
    const inputs = characterStatisticInputs(registry, document, { slots });
    const target = damageTargetOf(characterDefences(document, { registry, slots, inputs, variants: [] }));
    const application = applyDamage(rollDice(parsed.expression, cryptoRandom), target, { critical: request.critical === true });
    const lines = application.immediate.flatMap((instance) => instance.lines.map((line) => englishMessage(line)));
    const label = `Took ${application.taken} damage${type === '' ? '' : ` (${request.amount} ${type}${lines.length > 0 ? `; ${lines.join(', ')}` : ''})`}`;
    const result = await this.#logged(id, label, async () => this.#applyPlay(id, { field: 'damage', damage: application } as PlayCommand));

    return { ...result, taken: Number(application.taken), lines };
  }

  /** Sets the extra resources a character tracks; what was spent of a removed one is dropped. */
  public async setTrackers(id: string, trackers: ReadonlyArray<Tracker>): Promise<EditResult> {
    const parsed = TrackersSchema.safeParse(trackers);

    if (!parsed.success) {
      throw new Error(`Not a valid list of tracked resources: ${messageOf(parsed.error)}`);
    }

    return this.#logged(id, 'Changed tracked resources', async () => {
      const { play } = (await this.#character(id)).document;
      const kept = new Set(parsed.data.map((tracker) => String(trackerUseKey(tracker.id))));
      const uses = Object.fromEntries(Object.entries(play.resources.uses).filter(([key]) => !key.startsWith('tracker:') || kept.has(key)));

      await this.#writePlay(id, { ...play, trackers: parsed.data, resources: { ...play.resources, uses } });
    });
  }

  /** Sets what a tracked resource holds now, within 0 and its maximum. */
  public async setTrackerHeld(id: string, trackerId: string, held: number): Promise<EditResult> {
    const { play } = (await this.#character(id)).document;
    const tracker = play.trackers.find((each) => String(each.id) === trackerId);

    if (tracker === undefined) {
      throw new Error(`No tracked resource ${trackerId}`);
    }

    if (!Number.isInteger(held) || held < 0 || held > tracker.max) {
      throw new Error(`${tracker.label} holds a whole number from 0 to ${tracker.max}`);
    }

    return this.#logged(id, `${tracker.label} set to ${held}`, async () => {
      const current = (await this.#character(id)).document.play;
      const key = String(trackerUseKey(tracker.id));

      await this.#writePlay(id, { ...current, resources: { ...current.resources, uses: { ...current.resources.uses, [key]: tracker.max - held } } });
    });
  }

  /** What daily preparations asks about: item modes from worn and invested items, and the prepared slots. */
  public async preparation(id: string): Promise<PreparationView> {
    const { document } = await this.#character(id);
    const { registry } = await this.#forCharacter(document);
    const slots = slotContentOf(registry);
    const names = this.#names(registry);
    const modes = toggleViews(document, itemContent(registry), slots).filter((toggle) => toggle.fromItem);
    const prepared = preparedSlots(document, preparedReads(document, slots))
      .filter((slot) => slot.preparation === 'prepared' && isPreparedSlotKey(slot.key) && !slot.granted)
      .map((slot): PreparationSlotView => ({
        slot: String(slot.key),
        entry: humanise(String(slot.entry)),
        rank: String(slot.rank),
        pool: slot.pool === undefined ? undefined : humanise(String(slot.pool.slug)),
        current: slot.stored === undefined ? undefined : String(slot.stored),
        currentName: slot.pick === undefined ? (slot.stored === undefined ? undefined : names.get(String(slot.stored))) : String(slot.pick.name),
        options: slot.options.map((option) => ({ value: String(option.id), label: String(option.name) })),
      }));

    return { modes, prepared };
  }

  /**
   * Daily preparations as one edit of the log: the item modes chosen for the day are set, then the play service's
   * daily preparations refreshes slots, focus points and per-day uses and prepares the spells chosen.
   */
  public async dailyPreparations(id: string, request: DailyPreparationsRequest): Promise<EditResult> {
    return this.#logged(id, 'Daily preparations', async () => {
      for (const mode of request.modes ?? []) {
        await this.#applyPlay(id, {
          field: 'setToggle',
          toggle: mode.toggle,
          state: mode.suboption === undefined ? { on: mode.on } : { on: mode.on, suboption: mode.suboption },
        } as PlayCommand);
      }

      const prepared = (request.prepared ?? []).map(({ slot, selection }) => ({ slot, selection }));

      await this.#applyPlay(id, { field: 'dailyPreparations', ...(prepared.length === 0 ? {} : { prepared }) } as PlayCommand);
    });
  }

  /** Sets the homebrew packs a character uses. Picks from a pack taken away stay, flagged as content not loaded. */
  public async setHomebrew(id: string, packs: ReadonlyArray<string>): Promise<EditResult> {
    const current = await this.#character(id);
    const loaded = this.#loadedHomebrew();
    const unknown = packs.filter((pack) => !loaded.has(pack));

    if (unknown.length > 0) {
      throw new Error(`Not a loaded homebrew pack: ${unknown.join(', ')}`);
    }

    this.#playLogs.delete(id);
    const document: CharacterDocument = { ...current.document, packs: [...new Set(packs)].toSorted().map((pack) => PackId.parse(pack)) };
    const next = new Character({ document, version: current.version, createdAt: current.createdAt, updatedAt: this.#clock.now() });
    const saved = await this.#repository.update(next, current.version, { actor: LOCAL_USER, command: CharacterCommand.SetLevel });

    return this.#saved(saved);
  }

  async #buildContext(document: CharacterDocument): Promise<BuildContext & { loaded: Loaded }> {
    const loaded = await this.#forCharacter(document);
    const { registry } = loaded;

    return { registry, slots: slotContentOf(registry), names: this.#names(registry), packs: this.#packInfo(registry), entryPacks: entryPackIndex(registry), loaded };
  }

  /**
   * The build timeline of `document`, reused while neither the document (its play state aside, which no slot reads)
   * nor the content changes: the builder asks for it after every pick and again for each slot's options.
   */
  #timeline(id: string, document: CharacterDocument, context: BuildContext): ReturnType<typeof buildSlots> {
    const key = JSON.stringify({ ...document, play: undefined });
    const known = this.#timelines.get(id);

    if (known !== undefined && known.key === key && known.registry === context.registry) {
      return known.result;
    }

    const result = buildSlots(document, context);
    this.#timelines.set(id, { key, registry: context.registry, result });

    return result;
  }

  /** Every choice slot of the character from 1st to 20th level, with status, for the wizard and level-up. */
  public async build(id: string): Promise<BuildView> {
    const { document } = await this.#character(id);
    const context = await this.#buildContext(document);
    const { slots, hidden } = this.#timeline(id, document, context);
    const level = Number(document.level);
    const issues = context.loaded.issues.map((issue) => `${issue.source}: ${issue.message}`);

    return {
      id,
      name: String(document.name),
      level,
      slots,
      hidden,
      open: slots.filter((slot) => slot.status === 'open' && slot.level <= level).length,
      invalid: slots.filter((slot) => slot.status === 'invalid' && slot.level <= level).length,
      homebrew: {
        enabled: document.packs.map(String),
        available: this.#homebrew.filter((status) => status.ok && status.id !== undefined).map((status) => ({ id: status.id ?? '', title: status.title ?? status.id ?? '' })),
      },
      issues,
    };
  }

  /** What one slot offers, with prerequisites and why an option is not available. */
  public async options(id: string, slot: string): Promise<ReadonlyArray<OptionView>> {
    const { document } = await this.#character(id);
    const context = await this.#buildContext(document);
    const view = this.#timeline(id, document, context).slots.find((each) => each.key === slot);

    return slotOptions(document, slot, context, view?.level ?? Number(document.level));
  }

  /** One content entry in full: its facts and description, for the option the user is looking at. */
  public async detail(id: string, value: string): Promise<EntryDetailView | undefined> {
    const { document } = await this.#character(id);
    const { registry, names, packs } = await this.#buildContext(document);
    const parsed = ContentId.safeParse(value);

    if (!parsed.success) {
      return undefined;
    }

    const ancestry = registry.ancestry(AncestryId.parse(parsed.data));

    if (ancestry !== undefined) {
      const definition = ancestry.definition as unknown as {
        readonly name: string;
        readonly hitPoints?: number;
        readonly speed?: number;
        readonly size?: string;
        readonly boosts?: ReadonlyArray<ReadonlyArray<string>>;
        readonly flaws?: ReadonlyArray<string>;
        readonly traits?: ReadonlyArray<string>;
        readonly rarity?: string;
        readonly description?: unknown;
      };
      const pack = packs.get(String(ancestry.pack.id));
      const boost = (options: ReadonlyArray<string>): string => (options.length === 1 ? (ATTRIBUTE_NAMES[options[0] ?? ''] ?? options[0] ?? '') : 'Free');

      return {
        id: value,
        name: definition.name,
        kind: 'ancestry',
        level: undefined,
        rarity: definition.rarity,
        traits: definition.traits ?? [],
        source: pack?.title,
        homebrew: pack?.homebrew ?? false,
        facts: [
          ...(definition.hitPoints === undefined ? [] : [{ label: 'Hit Points', value: String(definition.hitPoints) }]),
          ...(definition.size === undefined ? [] : [{ label: 'Size', value: humanise(definition.size) }]),
          ...(definition.speed === undefined ? [] : [{ label: 'Speed', value: `${definition.speed} feet` }]),
          ...(definition.boosts === undefined ? [] : [{ label: 'Attribute boosts', value: definition.boosts.map(boost).join(', ') }]),
          ...(definition.flaws === undefined || definition.flaws.length === 0 ? [] : [{ label: 'Attribute flaw', value: definition.flaws.map((flaw) => ATTRIBUTE_NAMES[flaw] ?? flaw).join(', ') }]),
        ],
        description: richTextView(definition.description, names),
      };
    }

    const entry = registry.packs.flatMap((pack) => pack.otherEntries).find((each) => String(each.id) === value);

    if (entry === undefined) {
      return undefined;
    }

    const data = (entry as { readonly data?: Record<string, unknown> }).data ?? {};
    const facts: Array<{ label: string; value: string }> = [];
    const prerequisites = data['prerequisites'];

    if (prerequisites !== undefined) {
      const text = JSON.stringify(prerequisites).match(/"text":"([^"]*)"/gu)?.map((match) => match.slice(8, -1)).join('') ?? '';

      if (text !== '') {
        facts.push({ label: 'Prerequisites', value: text });
      }
    }

    if (entry.kind === 'background' && Array.isArray(data['boosts'])) {
      facts.push({
        label: 'Attribute boosts',
        value: (data['boosts'] as ReadonlyArray<ReadonlyArray<string>>).map((options) => (options.length >= 6 ? 'Free' : options.map((option) => ATTRIBUTE_NAMES[option] ?? option).join(' or '))).join(', '),
      });
    }

    if (entry.kind === 'class') {
      const key = data['keyAttribute'];
      const hp = data['hp'];

      if (Array.isArray(key)) facts.push({ label: 'Key attribute', value: key.map((option: string) => ATTRIBUTE_NAMES[option] ?? option).join(' or ') });
      if (typeof hp === 'number') facts.push({ label: 'Hit Points', value: `${hp} + Constitution modifier per level` });
    }

    if (entry.kind === 'spell') {
      const rank = data['rank'];

      if (rank !== undefined) facts.push({ label: 'Rank', value: String(rank) });
    }

    const pack = packs.get(String(entry.pack));

    return {
      id: value,
      name: String(entry.name),
      kind: entry.kind,
      level: 'level' in entry && typeof entry.level === 'number' ? entry.level : undefined,
      rarity: entry.rarity === undefined ? undefined : String(entry.rarity),
      traits: (entry.traits ?? []).map(String),
      source: pack?.title,
      homebrew: pack?.homebrew ?? false,
      facts,
      description: richTextView(entry.description, names),
    };
  }

  /** Items and kits the character's content offers, for adding to the inventory. */
  public async shop(id: string, query: string, maxLevel?: number): Promise<{ items: ReadonlyArray<ShopItemView>; total: number }> {
    const { document } = await this.#character(id);
    const { registry, packs } = await this.#buildContext(document);

    return shopItems(registry, { query, maxLevel, limit: 150, packs });
  }

  /** The full sheet of one character, with every number's breakdown, its inventory, modes and spells. */
  public async sheet(id: string): Promise<SheetResult> {
    const character = await this.#character(id);
    const { document } = character;
    const loaded = await this.#forCharacter(document);
    const { registry } = loaded;
    const started = performance.now();
    const names = this.#names(registry);
    const view = sheetView(document, registry, names, id);
    const deriveMs = performance.now() - started;
    const slots = slotContentOf(registry);
    const inputs = characterStatisticInputs(registry, document, { slots, variants: [] });
    const play = playView({ document, registry, slots, names, sources: { registry, slots, inputs, variants: [] }, sheet: view });
    const strength = view.attributes.find((attribute) => attribute.key === 'attribute:str')?.total ?? 0;
    const homebrewPacks = new Set(registry.packs.filter((pack) => String(pack.manifest.license) === 'homebrew').map((pack) => String(pack.id)));
    const max = view.hp.total;

    return {
      view,
      timing: { load: loaded.timing, deriveMs },
      contentIssues: loaded.issues,
      hitPoints: {
        current: max === undefined ? undefined : Number(currentHitPoints(document.play.hp, max as never)),
        max,
        temp: Number(document.play.hp.temp),
      },
      inventory: inventoryView(document, registry, { strength, homebrewPacks }),
      toggles: toggleViews(document, itemContent(registry), slots),
      spells: spellListViews(document, registry, slots),
      play,
      log: this.#logView(id),
    };
  }
}

/** Slot content by registry: building it indexes every pack, and the domain's read caches are keyed by it. */
const SLOT_CONTENT = new WeakMap<ContentRegistry, SlotContent>();

/** The slot content of `registry` with no variant rules in force, built once per registry. */
export function slotContentOf(registry: ContentRegistry): SlotContent {
  const known = SLOT_CONTENT.get(registry) ?? slotContent(registry);
  SLOT_CONTENT.set(registry, known);

  return known;
}

/** Every number of the sheet for `document` over `registry`. */
export function sheetView(
  document: CharacterDocument,
  registry: ContentRegistry,
  names: ReadonlyMap<string, string>,
  id: string,
): SheetView {
  const variants: [] = [];
  const slots = slotContentOf(registry);
  const inputs = characterStatisticInputs(registry, document, { slots, variants });
  const sources = { registry, slots, inputs, variants };
  const statistics = characterStatistics(document, sources);
  const strikes = deriveStrikes(inputs.weapons ?? [], statistics, characterStrikeRules(sources, document));
  const context: ViewContext = { names, inputs };
  const get = (selector: string) => statistics.get(selector as Selector);
  const { choices } = document.build;
  const named = (slot: string): string | undefined => {
    const value = choices[slot as keyof typeof choices];

    return value === undefined ? undefined : (names.get(String(value)) ?? 'Unknown (content not loaded)');
  };

  const spellcasting: Array<SpellcastingView> = (inputs.spellcasting ?? []).map((entry) => {
    const slug = String(entry.slug);
    const label = humaniseEntry(slug);

    return {
      key: slug,
      label,
      tradition: String(entry.tradition),
      attack: statView(`spell-attack:${slug}`, `${label} spell attack`, get(`spell-attack:${slug}`), context, {
        rankOf: 'spellcasting',
      }),
      dc: statView(`spell-dc:${slug}`, `${label} spell DC`, get(`spell-dc:${slug}`), context, {
        display: 'value',
        rankOf: 'spellcasting',
      }),
    };
  });

  const issues = failedStatistics(statistics);

  if (statistics.size === 0) {
    issues.push('Nothing could be derived: the core rules pack (proficiency table) is not loaded');
  }

  return {
    id,
    name: String(document.name),
    level: Number(document.level),
    ancestry: named(ANCESTRY_SLOT),
    heritage: named(HERITAGE_SLOT),
    background: named(BACKGROUND_SLOT),
    className: named(CLASS_SLOT),
    attributes: attributeViews(statistics, context),
    hp: statView('hp:max', 'Hit Points', get('hp:max'), context, { display: 'value' }),
    ac: statView('ac', 'Armor Class', get('ac'), context, { display: 'value' }),
    saves: [
      statView('save:fortitude', 'Fortitude', get('save:fortitude'), context),
      statView('save:reflex', 'Reflex', get('save:reflex'), context),
      statView('save:will', 'Will', get('save:will'), context),
    ],
    perception: statView('perception', 'Perception', get('perception'), context),
    classDc: get('class-dc') === undefined ? undefined : statView('class-dc', 'Class DC', get('class-dc'), context, { display: 'value' }),
    spellcasting,
    speed: get('speed:land') === undefined ? undefined : statView('speed:land', 'Speed', get('speed:land'), context, { display: 'value' }),
    skills: skillViews(statistics, context),
    strikes: strikes.map((strike) => strikeView(strike, context)),
    issues,
  };
}

function humaniseEntry(slug: string): string {
  return slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
