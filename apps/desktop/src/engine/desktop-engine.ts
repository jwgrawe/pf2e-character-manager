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
  characterGrants,
  currentHitPoints,
  HERITAGE_SLOT,
  isPreparedSlotKey,
  itemContent,
  PlayCommandSchema,
  PlayStateSchema,
  preparedReads,
  preparedSlots,
  slotContent,
  staffLimits,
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
import type { StatisticInputs, StatisticResult } from '@pioneer/rules/engine';
import type { ContentRegistry, ContentSource, VariantRuleEntry } from '@pioneer/rules/rule-elements';
import { AncestryId, ContentId } from '@pioneer/rules/sdk';
import type { Selector } from '@pioneer/rules/sdk';
import { newId, systemClock, UserId } from '@pioneer/shared/kernel';
import type { Clock } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { boostTable, buildSlots, deitySlotEmpty, emptyDeityMessage, entryPackIndex, isOpenRequired, levelSummaries, needsReselection, slotOptions } from './build-view';
import type { BoostTableView, FeatureEntry } from './build-view';
import type { BuildContext, LevelSummary, OptionView, SlotView } from './build-view';
import {
  CharacterExtras,
  CustomEntry,
  EntryNoteKey,
  newExtras,
  NoteSection,
  readExtras,
  richTextPlain,
  splitCharacterFile,
  joinCharacterFile,
} from './character-extras';
import type { ImportedText } from './character-extras';
import { adjustmentTargets, adjustmentViews, ADJUSTMENT_TYPES } from './adjustments';
import type { AdjustmentInput, AdjustmentTarget, AdjustmentView } from './adjustments';
import { buildCompanionViews } from './companions-view';
import type { BuildCompanionView } from './companions-view';
import { BundledContent } from './content-loader';
import type { BundleFetcher, ContentIssue, LoadTiming } from './content-loader';
import { CORE_RULES_PACK } from './content-index';
import type { BundleIndex } from './content-index';
import type { HomebrewItem, HomebrewPackStatus } from './homebrew-sources';
import { inventoryView, shopItems, spellListViews, toggleViews } from './inventory-view';
import type { InventoryView, ShopItemView, SpellListView, ToggleView } from './inventory-view';
import { itemFacts, ITEM_KINDS } from './item-facts';
import { englishMessage } from './messages';
import { editLabel, playLabel } from './play-labels';
import { spellFacts } from './spell-detail';
import { spellbookView } from './spellbook-view';
import { abilitiesView } from './abilities-view';
import type { AbilityView } from './abilities-view';
import type { SpellbookView } from './spellbook-view';
import { countedOf, playView } from './play-view';
import type { PlayView } from './play-view';
import { CampaignProfile, DEFAULT_PROFILE_ID, newProfile, OPTIONAL_RULES, profileVariantSlugs, unsupportedRulesOn } from './profile';
import { richTextView } from './rich-text-view';
import type { BlockView } from './rich-text-view';
import {
  alterationIssues,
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
  /** The homebrew packs enabled for the character: its profile's. */
  readonly homebrew: ReadonlyArray<string>;
  /** The campaign profile the character belongs to. */
  readonly profile: string;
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
  /** The library's campaign profiles; without them, one default profile with `books`. */
  readonly profiles?: ReadonlyArray<CampaignProfile>;
  /** The profile new characters, and files written before profiles, belong to. */
  readonly defaultProfile?: string;
  /** The books of the default profile when no profiles are given (tests, older callers). */
  readonly books?: ReadonlyArray<string>;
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
  /** The companions the build gives (a summoner's eidolon), apart from the player's own companion entries. */
  readonly companions: ReadonlyArray<BuildCompanionView>;
  readonly spells: ReadonlyArray<SpellListView>;
  /** The "at the table" view: Hit Points, conditions, slots, points, uses. */
  readonly play: PlayView;
  /** This session's edits (play, build and sheet), newest last, and whether they can be undone or redone. */
  readonly log: PlayLogView;
  /** Labelled manual adjustments, with a problem for any whose target the character has no statistic for. */
  readonly adjustments: ReadonlyArray<AdjustmentView>;
  /** The character's campaign profile, and what it reports: picks it doesn't allow, unsupported rules. */
  readonly profile: ProfileStatus;
  /** Notes, entry notes and custom entries. */
  readonly extras: CharacterExtras;
}

export interface ProfileStatus {
  readonly id: string;
  readonly name: string;
  /** The optional rules in force, by name. */
  readonly rules: ReadonlyArray<string>;
  readonly issues: ReadonlyArray<string>;
}

/** One number the impact check compares. */
export interface NumberChange {
  readonly key: string;
  readonly label: string;
  readonly before: number | undefined;
  readonly after: number | undefined;
}

/** What a proposed profile does to one character. */
export interface CharacterImpact {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  /** Headline numbers that change. */
  readonly numbers: ReadonlyArray<NumberChange>;
  /** Picks that would need re-selection (newly invalid, or from content the profile no longer allows). */
  readonly broken: ReadonlyArray<string>;
  /** Slots the character would gain, open (Free Archetype's feats, a second class…). */
  readonly gained: ReadonlyArray<string>;
  /** Slots the character would lose, with picks kept for when they come back. */
  readonly lost: ReadonlyArray<string>;
  /** Problems the proposed profile adds. */
  readonly issues: ReadonlyArray<string>;
  /** Whether nothing changes at all. */
  readonly unchanged: boolean;
}

