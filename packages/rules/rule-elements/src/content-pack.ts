import {
  ContentText,
  PackId,
  ProficiencyBonusTable,
  RollOptionNamespaces,
  RulesMessage,
  StatisticDefinition,
} from '@pioneer/rules/core';
import type { EntrySlug, Selector } from '@pioneer/rules/core';
import { AncestryDefinition, ContentLicenseSchema, envelope, NPC_ONLY, npcDetailsOnNpc } from '@pioneer/rules/sdk';
import { issueParams, message } from '@pioneer/shared/kernel';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { CreatureDefinition, EntryRules, VariantRuleDefinition } from './typed-content';
import { ContentEntry } from './typed-content-entry';

export const ContentPackManifest = z.object({
  /** Prefix of every content key in the pack, e.g. `player-core`. */
  id: PackId,
  title: ContentText,
  publisher: ContentText,
  license: ContentLicenseSchema,
});

export type ContentPackManifest = z.infer<typeof ContentPackManifest>;

/** Who can enable a pack: official packs are public; a homebrew pack starts private to its owner. */
export const PackVisibility = {
  Private: 'private',
  /** Members of the campaigns the pack is enabled in. */
  Campaign: 'campaign',
  Public: 'public',
} as const;

export type PackVisibility = ValueOf<typeof PackVisibility>;

function uniqueSlugs(entries: ReadonlyArray<{ readonly slug: EntrySlug }>): boolean {
  return new Set(entries.map((entry) => entry.slug)).size === entries.length;
}

/**
 * Every pack entry cites its sources, as the `ContentEntry` envelope does (ADR-0005), so the catalog can check packs
 * against the book registry before Epic 2.3 moves them onto the envelope.
 */
const sourced = { sources: envelope.sources, supersedes: envelope.supersedes };

/**
 * An ancestry with its rule elements: the features it grants (Keen Eyes) and its ancestry feat slots. Absent for a pack
 * written before the envelope, which grants nothing. Its rarity and description come along so a character builder can
 * show the ancestry's text; both are absent for a pack written before the envelope.
 */
export const PackAncestry = AncestryDefinition.extend({
  ...sourced,
  rules: EntryRules.optional(),
  rarity: envelope.rarity.optional(),
  description: envelope.description.optional(),
});

export type PackAncestry = z.infer<typeof PackAncestry>;

export const PackCreature = CreatureDefinition.extend(sourced).refine(npcDetailsOnNpc, NPC_ONLY);

export type PackCreature = z.infer<typeof PackCreature>;

export const PackStatistic = StatisticDefinition.extend(sourced);

export type PackStatistic = z.infer<typeof PackStatistic>;

/** A pack's statistics: modifiers and references find a statistic by selector, so each selector is used once. */
const Statistics = z
  .array(PackStatistic)
  .readonly()
  .refine(uniqueSlugs, 'Duplicate statistic slug')
  .check((context) => {
    const seen = new Set<Selector>();

    for (const [index, { selector }] of context.value.entries()) {
      if (seen.has(selector)) {
        const { params } = issueParams(message(RulesMessage.DuplicateSelector, { selector }));
        context.issues.push({ code: 'custom', input: selector, path: [index, 'selector'], params });
      }

      seen.add(selector);
    }
  });

export const ContentPackSchema = z.object({
  manifest: ContentPackManifest,
  ancestries: z.array(PackAncestry).readonly().refine(uniqueSlugs, 'Duplicate ancestry slug'),
  creatures: z.array(PackCreature).readonly().refine(uniqueSlugs, 'Duplicate creature slug'),
  /** Optional, so packs without statistics need not list them. */
  statistics: Statistics.default([]),
  /** How proficiency ranks become bonuses: the core rules pack defines it, and a pack registered later may restate it. */
  proficiencyBonus: ProficiencyBonusTable.optional(),
  variantRules: z
    .array(VariantRuleDefinition)
    .readonly()
    .refine(uniqueSlugs, 'Duplicate variant rule slug')
    .default([]),
  /** How each roll option namespace reads when missing: the core rules pack lists Foundry's, and any pack may add more. */
  rollOptionNamespaces: RollOptionNamespaces.default({}),
  /** Entries of kinds the registry doesn't hold yet (languages, senses), kept so source checks and coverage see them. */
  otherEntries: z.array(ContentEntry).readonly().default([]),
});

/**
 * A book (or homebrew set) of rules content, as `ContentRegistry` holds it. Official packs are JSON under
 * `content/packs`, read with `contentPackFromFiles`; tests build packs with `ContentPack.define`, which validates
 * eagerly.
 */
export class ContentPack {
  public readonly manifest: ContentPackManifest;
  public readonly ancestries: ReadonlyArray<PackAncestry>;
  public readonly creatures: ReadonlyArray<PackCreature>;
  public readonly statistics: ReadonlyArray<PackStatistic>;
  public readonly proficiencyBonus: ProficiencyBonusTable | undefined;
  public readonly variantRules: ReadonlyArray<VariantRuleDefinition>;
  public readonly rollOptionNamespaces: RollOptionNamespaces;
  public readonly otherEntries: ReadonlyArray<ContentEntry>;

  private constructor(data: z.output<typeof ContentPackSchema>) {
    this.manifest = data.manifest;
    this.ancestries = data.ancestries;
    this.creatures = data.creatures;
    this.statistics = data.statistics;
    this.proficiencyBonus = data.proficiencyBonus;
    this.variantRules = data.variantRules;
    this.rollOptionNamespaces = data.rollOptionNamespaces;
    this.otherEntries = data.otherEntries;
  }

  public static define(data: z.input<typeof ContentPackSchema>): ContentPack {
    return new ContentPack(ContentPackSchema.parse(data));
  }

  /**
   * `define` for a pack whose parts were checked already, as the server did when it built the bundles the browser
   * keeps unchanged: the entries and the definitions filed from them are the bulk of a pack, and `define` parses each
   * a second time on every page load. The parts are taken as they come, so they are the schema's output: every default already filled.
   */
  public static trusted(data: z.output<typeof ContentPackSchema>): ContentPack {
    return new ContentPack(data);
  }

  public get id(): PackId {
    return this.manifest.id;
  }
}

/** How apps reference a pack without bundling it: a lazy dynamic import. */
export interface ContentPackLoader {
  readonly id: PackId;
  readonly load: () => Promise<ContentPack>;
}
