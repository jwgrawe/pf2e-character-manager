import { AncestryId, ContentPackId, VariantRuleId } from '@pioneer/rules/sdk';
import { Endpoint, FacetPage, HttpMethod, listQuery, NoBody, NoParams, NoQuery } from '@pioneer/shared/kernel';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { Character } from './character';
import { CharacterAllies } from './character-allies';
import { CharacterCompanionContract } from './character-companion-contract';
import { CharacterId, CharacterName } from './character-fields';
import { CharacterPacks, EnablePackBody } from './character-packs';
import { CharacterFacetQuery, CharacterFilters, CharacterPage, FIRST_PAGE, PageNumber } from './character-page';
import { PatchCharacterBody } from './character-patch';
import { CharacterRuleLimitContract } from './character-rule-limit-contract';
import { CharacterSheet, PatchedCharacterSheet } from './character-sheet';
import { CharacterSheetBundle } from './character-sheet-bundle';
import { CharacterVariantRules, EnableVariantRuleBody } from './character-variant-rules';
import { FeatDisplayChoice, SetFeatDisplayBody } from './feat-display';
import { GenerateCharacterBody, GeneratedCharacter } from './generate-character-contract';
import { CharacterPlay, PatchedPlay, PatchPlayBody } from './play-state';
import { RuleLimitsSchema } from './rule-limits';
import { SetSheetModeBody, SheetModeChoice } from './sheet-mode';
import { UnenabledContent } from './unenabled-content';

const ById = z.object({ id: CharacterId });
const ByPack = z.object({ id: CharacterId, packId: ContentPackId });
const ByVariantRule = z.object({ id: CharacterId, variantId: VariantRuleId });

/** The only orders the character list supports; each is backed by an index. */
export const CharacterSort = {
  CreatedAt: 'created-at',
  Name: 'name',
  Level: 'level',
  UpdatedAt: 'updated-at',
} as const;

export type CharacterSort = ValueOf<typeof CharacterSort>;

export const CharacterListQuery = listQuery(CharacterSort, CharacterSort.CreatedAt);

export type CharacterListQuery = z.output<typeof CharacterListQuery>;

/** The home list: the list's orders, a page of them, and the filters that narrow it. */
export const CharacterPageQuery = CharacterListQuery.extend({
  filters: CharacterFilters,
  page: PageNumber.default(FIRST_PAGE),
});

export type CharacterPageQuery = z.output<typeof CharacterPageQuery>;

export const CreateCharacterBody = z.object({ name: CharacterName, ancestry: AncestryId });

export type CreateCharacterBody = z.infer<typeof CreateCharacterBody>;