export interface ProfileImpact {
  readonly profile: string;
  readonly characters: ReadonlyArray<CharacterImpact>;
  /** How long the check took in the worker, in ms. */
  readonly ms: number;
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

/**
 * A staff that can be prepared for the day (Player Core, Staves): it gets as many charges as the character's highest
 * spell rank. `current` marks the one prepared now.
 */
export interface PreparableStaffView {
  readonly item: string;
  readonly name: string;
  readonly charges: number;
  readonly current: boolean;
}

/** A slot a prepared caster may expend at daily preparations to add its rank in charges to the staff. */
export interface ExpendableSlotView {
  readonly entry: string;
  readonly rank: number;
  readonly label: string;
}

/** What daily preparations asks about: item modes (an item's daily mode), the spells to prepare and the staff. */
export interface PreparationView {
  readonly modes: ReadonlyArray<ToggleView>;
  readonly prepared: ReadonlyArray<PreparationSlotView>;
  /** The staves the character has (not dropped); one of them can be prepared. */
  readonly staves: ReadonlyArray<PreparableStaffView>;
  /** The slots a prepared caster may expend for more charges; none for a spontaneous caster. */
  readonly expendable: ReadonlyArray<ExpendableSlotView>;
}

export interface DailyPreparationsRequest {
  /** Item modes to set before preparing, by toggle key. */
  readonly modes?: ReadonlyArray<{ readonly toggle: string; readonly on: boolean; readonly suboption?: string }>;
  /** Prepared slots to change. */
  readonly prepared?: ReadonlyArray<{ readonly slot: string; readonly selection: string }>;
  /** The staff to prepare for the day; absent prepares none (a staff prepared before loses its charges). */
  readonly staff?: string;
  /** A prepared caster's slot expended for that many more charges. */
  readonly staffSlot?: { readonly entry: string; readonly rank: number };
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
  /**
   * Required choices left open at or below the character's level, and picks needing re-selection (ADR 0018): what the
   * Build notice lists and the Build button's badge counts. Prepared spells, gear and details never count.
   */
  readonly required: number;
  /** Picks made anyway, past the rules (ADR 0018). */
  readonly overrides: number;
  /** Every attribute boost in one table. */
  readonly boosts: BoostTableView;
  /** The homebrew packs enabled for the character, and those the library could add. */
  readonly homebrew: { readonly enabled: ReadonlyArray<string>; readonly available: ReadonlyArray<{ readonly id: string; readonly title: string }> };
  readonly issues: ReadonlyArray<string>;
  /** Levels 1–20 at a glance: the choices of each by kind, their state, and the class features gained there. */
  readonly timeline: ReadonlyArray<LevelSummary>;
  readonly profile: ProfileStatus;
  /** Notes on picks, by `slot:<key>`. */
  readonly entryNotes: Readonly<Record<string, string>>;
}

/** The feats and class features the Sheet lists, each an entry whose rules text opens (ADR 0018). */
export interface CharacterFeaturesView {
  readonly feats: ReadonlyArray<{ readonly id: string; readonly name: string; readonly slot: string; readonly level: number; readonly override?: boolean; readonly invalid?: boolean }>;
  readonly features: ReadonlyArray<{ readonly id: string; readonly name: string; readonly level: number }>;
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

/** The campaign profile a character file's `manager` member names, if it names one. */
function fileProfile(text: string): string | undefined {
  try {
    const { extras } = splitCharacterFile(JSON.parse(text));
    const profile = extras !== null && typeof extras === 'object' && 'profile' in extras ? extras.profile : undefined;

    return typeof profile === 'string' ? profile : undefined;
  } catch {
    // An unreadable file is reported by the import itself.
    return undefined;
  }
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

/** The most edits (play, build and sheet) a character's session log keeps for undo. */
const PLAY_LOG_MAX = 100;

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
  #official = new Set<string>();
  /** The library's campaign profiles, by id, and the one new characters go to. */
  #profiles = new Map<string, CampaignProfile>([[DEFAULT_PROFILE_ID, newProfile(DEFAULT_PROFILE_ID, 'Default', [])]]);
  #defaultProfile = DEFAULT_PROFILE_ID;
  /** Each character's notes, entry notes, custom entries and profile (the file's `manager` member). */
  readonly #extras = new Map<string, CharacterExtras>();
  /** Why a character's file named a profile the library doesn't have, by character. */
  readonly #profileProblems = new Map<string, string>();
  #homebrew: ReadonlyArray<HomebrewPackStatus> = [];
  readonly #registries = new Map<string, Promise<Loaded>>();
  #nameCache: { registry: ContentRegistry; names: ReadonlyMap<string, string> } | undefined;
  /** Each character's edits this session (play, build and sheet), for the log and undo. */
  readonly #playLogs = new Map<string, PlayLog>();
  /** The last build timeline worked out per character, for the document (play state aside) and registry it read. */
  readonly #timelines = new Map<string, { readonly key: string; readonly registry: ContentRegistry; readonly slots: SlotContent; readonly result: ReturnType<typeof buildSlots> }>();

  public constructor(fetcher: BundleFetcher, clock: Clock = systemClock) {
    this.#content = new BundledContent(fetcher);
    this.#clock = clock;
  }

  /** Sets the enabled books and loads the library's homebrew (compiled packs and sources). */
  public async configure({ books, homebrew, profiles, defaultProfile }: ConfigureRequest): Promise<ConfigureResult> {
    const index = await this.#content.index();
    this.#official = new Set(index.packs.map((pack) => pack.id));
    const given = profiles ?? [newProfile(DEFAULT_PROFILE_ID, 'Default', books ?? [])];
    const issues: Array<ContentIssue> = given.flatMap((profile) =>
      profile.books
        .filter((book) => !this.#official.has(book))
        .map((book) => ({ source: `profile ${profile.name}`, message: `Allows ${book}, but this build has no such book` })),
    );

    this.#profiles = new Map(given.map((profile) => [profile.id, CampaignProfile.parse(profile)]));
    this.#defaultProfile = defaultProfile !== undefined && this.#profiles.has(defaultProfile) ? defaultProfile : (given[0]?.id ?? DEFAULT_PROFILE_ID);
    this.#homebrew = await this.#content.loadHomebrew(homebrew);
    this.#registries.clear();
    const loaded = this.#loadedHomebrew();

    for (const profile of this.#profiles.values()) {
      for (const pack of profile.homebrew.filter((each) => !loaded.has(each))) {
        issues.push({ source: `profile ${profile.name}`, message: `Allows the homebrew pack ${pack}, which did not load (see Homebrew)` });
      }

      for (const rule of unsupportedRulesOn(profile)) {
        issues.push({ source: `profile ${profile.name}`, message: `${rule.name} is on, but not supported yet: ${rule.unsupported ?? ''}` });
      }
    }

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

  /** The default profile's books. */
  #defaultBooks(): ReadonlyArray<string> {
    return this.#profile(this.#defaultProfile).books;
  }

  /** The profile `id`, or the default one when there is no such profile. */
  #profile(id: string | undefined): CampaignProfile {
    return (id === undefined ? undefined : this.#profiles.get(id)) ?? this.#profiles.get(this.#defaultProfile) ?? newProfile(DEFAULT_PROFILE_ID, 'Default', []);
  }

  /** The profile a character is worked out under: the one its file names, else the default (reported). */
  #profileOf(id: string): CampaignProfile {
    return this.#profile(this.#extras.get(id)?.profile);
  }

  /** The content for no character in particular: the default profile's books and every loaded homebrew pack. */
  async #base(extra: Iterable<string> = []): Promise<Loaded> {
    return this.#registry([...this.#defaultBooks(), ...extra], this.#loadedHomebrew());
  }

