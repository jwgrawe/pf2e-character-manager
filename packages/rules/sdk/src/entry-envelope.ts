import {
  ContentId,
  ContentLevel,
  ContentText,
  DisplayHints,
  EntrySlug,
  ExternalIds,
  PackId,
  RaritySchema,
  RichText,
  RuleReferences,
  SourceRef,
  Trait,
} from '@pioneer/rules/core';
import * as z from 'zod';

import { ContentLicenseSchema } from './license';

const TRAITS_MAX = 32;
const SOURCES_MAX = 8;
const SUPERSEDES_MAX = 10;

/** Where an entry lives; `kind` follows, then the rest of the envelope (content-model.md, "Content entry"). */
export const address = { id: ContentId, pack: PackId };

/** The fields every entry has after its kind, whatever the kind. */
export const envelope = {
  slug: EntrySlug,
  name: ContentText,
  level: ContentLevel.optional(),
  rarity: RaritySchema,
  traits: z.array(Trait).max(TRAITS_MAX).readonly(),
  /** At least one (ADR-0005). */
  sources: z.array(SourceRef).min(1).max(SOURCES_MAX).readonly(),
  description: RichText,
  rules: RuleReferences,
  display: DisplayHints.optional(),
  externalIds: ExternalIds.optional(),
  /** The licence of this entry when it is not its pack's: an Open Game Content item in an ORC book (NOTICE.md). */
  license: ContentLicenseSchema.optional(),
  /** Entries this one replaces, such as the legacy entry a remaster one supersedes. */
  supersedes: z.array(ContentId).max(SUPERSEDES_MAX).readonly().optional(),
};