/** The character HTTP API, shared by `character-infrastructure` and `character-feature`. */
export const CharacterContract = {
  /** The signed-in user's characters, a page of them, narrowed by the filters; the page says how many there are. */
  list: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters',
    params: NoParams,
    query: CharacterPageQuery,
    body: NoBody,
    response: CharacterPage,
  }),
  /**
   * The values one property takes among the signed-in user's characters, each with how many have it, most common
   * first. The conditions in `filters` narrow what is counted, except the property's own, so picking a value does not
   * hide the others. `search` finds values and `page` pages them.
   */
  facets: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/facets',
    params: NoParams,
    query: CharacterFacetQuery,
    body: NoBody,
    response: FacetPage,
  }),
  get: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/:id',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: CharacterSheet,
  }),
  /**
   * The sheet and everything it always needs on opening, in one request: its rule limits and, for the owner alone, play
   * state, the viewer's tab and feat display, packs, variant rules, rule limit settings and unenabled content. A
   * campaign's GM gets the sheet and its rule limits.
   */
  sheetBundle: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/:id/sheet',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: CharacterSheetBundle,
  }),
  create: new Endpoint({
    method: HttpMethod.Post,
    path: '/characters',
    params: NoParams,
    query: NoQuery,
    body: CreateCharacterBody,
    response: Character.codec,
  }),
  /** Signed in: makes a character at random from a level and an optional seed, and answers with it and its seed. */
  generate: new Endpoint({
    method: HttpMethod.Post,
    path: '/characters/generate',
    params: NoParams,
    query: NoQuery,
    body: GenerateCharacterBody,
    response: GeneratedCharacter,
  }),
  patch: new Endpoint({
    method: HttpMethod.Patch,
    path: '/characters/:id',
    params: ById,
    query: NoQuery,
    body: PatchCharacterBody,
    response: PatchedCharacterSheet,
  }),
  /** The signed-in user's archived characters (ADR-0062), in the same orders as the list. */
  archived: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/archived',
    params: NoParams,
    query: CharacterListQuery,
    body: NoBody,
    response: z.array(Character.codec),
  }),
  /** Owner only: archives the character, which then reads as missing everywhere but the archived list. Archiving twice is harmless. */
  archive: new Endpoint({
    method: HttpMethod.Post,
    path: '/characters/:id/archive',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: Character.codec,
  }),
  /** Owner only: brings an archived character back as it was. Restoring a live one is harmless. */
  restore: new Endpoint({
    method: HttpMethod.Post,
    path: '/characters/:id/restore',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: Character.codec,
  }),
  /** Play state, apart from the build: its own revision, so build saves and play edits never conflict (#343). */
  play: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/:id/play',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: CharacterPlay,
  }),
  patchPlay: new Endpoint({
    method: HttpMethod.Patch,
    path: '/characters/:id/play',
    params: ById,
    query: NoQuery,
    body: PatchPlayBody,
    response: PatchedPlay,
  }),
  /** The tab the signed-in user last had open on this character's sheet, if any. */
  sheetMode: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/:id/sheet-mode',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: SheetModeChoice,
  }),
  /** Remembers the tab the signed-in user switched to. Not a character edit: the version stays the same. */
  setSheetMode: new Endpoint({
    method: HttpMethod.Patch,
    path: '/characters/:id/sheet-mode',
    params: ById,
    query: NoQuery,
    body: SetSheetModeBody,
    response: SheetModeChoice,
  }),
  /** The sections where the signed-in user shows this character's grant-only feats. */
  featDisplay: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/:id/feat-display',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: FeatDisplayChoice,
  }),
  /** Shows or hides the grant-only feats in one section. Not a character edit: the version stays the same. */
  setFeatDisplay: new Endpoint({
    method: HttpMethod.Patch,
    path: '/characters/:id/feat-display',
    params: ById,
    query: NoQuery,
    body: SetFeatDisplayBody,
    response: FeatDisplayChoice,
  }),
  /** The rest of the party of the campaign this character is in, who may be named as the giver of an effect. Owner only. */
  allies: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/:id/allies',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: CharacterAllies,
  }),
  /** The packs this character uses, and who decides them: its owner, or the campaign it is attached to. */
  packs: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/:id/packs',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: CharacterPacks,
  }),
  /**
   * Owner only: enables a pack they may read, with the packs it extends. A character in a campaign uses the campaign's
   * packs, so that is a 409; so is a pack extending one the owner cannot read. A pack they cannot read is a 404.
   * Enabling it twice is harmless.
   */
  enablePack: new Endpoint({
    method: HttpMethod.Post,
    path: '/characters/:id/packs',
    params: ById,
    query: NoQuery,
    body: EnablePackBody,
    response: CharacterPacks,
  }),
  /**
   * Owner only: stops the character using a homebrew pack. Official packs are always on, a pack an enabled pack
   * extends stays on, and a campaign's packs are not the character's to change: each is a 409. Disabling it twice is
   * harmless.
   */
  disablePack: new Endpoint({
    method: HttpMethod.Delete,
    path: '/characters/:id/packs/:packId',
    params: ByPack,
    query: NoQuery,
    body: NoBody,
    response: CharacterPacks,
  }),
  /**
   * The table limits this character's inventory is held to: its campaign's when it is attached to one, else the core
   * rules' (ADR-0064).
   */
  ruleLimits: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/:id/rule-limits',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: RuleLimitsSchema,
  }),
  /** The variant rules in force for this character, and who decides them: its owner, or the campaign it is attached to. */
  variantRules: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/:id/variant-rules',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: CharacterVariantRules,
  }),
  /**
   * Owner only: enables a variant rule of a pack in force. A character in a campaign uses the campaign's variant rules,
   * so that is a 409. A variant rule that is not in a pack in force is a 404. Enabling it twice is harmless.
   */
  enableVariantRule: new Endpoint({
    method: HttpMethod.Post,
    path: '/characters/:id/variant-rules',
    params: ById,
    query: NoQuery,
    body: EnableVariantRuleBody,
    response: CharacterVariantRules,
  }),
  /**
   * Owner only: stops the character using a variant rule. A campaign's variant rules are not the character's to
   * change: that is a 409. Disabling it twice is harmless.
   */
  disableVariantRule: new Endpoint({
    method: HttpMethod.Delete,
    path: '/characters/:id/variant-rules/:variantId',
    params: ByVariantRule,
    query: NoQuery,
    body: NoBody,
    response: CharacterVariantRules,
  }),
  /**
   * What the character uses that its campaign has not enabled: variant rules, homebrew packs and the items carried from
   * them. A warning only, empty while the character is in no campaign. Owner only; anyone else gets a 404.
   */
  unenabledContent: new Endpoint({
    method: HttpMethod.Get,
    path: '/characters/:id/unenabled-content',
    params: ById,
    query: NoQuery,
    body: NoBody,
    response: UnenabledContent,
  }),
  ...CharacterRuleLimitContract,
  ...CharacterCompanionContract,
} as const;
