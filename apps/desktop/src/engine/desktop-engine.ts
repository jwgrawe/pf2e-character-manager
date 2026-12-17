/**
 * The desktop app's engine host: content, an in-memory character repository and the character application services,
 * answering in plain serialisable data. It runs inside the engine Web Worker (`engine.worker.ts`) and directly in
 * tests. It does no file I/O: the UI reads and writes the library through a `StorageAdapter` and hands file text here.
 */
import {
  CharacterService,
  GenerateCharacterService,
  InMemoryCharacterRepository,
  InMemoryEmbeddedHomebrew,
  PioneerFileService,
} from '@pioneer/character/application';
import type { CharacterContentSource } from '@pioneer/character/application';
import {
  ANCESTRY_SLOT,
  BACKGROUND_SLOT,
  CharacterId,
  characterStatisticInputs,
  characterStatistics,
  characterStrikeRules,
  CLASS_SLOT,
  HERITAGE_SLOT,
  slotContent,
} from '@pioneer/character/domain';
import type { Character, CharacterDocument, GenerateCharacterBody } from '@pioneer/character/domain';
import { ContentReference } from '@pioneer/interop/pioneer';
import { deriveStrikes } from '@pioneer/rules/engine';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import type { Selector } from '@pioneer/rules/sdk';
import { systemClock, UserId } from '@pioneer/shared/kernel';
import type { Clock } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { BundledContent } from './content-loader';
import type { BundleFetcher, ContentIssue, HomebrewFile, LoadTiming } from './content-loader';
import type { BundleIndex } from './content-index';
import {
  attributeViews,
  failedStatistics,
  messageText,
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
  /** The official packs the character's file names content from. */
  readonly packs: ReadonlyArray<string>;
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
  readonly homebrew: ReadonlyArray<HomebrewFile>;
}

export interface ConfigureResult {
  readonly index: BundleIndex;
  readonly issues: ReadonlyArray<ContentIssue>;
}

export interface HydrateResult {
  /** Each loaded character with the file it came from. */
  readonly characters: ReadonlyArray<{ readonly fileName: string; readonly summary: CharacterSummary }>;
  readonly issues: ReadonlyArray<FileIssue>;
  /** How the content for the library's books and characters loaded. */
  readonly timing: LoadTiming;
}

/** A new character and the file text to save for it. */
export interface SavedCharacter {
  readonly summary: CharacterSummary;
  readonly text: string;
  /** Warnings about the import: content the file names that no loaded pack has, embedded homebrew. */
  readonly warnings: ReadonlyArray<string>;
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
}

/** The official pack ids a Pioneer character file names content from (`{ "source": <pack>, "slug": … }`). */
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

  visit(json);

  return packs;
}

function messageOf(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ');
  }

  if (error !== null && typeof error === 'object' && 'issues' in error && Array.isArray(error.issues)) {
    // The kernel's ValidationError: field issues carrying message descriptors.
    return (error.issues as ReadonlyArray<{ readonly message?: { readonly key: string; readonly params?: never } }>)
      .map((issue) => (issue.message === undefined ? 'invalid' : messageText(issue.message)))
      .join('; ');
  }

  return error instanceof Error ? error.message : String(error);
}

export class DesktopEngine {
  readonly #content: BundledContent;
  readonly #clock: Clock;
  readonly #repository = new InMemoryCharacterRepository();
  readonly #homebrewStore = new InMemoryEmbeddedHomebrew();
  /** Official packs each character's file names. */
  readonly #characterPacks = new Map<string, ReadonlySet<string>>();
  #books: ReadonlyArray<string> = [];
  #registry: { key: string; pending: Promise<Awaited<ReturnType<BundledContent['registry']>>> } | undefined;
  #nameCache: { registry: ContentRegistry; names: ReadonlyMap<string, string> } | undefined;

  public constructor(fetcher: BundleFetcher, clock: Clock = systemClock) {
    this.#content = new BundledContent(fetcher);
    this.#clock = clock;
  }

