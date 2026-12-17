import { EntrySlug, Level, Proficiency, Rarity, Selector, Trait } from '@pioneer/rules/sdk';
import type { ContentId, ContentLevel } from '@pioneer/rules/sdk';
import { Pg } from '@pioneer/shared/kernel';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import type { CharacterDocument } from './character-document';
import { TaskLevel } from './earn-income-fields';
import { prerequisiteReads } from './feat-slots';
import { FormulaSource } from './formula-book-fields';
import type { FormulaEntry } from './formula-book-fields';
import data from './formula-grants.json';
import type { SlotContent } from './slot-reads';

const FORMULA_COUNT_MAX = 20;

/** How many formulas a feat lets the player pick. */
const FormulaCount = Pg.smallint().min(1).max(FORMULA_COUNT_MAX).brand<'FormulaCount'>();

/** A feat that adds formulas: it lets the player pick `count` common items of `trait` up to `maxLevel`. */
const FormulaGrantSchema = z.strictObject({
  /** The feat's roll option, as the character's facts carry it: `feat:alchemical-crafting`. */
  feat: EntrySlug,
  count: FormulaCount,
  maxLevel: TaskLevel,
  trait: Trait,
});

/** What the rules give a character's formula book, as data like the Earn Income table (ADR-0064). */
const FormulaGrantsSchema = z.strictObject({
  /** The formulas that come with training in Crafting: every common item up to this level, as the basic crafter's book gives. */
  starting: z.strictObject({ maxLevel: TaskLevel }),
  feats: z.array(FormulaGrantSchema).readonly(),
});

export type FormulaGrant = z.infer<typeof FormulaGrantSchema>;

export type FormulaGrants = z.infer<typeof FormulaGrantsSchema>;

/** The core rules' formula grants (Player Core: Alchemical Crafting, Magical Crafting and the basic crafter's book). */
export const CORE_FORMULA_GRANTS: FormulaGrants = FormulaGrantsSchema.parse(data);

/** The part of an item entry a grant reads. */
export interface GrantedItem {
  readonly level: ContentLevel;
  readonly rarity: Rarity;
  readonly traits: ReadonlyArray<Trait>;
}

/** Why a feat can't add the formula it was asked for. */
export const FormulaGrantRefusal = {
  /** The feat adds no formulas. */
  NoGrant: 'noGrant',
  /** The character does not have the feat. */
  NotTaken: 'notTaken',
  /** The item is not one the feat's formulas can be for: not common, not of its trait or above its level. */
  WrongItem: 'wrongItem',
  /** The feat's formulas are all chosen. */
  Full: 'full',
} as const;

export type FormulaGrantRefusal = ValueOf<typeof FormulaGrantRefusal>;

/** The grant of the feat whose roll option is `feat`, if it adds formulas. */
function grantOf(grants: FormulaGrants, feat: EntrySlug): FormulaGrant | undefined {
  return grants.feats.find((grant) => grant.feat === feat);
}

/** The formulas in the book `feat` taught and that are not archived. */
export function formulasFromFeat(document: CharacterDocument, feat: ContentId): ReadonlyArray<FormulaEntry> {
  return document.build.formulas.filter(
    (formula) => formula.source === FormulaSource.Feat && formula.feat === feat && !formula.archived,
  );
}

/** Whether the formulas `feat`, whose roll option is `slug`, taught fill what it grants. */
export function featFormulasFull(
  grants: FormulaGrants,
  {
    document,
    feat,
    slug,
  }: { readonly document: CharacterDocument; readonly feat: ContentId; readonly slug: EntrySlug },
): boolean {
  const grant = grantOf(grants, slug);

  return grant !== undefined && formulasFromFeat(document, feat).length >= grant.count;
}

/**
 * Why the feat `feat`, whose roll option is `slug`, can't add a formula for `item`, or undefined when it can. `held` is
 * the character's roll options, whose `feat:...` ones say which feats it has.
 */
export function formulaGrantRefusal(
  grants: FormulaGrants,
  {
    document,
    feat,
    slug,
    item,
    held,
  }: {
    readonly document: CharacterDocument;
    readonly feat: ContentId;
    readonly slug: EntrySlug;
    readonly item: GrantedItem;
    readonly held: ReadonlySet<string>;
  },
): FormulaGrantRefusal | undefined {
  const grant = grantOf(grants, slug);

  if (grant === undefined) {
    return FormulaGrantRefusal.NoGrant;
  }

  if (!held.has(slug)) {
    return FormulaGrantRefusal.NotTaken;
  }

  if (item.rarity !== Rarity.Common || item.level > grant.maxLevel || !item.traits.includes(grant.trait)) {
    return FormulaGrantRefusal.WrongItem;
  }

  return featFormulasFull(grants, { document, feat, slug }) ? FormulaGrantRefusal.Full : undefined;
}

/** Whether the rules give a character trained in Crafting the formula for `item`: a common item up to the starting level. */
export function isStartingFormula(grants: FormulaGrants, item: GrantedItem): boolean {
  return item.rarity === Rarity.Common && item.level <= grants.starting.maxLevel;
}

/**
 * Whether a formula a feat taught has lapsed: the feat grants formulas and is gone from the build. A feat no loaded
 * pack has, or one with no grant, never lapses its formulas.
 */
export function isLapsed(grants: FormulaGrants, slug: EntrySlug | undefined, held: ReadonlySet<string>): boolean {
  return slug !== undefined && grantOf(grants, slug) !== undefined && !held.has(slug);
}

/** The feats of `grants` the character has at its level: their roll options, as its prerequisite facts carry them. */
export function heldGrantFeats(
  grants: FormulaGrants,
  document: CharacterDocument,
  content: SlotContent,
): ReadonlySet<string> {
  const facts = prerequisiteReads(document, content).factsAt(Level.parse(document.level));

  return new Set(grants.feats.map(({ feat }) => feat).filter((feat) => facts.has(feat)));
}

const CRAFTING = Selector.parse('skill:crafting');

/** Whether `ranks`, a build's proficiency ranks, have the character trained or better in Crafting. */
export function trainedInCrafting(ranks: ReadonlyMap<Selector, Proficiency>): boolean {
  const rank = ranks.get(CRAFTING);

  return rank !== undefined && rank !== Proficiency.Untrained;
}