  /**
   * The content one character is worked out over: its profile's books and homebrew, and the packs its file names, so
   * a pick from content the profile no longer allows still resolves (and is reported, never dropped).
   */
  async #forCharacter(document: CharacterDocument, profile: CampaignProfile = this.#profileOf(String(document.id))): Promise<Loaded> {
    const named = this.#characterPacks.get(String(document.id)) ?? new Set<string>();

    return this.#registry([...profile.books, ...named], [...profile.homebrew, ...named]);
  }

  /** The variant rules `profile` puts in force, from `registry`'s core rules; a missing one is an issue. */
  #variants(profile: CampaignProfile, registry: ContentRegistry): { variants: ReadonlyArray<VariantRuleEntry>; issues: Array<string> } {
    const wanted = profileVariantSlugs(profile);
    const bySlug = new Map(registry.variantRules().map((entry) => [String(entry.definition.slug), entry]));
    const variants = wanted.flatMap((slug) => {
      const entry = bySlug.get(slug);

      return entry === undefined ? [] : [entry];
    });
    const issues = wanted
      .filter((slug) => !bySlug.has(slug))
      .map((slug) => `${OPTIONAL_RULES.find((rule) => rule.variant === slug)?.name ?? slug} is on, but the core rules pack does not define it`);

    return { variants, issues };
  }

  /** Everything one character is worked out from under `profile`: content, variant rules and slot content. */
  async #context(document: CharacterDocument, profile: CampaignProfile = this.#profileOf(String(document.id))): Promise<{
    loaded: Loaded;
    registry: ContentRegistry;
    variants: ReadonlyArray<VariantRuleEntry>;
    slots: SlotContent;
    profile: CampaignProfile;
    variantIssues: Array<string>;
  }> {
    const loaded = await this.#forCharacter(document, profile);
    const { registry } = loaded;
    const { variants, issues } = this.#variants(profile, registry);

    return { loaded, registry, variants, slots: slotContentOf(registry, variants), profile, variantIssues: issues };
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
      variantRules: async (character: Character, loaded?: ContentRegistry) => {
        const profile = this.#profileOf(String(character.id));
        const registry = loaded ?? (await this.#forCharacter(character.document, profile)).registry;

        return this.#variants(profile, registry).variants;
      },
    };
  }

  #services(): { characters: CharacterService; files: PioneerFileService; generator: GenerateCharacterService; play: PlayService } {
    const content = this.#source();
    const books: ContentSource = { registry: async () => (await this.#registry(this.#defaultBooks(), [])).registry };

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
      homebrew: [...this.#profileOf(String(character.id)).homebrew],
      profile: this.#extras.get(String(character.id))?.profile ?? this.#defaultProfile,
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
  async #importText(text: string, profile?: string): Promise<{ character: Character; warnings: Array<string>; embedded: Array<EmbeddedPackOffer> }> {
    const { pioneer: raw, extras: rawExtras } = splitCharacterFile(JSON.parse(text));
    const packs = referencedPacks(raw);
    const { files } = this.#services();
    const json = z.json().parse(raw);

    // Load the books the file names before reading it, so its content resolves.
    await this.#base(packs);

    const preview = await files.preview(LOCAL_USER, json);
    const character = await files.import(LOCAL_USER, json);
    const id = String(character.id);
    this.#characterPacks.set(id, packs);

    try {
      this.#setExtras(id, readExtras(rawExtras, { defaultProfile: profile ?? this.#defaultProfile, imported: importedText(character.document) }).extras, profile);
    } catch (error) {
      await this.discard(id);
      throw error;
    }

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

  /** Keeps a character's extras; a profile the library lacks is reported, and the default one used meanwhile. */
  #setExtras(id: string, extras: CharacterExtras, profile?: string): void {
    const kept = profile === undefined ? extras : { ...extras, profile };
    this.#extras.set(id, kept);

    if (this.#profiles.has(kept.profile)) {
      this.#profileProblems.delete(id);
    } else {
      this.#profileProblems.set(id, `The file names the profile "${kept.profile}", which this library doesn't have; the default profile is used until it is moved to one`);
    }
  }

  /** A character's file text: the Pioneer character format, content named by pack and slug. */
  async #fileText(id: CharacterId): Promise<string> {
    const named = this.#characterPacks.get(String(id)) ?? new Set<string>();
    // Named against every loaded pack, not only the character's: a pick from a homebrew pack it no longer uses is
    // kept in the file (and flagged on the sheet), never lost. The profile's books are among them, so the first save
    // after a pick from a book outside the default profile names it too.
    const books = [...this.#profileOf(String(id)).books, ...named];
    const content: ContentSource = { registry: async () => (await this.#base(books)).registry };
    const files = new PioneerFileService({ repository: this.#repository, content, clock: this.#clock, homebrew: this.#homebrewStore });
    const file = (await files.export(LOCAL_USER, id)) as unknown as Record<string, unknown>;
    const extras = this.#extras.get(String(id)) ?? newExtras(this.#defaultProfile);
    // The character's homebrew in force is its profile's: the file says so, for any reader of it.
    const character = { ...(file['character'] as Record<string, unknown>), packs: [...this.#profileOf(String(id)).homebrew].toSorted() };

    return `${JSON.stringify(joinCharacterFile({ ...file, character }, extras), null, 2)}\n`;
  }

  async #saved(character: Character, cleared: ReadonlyArray<string> = []): Promise<EditResult> {
    const text = await this.#fileText(character.id);
    // What the file names now: a pick from a book outside the profile keeps that book loaded.
    this.#characterPacks.set(String(character.id), referencedPacks(splitCharacterFile(JSON.parse(text)).pioneer));

    return { summary: await this.#summaryOf(character), text, cleared };
  }

  /** A new level-1 character made by the character generator from the enabled books. */
  public async generate(request: GenerateRequest, profile: string = this.#defaultProfile): Promise<SavedCharacter> {
    const body: GenerateCharacterBody = {
      ...(request.name === undefined || request.name.trim() === '' ? {} : { name: request.name.trim() }),
      ...(request.role === undefined ? {} : { role: request.role }),
      ...(request.seed === undefined ? {} : { seed: request.seed }),
    } as GenerateCharacterBody;
    const books: ContentSource = { registry: async () => (await this.#registry(this.#profile(profile).books, [])).registry };
    const generator = new GenerateCharacterService(this.#repository, books, this.#clock);
    const { character } = await generator.generate(LOCAL_USER, body);
    this.#setExtras(String(character.id), newExtras(this.#profile(profile).id));
    const saved = await this.#saved(character);

    return { summary: saved.summary, text: saved.text, warnings: [], embedded: [] };
  }

  /**
   * A new, empty level-1 character for the creation wizard: named, with nothing picked (not even an ancestry) and at
   * full Hit Points (no damage taken). It lives in the engine only until the wizard saves its file.
   */
  public async createDraft(name: string, profile: string = this.#defaultProfile): Promise<EditResult> {
    const chosen = this.#profile(profile);
    const { registry } = await this.#registry(chosen.books, chosen.homebrew);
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
    this.#setExtras(String(character.id), newExtras(chosen.id));

    return this.#saved(character);
  }

  /** A character from a Pioneer character file the user picked; the returned text is what the library saves. */
  public async importFile(text: string, profile?: string): Promise<SavedCharacter> {
    // A file from another library may name a profile this one lacks: it goes to the default profile, and says so.
    const named = fileProfile(text);
    const stranger = profile === undefined && named !== undefined && !this.#profiles.has(named);
    const { character, warnings, embedded } = await this.#importText(text, stranger ? this.#defaultProfile : profile);

    if (stranger) {
      warnings.push(`The file's campaign profile "${named}" isn't in this library, so the character was put in "${this.#profile(this.#defaultProfile).name}"`);
    }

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
    const { pioneer, extras } = splitCharacterFile(JSON.parse(text));
    const read = readPioneerCharacter(pioneer as never, { id: current.id, ownerId: LOCAL_USER });

    if (!read.ok) {
      throw new Error(`The saved file can no longer be read (${read.problem})`);
    }

    const { extras: readBack } = readExtras(extras, { defaultProfile: this.#defaultProfile, imported: importedText(read.character) });
    const saved = await this.#restore(id, read.character);
    this.#setExtras(id, readBack);
    this.#characterPacks.set(id, referencedPacks(pioneer));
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
    this.#extras.delete(id);
    this.#profileProblems.delete(id);
    this.#timelines.delete(id);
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

    try {
      const { character, cleared } = await this.#services().characters.patch(LOCAL_USER, current.id, {
        expectedVersion: current.version,
        patch: parsed.data,
      });
      const { registry } = await this.#forCharacter(character.document);
      const names = this.#names(registry);
      // Build and sheet edits are saved at once (ADR 0017), so the session log takes them too: Undo is the way back.
      this.#log(id, editLabel(parsed.data, current.document, names), current.document, character.document);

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

    // A prepared cast names its slot: name it by the spell prepared there.
    if (command.field === 'castPrepared' || command.field === 'uncastPrepared') {
      const pick = document.build.choices[command.slot];

      names.set(String(command.slot), pick === undefined ? 'a spell' : (names.get(String(pick)) ?? 'a spell'));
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

  /** Runs `change` as one entry of the character's session log: Undo puts the character back as it was before. */
  async #logged(id: string, label: string, change: () => Promise<void>): Promise<EditResult> {
    const before = (await this.#character(id)).document;
    await change();
    const after = await this.#character(id);
    this.#log(id, label, before, after.document);

    return this.#saved(after);
  }

  /** Adds one edit to the character's session log (the newest `PLAY_LOG_MAX` are kept); a new edit drops what was undone. */
  #log(id: string, label: string, before: CharacterDocument, after: CharacterDocument): void {
    const log = this.#playLogs.get(id) ?? { done: [], undone: [] };

    log.done.push({ label, at: new Date(this.#clock.now().epochMilliseconds).toISOString(), before, after });
    log.done.splice(0, Math.max(0, log.done.length - PLAY_LOG_MAX));
    log.undone.length = 0;
    this.#playLogs.set(id, log);
  }

  /** Takes back the last edit of this session (play, build or sheet). */
  public async undo(id: string): Promise<EditResult> {
    const log = this.#playLogs.get(id);
    const last = log?.done.pop();

    if (log === undefined || last === undefined) {
      throw new Error('Nothing to undo');
    }

    log.undone.push(last);

    return this.#saved(await this.#restore(id, last.before));
  }

  /** Makes the last undone edit again. */
  public async redo(id: string): Promise<EditResult> {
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
    const { registry, slots, variants } = await this.#context(document);
    const inputs = characterStatisticInputs(registry, document, { slots, variants });
    const target = damageTargetOf(characterDefences(document, { registry, slots, inputs, variants }));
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
    const { registry, slots } = await this.#context(document);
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

    const items = itemContent(registry);
    const limits = staffLimits(characterGrants(document, slots), document.inventory.items, items);
    const highest = limits.highestRank === undefined ? 0 : Number(limits.highestRank);
    const staves = document.inventory.items
      .filter((item) => limits.staves.has(item.id))
      .map((item): PreparableStaffView => ({
        item: String(item.id),
        name: names.get(String(item.item)) ?? 'Staff',
        charges: highest,
        current: document.play.resources.staff[item.id] !== undefined,
      }));
    const expendable = [...limits.expendable].map((key): ExpendableSlotView => {
      const [entry = '', rank = '0'] = String(key).split(':');

      return { entry, rank: Number(rank), label: `Rank ${rank} ${humanise(entry)} slot (+${rank} charges)` };
    });

    return { modes, prepared, staves: highest === 0 ? [] : staves, expendable: staves.length === 0 ? [] : expendable };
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

      await this.#applyPlay(id, {
        field: 'dailyPreparations',
        ...(prepared.length === 0 ? {} : { prepared }),
        ...(request.staff === undefined ? {} : { staff: request.staff }),
        ...(request.staff === undefined || request.staffSlot === undefined ? {} : { slot: request.staffSlot }),
      } as PlayCommand);
    });
  }

  /**
   * Moves a character to another campaign profile. Picks the new profile doesn't allow stay, flagged; slots it no
   * longer has keep their picks for when they come back.
   */
  public async setProfile(id: string, profile: string): Promise<EditResult> {
    if (!this.#profiles.has(profile)) {
      throw new Error(`No profile ${profile}`);
    }

    const character = await this.#character(id);
    const extras = this.#extras.get(id) ?? newExtras(profile);
    this.#setExtras(id, { ...extras, profile });
    this.#playLogs.delete(id);
    this.#timelines.delete(id);

    return this.#saved(character);
  }

  async #buildContext(document: CharacterDocument, profile?: CampaignProfile): Promise<BuildContext & { loaded: Loaded; variantIssues: ReadonlyArray<string> }> {
    const context = await this.#context(document, profile);
    const { registry } = context;
    const allowed = allowedPacks(context.profile);
    const packs = this.#packInfo(registry);

    return {
      registry,
      slots: context.slots,
      names: this.#names(registry),
      packs,
      entryPacks: entryPackIndex(registry),
      loaded: context.loaded,
      variantIssues: context.variantIssues,
      disallowed: (pack) => (allowed.has(pack) ? undefined : `From ${packs.get(pack)?.title ?? pack}, which the profile "${context.profile.name}" doesn't allow`),
      profileName: context.profile.name,
    };
  }

  /**
   * The build timeline of `document`, reused while neither the document (its play state aside, which no slot reads)
   * nor the content changes: the builder asks for it after every pick and again for each slot's options.
   */
  #timeline(id: string, document: CharacterDocument, context: BuildContext): ReturnType<typeof buildSlots> {
    const key = JSON.stringify({ ...document, play: undefined });
    const known = this.#timelines.get(id);

    if (known !== undefined && known.key === key && known.registry === context.registry && known.slots === context.slots) {
      return known.result;
    }

    const result = buildSlots(document, context);
    this.#timelines.set(id, { key, registry: context.registry, slots: context.slots, result });

    return result;
  }

  /** Every choice slot of the character from 1st to 20th level, with status, for the wizard and level-up. */
  public async build(id: string): Promise<BuildView> {
    const { document } = await this.#character(id);
    const context = await this.#buildContext(document);
    const { slots, hidden } = this.#timeline(id, document, context);
    const level = Number(document.level);
    const issues = [...context.loaded.issues.map((issue) => `${issue.source}: ${issue.message}`), ...context.variantIssues];
    const profile = this.#profileStatus(id, document, context);
    const extras = this.#extras.get(id) ?? newExtras(this.#defaultProfile);

    return {
      id,
      name: String(document.name),
      level,
      slots,
      hidden,
      open: slots.filter((slot) => slot.status === 'open' && slot.level <= level).length,
      invalid: slots.filter((slot) => needsReselection(slot) && slot.level <= level).length,
      required: slots.filter((slot) => isOpenRequired(slot, level)).length,
      overrides: slots.filter((slot) => slot.override !== undefined).length,
      boosts: boostTable(document, context, slots),
      homebrew: {
        enabled: [...this.#profileOf(id).homebrew],
        available: this.#homebrew.filter((status) => status.ok && status.id !== undefined).map((status) => ({ id: status.id ?? '', title: status.title ?? status.id ?? '' })),
      },
      issues,
      timeline: levelSummaries(slots, level, classFeatureLevels(document, context.registry, context.names)),
      profile,
      entryNotes: Object.fromEntries(Object.entries(extras.entryNotes).filter(([key]) => key.startsWith('slot:'))),
    };
  }

  /** What one slot offers, with prerequisites and why an option is not available. */
  public async options(id: string, slot: string): Promise<ReadonlyArray<OptionView>> {
    const { document } = await this.#character(id);
    const context = await this.#buildContext(document);
    const view = this.#timeline(id, document, context).slots.find((each) => each.key === slot);

    return slotOptions(document, slot, context, view?.level ?? Number(document.level));
  }

  /**
   * The character's feats and class features for the Sheet (ADR 0018): each feat picked at or below its level with
   * the slot it fills, and each class feature by the level it comes at, every one an entry whose rules text opens.
   */
  public async features(id: string): Promise<CharacterFeaturesView> {
    const { document } = await this.#character(id);
    const context = await this.#buildContext(document);
    const { slots } = this.#timeline(id, document, context);
    const level = Number(document.level);
    const feats = slots
      .filter((slot) => slot.category === 'feats' && slot.selection !== undefined && slot.level <= level && slot.status !== 'planned' && slot.kind === 'choice')
      .map((slot) => ({
        id: slot.selection ?? '',
        name: slot.selectionName ?? slot.selection ?? '',
        slot: slot.label,
        level: slot.level,
        ...(slot.override === undefined ? {} : { override: true }),
        ...(needsReselection(slot) ? { invalid: true } : {}),
      }));
    const features = [...classFeatureLevels(document, context.registry, context.names)]
      .filter(([at]) => at <= level)
      .toSorted(([left], [right]) => left - right)
      .flatMap(([at, entries]) => entries.map((entry) => ({ ...entry, level: at })));

    return { feats, features };
  }

  /** One content entry in full: its facts and description, for the option the user is looking at. */
  public async detail(id: string, value: string, castRank?: number): Promise<EntryDetailView | undefined> {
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
      const hp = data['hitPoints'] ?? data['hp'];

      if (Array.isArray(key)) facts.push({ label: 'Key attribute', value: key.map((option: string) => ATTRIBUTE_NAMES[option] ?? option).join(' or ') });
      if (typeof hp === 'number') facts.push({ label: 'Hit Points', value: `${hp} + Constitution modifier per level` });
    }

    if (entry.kind === 'class' && typeof data['additionalSkills'] === 'number') {
      facts.push({ label: 'Trained skills', value: `${data['additionalSkills']} more of your choice, plus your Intelligence modifier` });
    }

    // A class grants a feature a level: the timeline lists them, so the facts don't.
    if (entry.kind !== 'class') {
      facts.push(...grantFacts(entry.rules as unknown, names));
    }

    if (entry.kind === 'spell' || entry.kind === 'ritual') {
      facts.push(...spellFacts(data, castRank));
    }

    if (ITEM_KINDS.has(entry.kind)) {
      facts.push(...itemFacts(data));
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

  /** The character's actions, reactions and free actions, each with whether it can be used now (content driven). */
  public async abilities(id: string): Promise<ReadonlyArray<AbilityView>> {
    const { document } = await this.#character(id);
    const { registry, slots, variants } = await this.#context(document);
    const names = this.#names(registry);
    const { inputs } = deriveSheet(document, registry, names, id, variants);

    return abilitiesView({ document, sources: { registry, slots, inputs, variants }, names, counted: countedOf(document, registry, slots), english: englishMessage });
  }

  /** A prepared entry's spellbook, and the spells of its list that could be learned (ADR 0013). */
  public async spellbook(id: string, entry: string, query = ''): Promise<SpellbookView | undefined> {
    const { document } = await this.#character(id);
    const { slots } = await this.#context(document);

    return spellbookView(document, slots, entry, query);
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
    const context = await this.#context(document);
    const { loaded, registry, slots, variants } = context;
    const started = performance.now();
    const names = this.#names(registry);
    const derived = deriveSheet(document, registry, names, id, variants);
    const { view } = derived;
    const deriveMs = performance.now() - started;
    const { inputs } = derived;
    const play = playView({ document, registry, slots, names, sources: { registry, slots, inputs, variants }, sheet: view });
    const adjustments = adjustmentViews(document, derived.statistics, derived.targets);
    const extras = this.#extras.get(id) ?? newExtras(this.#defaultProfile);
    const strength = view.attributes.find((attribute) => attribute.key === 'attribute:str')?.total ?? 0;
    const homebrewPacks = new Set(registry.packs.filter((pack) => String(pack.manifest.license) === 'homebrew').map((pack) => String(pack.id)));
    const max = view.hp.total;

    return {
      view: { ...view, issues: [...view.issues, ...context.variantIssues, ...adjustments.flatMap((each) => (each.problem === undefined ? [] : [`Manual adjustment "${each.label}": ${each.problem}`]))] },
      timing: { load: loaded.timing, deriveMs },
      contentIssues: loaded.issues,
      hitPoints: {
        current: max === undefined ? undefined : Number(currentHitPoints(document.play.hp, max as never)),
        max,
        temp: Number(document.play.hp.temp),
      },
      inventory: inventoryView(document, registry, { strength, homebrewPacks }),
      toggles: toggleViews(document, itemContent(registry), slots),
      companions: buildCompanionViews(document, slots),
      spells: spellListViews(document, registry, slots),
      play,
      log: this.#logView(id),
      adjustments,
      profile: this.#profileStatus(id, document, { registry, slots, entryPacks: entryPackIndex(registry), packs: this.#packInfo(registry), profile: context.profile }),
      extras,
    };
  }

  /** The character's profile, and what it reports: a profile the library lacks, picks it doesn't allow. */
  #profileStatus(
    id: string,
    document: CharacterDocument,
    context: {
      readonly registry: ContentRegistry;
      readonly slots: SlotContent;
      readonly entryPacks: ReadonlyMap<string, string>;
      readonly packs: ReadonlyMap<string, { readonly title: string }>;
      readonly profile?: CampaignProfile;
    },
  ): ProfileStatus {
    const profile = context.profile ?? this.#profileOf(id);
    const problem = this.#profileProblems.get(id);
    const allowed = allowedPacks(profile);
    const noDeity = deitySlotEmpty(document, { slots: context.slots, entryPacks: context.entryPacks, disallowed: (pack) => (allowed.has(pack) ? undefined : pack) });

    return {
      id: profile.id,
      name: profile.name,
      rules: OPTIONAL_RULES.filter((rule) => profile.rules[rule.id]).map((rule) => rule.name),
      issues: [
        ...(problem === undefined ? [] : [problem]),
        ...disallowedPicks(document, profile, context.entryPacks, this.#names(context.registry)).map(
          (pick) => `${pick.name} comes from ${context.packs.get(pick.pack)?.title ?? pick.pack}, which the profile "${profile.name}" doesn't allow`,
        ),
        ...(noDeity ? [emptyDeityMessage(profile.name)] : []),
      ],
    };
  }

  /**
   * What a proposed version of a profile would do to each of its characters, worked out in full under it: headline
   * numbers that change, picks that would need re-selection or come from content it no longer allows, slots gained
   * or lost, and new problems. Nothing is changed.
   */
  public async profileImpact(proposed: CampaignProfile): Promise<ProfileImpact> {
    const started = performance.now();
    const next = CampaignProfile.parse(proposed);
    const current = this.#profiles.get(next.id);
    const ids = [...this.#extras.entries()].filter(([, extras]) => extras.profile === next.id).map(([id]) => id);
    const characters: Array<CharacterImpact> = [];

    for (const id of ids) {
      const impact = await this.#impact(id, current ?? next, next);

      if (impact !== undefined) {
        characters.push(impact);
      }
    }

    return { profile: next.id, characters, ms: performance.now() - started };
  }

  /** What moving one character to the profile `profile` would do to it, as the impact check reports it. */
  public async moveImpact(id: string, profile: string): Promise<ProfileImpact> {
    const started = performance.now();
    const target = this.#profiles.get(profile);

    if (target === undefined) {
      throw new Error(`No profile ${profile}`);
    }

    const impact = await this.#impact(id, this.#profileOf(id), target);

    return { profile, characters: impact === undefined ? [] : [impact], ms: performance.now() - started };
  }

  /** Replaces the library's profiles (after an edit); content already loaded stays loaded. */
  public async setProfiles(profiles: ReadonlyArray<CampaignProfile>, defaultProfile: string): Promise<ReadonlyArray<string>> {
    const parsed = profiles.map((profile) => CampaignProfile.parse(profile));

    if (parsed.length === 0 || !parsed.some((profile) => profile.id === defaultProfile)) {
      throw new Error('The default profile must be one of the profiles');
    }

    this.#profiles = new Map(parsed.map((profile) => [profile.id, profile]));
    this.#defaultProfile = defaultProfile;
    this.#timelines.clear();

    for (const [id, extras] of this.#extras) {
      this.#setExtras(id, extras);
    }

    return parsed.flatMap((profile) => unsupportedRulesOn(profile).map((rule) => `${profile.name}: ${rule.name} is not supported yet`));
  }

  /** One character under `before` and under `after`, compared; undefined when it is not in the repository. */
  async #impact(id: string, before: CampaignProfile, after: CampaignProfile): Promise<CharacterImpact | undefined> {
    let document: CharacterDocument;

    try {
      ({ document } = await this.#character(id));
    } catch {
      return undefined;
    }

    const was = await this.#evaluate(id, document, before);
    const will = await this.#evaluate(id, document, after);
    const numbers = [...will.numbers.entries()]
      .map(([key, value]) => ({ key, label: value.label, before: was.numbers.get(key)?.total, after: value.total }))
      .filter((change) => change.before !== change.after);

    for (const [key, value] of was.numbers) {
      if (!will.numbers.has(key)) {
        numbers.push({ key, label: value.label, before: value.total, after: undefined });
      }
    }

    const broken = [...will.broken.entries()].filter(([key]) => !was.broken.has(key)).map(([, text]) => text);
    const gained = [...will.open.entries()].filter(([key]) => !was.open.has(key) && !was.filled.has(key)).map(([, text]) => text);
    const lost = [...was.filled.entries()].filter(([key]) => !will.filled.has(key) && !will.broken.has(key)).map(([, text]) => text);
    const issues = will.issues.filter((issue) => !was.issues.includes(issue));

    return {
      id,
      name: String(document.name),
      level: Number(document.level),
      numbers,
      broken,
      gained,
      lost,
      issues,
      unchanged: numbers.length === 0 && broken.length === 0 && gained.length === 0 && lost.length === 0 && issues.length === 0,
    };
  }

  /** One character worked out under `profile`, for the impact check. */
  async #evaluate(
    id: string,
    document: CharacterDocument,
    profile: CampaignProfile,
  ): Promise<{
    numbers: Map<string, { label: string; total: number | undefined }>;
    broken: Map<string, string>;
    open: Map<string, string>;
    filled: Map<string, string>;
    issues: Array<string>;
  }> {
    const context = await this.#buildContext(document, profile);
    const { variants } = this.#variants(profile, context.registry);
    const { view } = deriveSheet(document, context.registry, context.names, id, variants);
    // Under its own profile the character's timeline is usually cached already.
    const { slots } = profile === this.#profileOf(id) ? this.#timeline(id, document, context) : buildSlots(document, context);
    const level = Number(document.level);
    const numbers = new Map<string, { label: string; total: number | undefined }>();
    const keep = (stat: { readonly key: string; readonly label: string; readonly total: number | undefined } | undefined): void => {
      if (stat !== undefined) {
        numbers.set(stat.key, { label: stat.label, total: stat.total });
      }
    };

    [view.hp, view.ac, ...view.saves, view.perception, view.classDc, view.speed, ...view.spellcasting.flatMap((entry) => [entry.attack, entry.dc]), ...view.skills, ...view.strikes.map((strike) => strike.attack), ...view.attributes].forEach(keep);

    const at = (slot: SlotView): string => `Level ${slot.level}: ${slot.label}${slot.selectionName === undefined ? '' : ` (${slot.selectionName})`}`;
    const current = slots.filter((slot) => slot.level <= level);
    const status = this.#profileStatus(id, document, { ...context, profile });

    return {
      numbers,
      broken: new Map(current.filter((slot) => slot.status === 'invalid').map((slot) => [slot.key, `${at(slot)} — ${slot.reason ?? 'needs re-selection'}`])),
      open: new Map(current.filter((slot) => slot.status === 'open').map((slot) => [slot.key, at(slot)])),
      filled: new Map(current.filter((slot) => slot.status === 'filled').map((slot) => [slot.key, at(slot)])),
      issues: [...view.issues, ...context.variantIssues, ...status.issues],
    };
  }

  /** A character's summary as it is now (after a profile edit, say). */
  public async summary(id: string): Promise<CharacterSummary> {
    return this.#summaryOf(await this.#character(id));
  }

  /** A character's notes, entry notes, custom entries and profile. */
  public async extras(id: string): Promise<CharacterExtras> {
    await this.#character(id);

    return this.#extras.get(id) ?? newExtras(this.#defaultProfile);
  }

  /** Replaces a character's extras after checking them; the profile stays as it is (`setProfile` moves it). */
  async #editExtras(id: string, change: (extras: CharacterExtras) => CharacterExtras): Promise<EditResult> {
    const character = await this.#character(id);
    const current = this.#extras.get(id) ?? newExtras(this.#defaultProfile);
    const parsed = CharacterExtras.safeParse({ ...change(current), profile: current.profile });

    if (!parsed.success) {
      throw new Error(parsed.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; '));
    }

    this.#extras.set(id, parsed.data);

    return this.#saved(character);
  }

  /** Sets the character's note sections (titles and text), in order. */
  public async setNotes(id: string, sections: ReadonlyArray<NoteSection>): Promise<EditResult> {
    const ids = sections.map((section) => section.id);

    if (new Set(ids).size !== ids.length) {
      throw new Error('Two note sections have the same id');
    }

    return this.#editExtras(id, (extras) => ({ ...extras, notes: [...sections] }));
  }

  /** Sets (or, with empty text, removes) the note on a pick, item, spell or custom entry. */
  public async setEntryNote(id: string, key: string, text: string): Promise<EditResult> {
    const parsed = EntryNoteKey.safeParse(key);

    if (!parsed.success) {
      throw new Error(`Not a note target: ${key}`);
    }

    return this.#editExtras(id, (extras) => {
      const { [key]: _old, ...rest } = extras.entryNotes;

      return { ...extras, entryNotes: text.trim() === '' ? rest : { ...rest, [key]: text } };
    });
  }

  /** Sets the character's custom entries (abilities, actions, items, features, notes), in order. */
  public async setCustomEntries(id: string, entries: ReadonlyArray<CustomEntry>): Promise<EditResult> {
    const ids = entries.map((entry) => entry.id);

    if (new Set(ids).size !== ids.length) {
      throw new Error('Two custom entries have the same id');
    }

    return this.#editExtras(id, (extras) => {
      const kept = new Set(ids.map((each) => `custom:${each}`));
      const entryNotes = Object.fromEntries(Object.entries(extras.entryNotes).filter(([key]) => !key.startsWith('custom:') || kept.has(key)));

      return { ...extras, customEntries: [...entries], entryNotes };
    });
  }

  /** What a manual adjustment can target for this character: its statistics, by name. */
  public async adjustmentTargets(id: string): Promise<ReadonlyArray<AdjustmentTarget>> {
    const { document } = await this.#character(id);
    const { registry, variants } = await this.#context(document);

    return deriveSheet(document, registry, this.#names(registry), id, variants).targets;
  }

  /**
   * Adds a labelled manual adjustment: a typed modifier on one statistic, applied by the engine with the stacking
   * rules and listed in its breakdown as "Manual: <label>". A target the character has no statistic for is refused.
   */
  public async addAdjustment(id: string, input: AdjustmentInput): Promise<EditResult> {
    const targets = await this.adjustmentTargets(id);

    if (!targets.some((target) => target.key === input.target)) {
      throw new Error(`"${input.target}" is not a statistic this character has; pick one of the listed targets`);
    }

    if (!Number.isInteger(input.value) || input.value === 0 || Math.abs(input.value) > 1000) {
      throw new Error('An adjustment is a whole number from −1000 to 1000, not 0');
    }

    if (!ADJUSTMENT_TYPES.includes(input.type)) {
      throw new Error(`Not a bonus type: ${input.type}`);
    }

    const label = input.label.trim();

    if (label === '') {
      throw new Error('An adjustment needs a label');
    }

    return this.edit(id, {
      field: 'addCustomEffect',
      effect: { name: label, reason: input.note?.trim() || label, lines: [{ target: input.target, value: input.value, type: input.type }] },
    } as unknown as CharacterPatch);
  }

  /** Switches a manual adjustment on or off. */
  public async toggleAdjustment(id: string, adjustment: string, enabled: boolean): Promise<EditResult> {
    return this.edit(id, { field: 'toggleCustomEffect', id: adjustment, enabled } as unknown as CharacterPatch);
  }

  /** Removes a manual adjustment (the file keeps it, marked removed, as Pioneer's record does). */
  public async removeAdjustment(id: string, adjustment: string): Promise<EditResult> {
    return this.edit(id, { field: 'removeCustomEffect', id: adjustment, reason: 'Removed in the character manager' } as unknown as CharacterPatch);
  }
}

/** The packs a profile allows: the core rules, its books and its homebrew. */
export function allowedPacks(profile: CampaignProfile): Set<string> {
  return new Set([CORE_RULES_PACK, ...profile.books, ...profile.homebrew]);
}

/** The picks and items of `document` whose content comes from a pack `profile` doesn't allow. */
export function disallowedPicks(
  document: CharacterDocument,
  profile: CampaignProfile,
  entryPacks: ReadonlyMap<string, string>,
  names: ReadonlyMap<string, string>,
): Array<{ readonly id: string; readonly name: string; readonly pack: string }> {
  const allowed = allowedPacks(profile);
  const ids = new Set<string>([
    ...Object.values(document.build.choices).map(String),
    ...document.inventory.items.map((line) => String(line.item)),
  ]);

  return [...ids].flatMap((id) => {
    const pack = entryPacks.get(id);

    return pack === undefined || allowed.has(pack) ? [] : [{ id, name: names.get(id) ?? id, pack }];
  });
}

/** The text Pioneer's character carries (an import's notes, appearance and personality), as plain text. */
function importedText(document: CharacterDocument): ImportedText {
  return {
    notes: richTextPlain(document.notes),
    appearance: richTextPlain(document.appearance),
    personality: richTextPlain(document.personality),
  };
}

/**
 * What an entry's rule elements give, as facts an origin card or picker shows (ADR 0018): the skills it trains
 * (`Proficiency` on a skill or Lore, a chosen skill as "a skill you choose") and the entries it grants by name.
 */
export function grantFacts(rules: unknown, names: ReadonlyMap<string, string>): Array<{ label: string; value: string }> {
  const list = Array.isArray(rules) ? (rules as ReadonlyArray<{ readonly key?: unknown; readonly selector?: unknown; readonly rank?: unknown; readonly item?: unknown }>) : [];
  const trained: Array<string> = [];
  const grants: Array<string> = [];

  for (const rule of list) {
    if (rule.key === 'Proficiency' && rule.rank === 'trained') {
      if (typeof rule.selector === 'string' && rule.selector.startsWith('skill:')) {
        const skill = rule.selector.slice('skill:'.length);
        trained.push(skill.startsWith('lore:') ? `${humanise(skill.slice('lore:'.length))} Lore` : humanise(skill));
      } else if (rule.selector !== null && typeof rule.selector === 'object' && String((rule.selector as { readonly prefix?: unknown }).prefix) === 'skill') {
        trained.push('a skill you choose');
      }
    } else if (rule.key === 'GrantItem' && typeof rule.item === 'string') {
      const name = names.get(rule.item);

      if (name !== undefined) {
        grants.push(name);
      }
    }
  }

  return [
    ...(trained.length === 0 ? [] : [{ label: 'Trained', value: trained.join(', ') }]),
    ...(grants.length === 0 ? [] : [{ label: 'Grants', value: grants.join(', ') }]),
  ];
}

/**
 * The class features each class of the character grants at each level, by name: its `GrantItem`s, at the level their
 * `self:level` predicate opens them (1st without one).
 */
export function classFeatureLevels(document: CharacterDocument, registry: ContentRegistry, names: ReadonlyMap<string, string>): Map<number, Array<FeatureEntry>> {
  const levels = new Map<number, Array<FeatureEntry>>();
  const classes = [CLASS_SLOT, 'second-class'].map((slot) => document.build.choices[slot as keyof typeof document.build.choices]).filter((value) => value !== undefined);

  for (const value of classes) {
    const entry = registry.packs.flatMap((pack) => pack.otherEntries).find((each) => String(each.id) === String(value));
    const rules = (entry as { readonly rules?: ReadonlyArray<{ readonly key?: string; readonly item?: unknown; readonly predicate?: unknown }> } | undefined)?.rules ?? [];

    for (const rule of rules) {
      if (rule.key !== 'GrantItem' || typeof rule.item !== 'string') {
        continue;
      }

      const name = names.get(rule.item);

      if (name === undefined) {
        continue;
      }

      const match = /\{"gte":\["self:level",(\d+)\]\}/u.exec(JSON.stringify(rule.predicate ?? {}));
      const level = match === null ? 1 : Number(match[1]);
      levels.set(level, [...(levels.get(level) ?? []), { id: rule.item, name }]);
    }
  }

  return levels;
}

/**
 * Slot content by registry and variant rules in force: building it indexes every pack, and the domain's read caches
 * are keyed by it.
 */
const SLOT_CONTENT = new WeakMap<ContentRegistry, Map<string, SlotContent>>();

/** The slot content of `registry` with `variants` in force, built once per registry and set of variants. */
export function slotContentOf(registry: ContentRegistry, variants: ReadonlyArray<VariantRuleEntry> = []): SlotContent {
  const byVariants = SLOT_CONTENT.get(registry) ?? new Map<string, SlotContent>();
  const key = variants.map((variant) => String(variant.id)).toSorted().join(',');
  const known = byVariants.get(key) ?? slotContent(registry, variants);
  byVariants.set(key, known);
  SLOT_CONTENT.set(registry, byVariants);

  return known;
}

/** Every number of the sheet for `document` over `registry`, with `variants` in force (none by default). */
export function sheetView(
  document: CharacterDocument,
  registry: ContentRegistry,
  names: ReadonlyMap<string, string>,
  id: string,
  variants: ReadonlyArray<VariantRuleEntry> = [],
): SheetView {
  return deriveSheet(document, registry, names, id, variants).view;
}

/** The sheet, with the statistics and inputs it was read from and what a manual adjustment can target. */
export function deriveSheet(
  document: CharacterDocument,
  registry: ContentRegistry,
  names: ReadonlyMap<string, string>,
  id: string,
  variants: ReadonlyArray<VariantRuleEntry> = [],
): { view: SheetView; statistics: ReadonlyMap<Selector, StatisticResult>; inputs: StatisticInputs; targets: ReadonlyArray<AdjustmentTarget> } {
  const slots = slotContentOf(registry, variants);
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

  const issues = [...failedStatistics(statistics), ...alterationIssues(inputs.weapons ?? [], names)];

  if (statistics.size === 0) {
    issues.push('Nothing could be derived: the core rules pack (proficiency table) is not loaded');
  }

  const view: SheetView = {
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

  return { view, statistics, inputs, targets: adjustmentTargets(view) };
}

function humaniseEntry(slug: string): string {
  return slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