  /** Sets the enabled books and the library's homebrew packs. */
  public async configure({ books, homebrew }: ConfigureRequest): Promise<ConfigureResult> {
    const index = await this.#content.index();
    const known = new Set(index.packs.map((pack) => pack.id));
    const issues: Array<ContentIssue> = books
      .filter((book) => !known.has(book))
      .map((book) => ({ source: book, message: 'Enabled in settings, but this build has no such book' }));

    this.#books = books.filter((book) => known.has(book));
    issues.push(...this.#content.setHomebrew(homebrew));
    this.#registry = undefined;

    return { index, issues };
  }

  /** The packs the registry must hold: enabled books plus every book a loaded character names content from. */
  #wantedPacks(extra: Iterable<string> = []): Array<string> {
    const wanted = new Set([...this.#books, ...extra]);

    for (const packs of this.#characterPacks.values()) {
      for (const pack of packs) {
        wanted.add(pack);
      }
    }

    return [...wanted].toSorted();
  }

  async #load(extra: Iterable<string> = []): Promise<Awaited<ReturnType<BundledContent['registry']>>> {
    const index = await this.#content.index();
    const known = new Set(index.packs.map((pack) => pack.id));
    const wanted = this.#wantedPacks(extra).filter((pack) => known.has(pack));
    const key = `${wanted.join(',')}|${this.#content.homebrewPacks().length}`;

    if (this.#registry?.key !== key) {
      this.#registry = { key, pending: this.#content.registry(wanted) };
    }

    return this.#registry.pending;
  }

  async #registryNow(): Promise<ContentRegistry> {
    return (await this.#load()).registry;
  }

  #names(registry: ContentRegistry): ReadonlyMap<string, string> {
    if (this.#nameCache?.registry !== registry) {
      this.#nameCache = { registry, names: nameIndex(registry) };
    }

    return this.#nameCache.names;
  }

  /** The content the services read: one registry over the enabled books and the books the characters use. */
  #source(): CharacterContentSource {
    return { registry: async () => this.#registryNow() };
  }

  #services(): { characters: CharacterService; files: PioneerFileService; generator: GenerateCharacterService } {
    const content = this.#source();

    return {
      characters: new CharacterService(this.#repository, content, this.#clock),
      files: new PioneerFileService({
        repository: this.#repository,
        content,
        clock: this.#clock,
        homebrew: this.#homebrewStore,
      }),
      generator: new GenerateCharacterService(this.#repository, content, this.#clock),
    };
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
    };
  }

  /** Reads a Pioneer character file into the repository as a new character, with what it warns about. */
  async #importText(text: string): Promise<{ character: Character; warnings: Array<string> }> {
    const raw: unknown = JSON.parse(text);
    const packs = referencedPacks(raw);
    const { files } = this.#services();
    const json = z.json().parse(raw);

    // Load the books the file names before reading it, so its content resolves.
    await this.#load(packs);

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

    if (preview.homebrew.length > 0) {
      warnings.push('The file embeds homebrew; it is used for this session only. Save the pack in the library\'s homebrew folder to keep it.');
    }

    return { character, warnings };
  }

  /** Loads the library's character files. A file that cannot be read is reported and skipped; the rest still load. */
  public async hydrate(files: ReadonlyArray<CharacterFileText>): Promise<HydrateResult> {
    const characters: Array<{ fileName: string; summary: CharacterSummary }> = [];
    const issues: Array<FileIssue> = [];
    const loaded: Array<{ fileName: string; character: Character }> = [];

    for (const { fileName, text } of files) {
      try {
        const { character, warnings } = await this.#importText(text);
        loaded.push({ fileName, character });
        issues.push(...warnings.map((message) => ({ fileName, message })));
      } catch (error) {
        issues.push({ fileName, message: messageOf(error) });
      }
    }

    const { registry, timing } = await this.#load();

    for (const { fileName, character } of loaded) {
      characters.push({ fileName, summary: this.#summary(character, registry) });
    }

    return { characters, issues, timing };
  }

  /** A character's file text: the Pioneer character format, content named by pack and slug. */
  async #fileText(id: CharacterId): Promise<string> {
    const file = await this.#services().files.export(LOCAL_USER, id);

    return `${JSON.stringify(file, null, 2)}\n`;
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

    return { summary: this.#summary(character, await this.#registryNow()), text, warnings: [] };
  }

  /** A character from a Pioneer character file the user picked; the returned text is what the library saves. */
  public async importFile(text: string): Promise<SavedCharacter> {
    const { character, warnings } = await this.#importText(text);

    return {
      summary: this.#summary(character, await this.#registryNow()),
      text: await this.#fileText(character.id),
      warnings,
    };
  }

  /** The full sheet of one character, with every number's breakdown. */
  public async sheet(id: string): Promise<SheetResult> {
    const characterId = CharacterId.parse(id);
    const character = await this.#services().characters.get(LOCAL_USER, characterId);
    const loaded = await this.#load();
    const { registry } = loaded;
    const started = performance.now();
    const view = sheetView(character.document, registry, this.#names(registry), String(characterId));

    return {
      view,
      timing: { load: loaded.timing, deriveMs: performance.now() - started },
      contentIssues: loaded.issues,
    };
  }
}

/** Every number of the sheet for `document` over `registry`. */
export function sheetView(
  document: CharacterDocument,
  registry: ContentRegistry,
  names: ReadonlyMap<string, string>,
  id: string,
): SheetView {
  const variants: [] = [];
  const slots = slotContent(registry, variants);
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
