import {
  ArmorCategory,
  formulaIssues,
  FormulaSource,
  Predicate,
  ProficiencyBonusTable,
  ProficiencySchema,
  Selector,
  WeaponCategory,
} from '@pioneer/rules/core';
import { FormulaText } from '@pioneer/rules/formula';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { ruleElementBase, RuleElementKey, RuleSlug } from './rule-element-base';

export { ArmorCategory, WeaponCategory } from '@pioneer/rules/core';

/**
 * A selector the player's pick completes: the pick a `ChoiceSet` stored under `choice`, after `prefix` and a colon
 * (`{ choice: 'skill', prefix: 'skill' }` with Athletics picked is `skill:athletics`). Foundry's
 * `system.skills.{item|flags.system.rulesSelections.skill}.rank` (ADR-0053).
 */
export const ChoiceSelector = z.strictObject({
  choice: RuleSlug,
  prefix: Selector,
});

export type ChoiceSelector = z.infer<typeof ChoiceSelector>;

/** `ChoiceSelector` compiled to a fast path: `isChoiceSelector` runs for every proficiency element read. */
const CompiledChoiceSelector = z.compile(ChoiceSelector);

/** Whether a proficiency's `selector` is one the player's pick completes, rather than a fixed selector. */
export function isChoiceSelector(selector: Selector | ChoiceSelector): selector is ChoiceSelector {
  return CompiledChoiceSelector.validate(selector);
}

/** A rank an element raises to. Untrained is every statistic's floor, so raising to it does nothing. */
export const RaisedRank = ProficiencySchema.exclude(['Untrained']);

export type RaisedRank = z.infer<typeof RaisedRank>;

/**
 * Raises one statistic's proficiency rank to at least `rank` in the base phase; the highest raise
 * wins. The typed stand-in for Foundry's rank upgrades through `ActiveEffectLike` (ADR-0008),
 * weapon and armour categories included (`attack:martial`, `defense:heavy`).
 */
export const ProficiencyElement = z.strictObject({
  key: z.literal(RuleElementKey.Proficiency),
  selector: z.union([Selector, ChoiceSelector]),
  rank: RaisedRank,
  ...ruleElementBase,
});

export type ProficiencyElement = z.infer<typeof ProficiencyElement>;

const RankText = z.string().brand<'RankText'>();

/**
 * A raised rank by name, or a formula giving one from 1 (trained) to 4 (legendary), as Foundry allows. A string
 * that names no rank is checked as a formula first, so the issue says what is wrong with the formula instead of a
 * plain union's "no match".
 */
const RankOrFormula: z.ZodType<RaisedRank | FormulaSource> = z
  .unknown()
  .check((context) => {
    const { value } = context;
    const named = RaisedRank.safeParse(value);
    const text = RankText.safeParse(value);

    if (text.success && !named.success) {
      context.issues.push(...formulaIssues(FormulaText.parse(text.data)));
    }
  })
  .pipe(z.union([RaisedRank, FormulaSource]));

/**
 * The selector a deity's favoured weapons read their rank from (Foundry's `favoredWeaponRank`): a Strike with one uses
 * it when it is better than its category's (ADR-0048).
 */
export const FAVORED_WEAPON = Selector.parse('attack:favored-weapon');

/** Whether a martial proficiency covers weapons and unarmed attacks, or armour (Foundry's `kind`). */
export const MartialKind = {
  Attack: 'attack',
  Defense: 'defense',
} as const;

export type MartialKind = ValueOf<typeof MartialKind>;

/** A weapon or armour category a martial proficiency can link to, as Foundry's `sameAs` allows. */
export const MartialCategory = z.enum({ ...WeaponCategory, ...ArmorCategory });

export type MartialCategory = z.infer<typeof MartialCategory>;

/**
 * A new proficiency for the weapons or armour whose roll options satisfy `definition` ("advanced
 * firearms and crossbows"), with Foundry's fields and defaults: `kind` defaults to attack and
 * `value` to trained. With `sameAs`, its rank is that category's instead, capped at `maxRank`.
 * `display.label` names it on the sheet; `visible: false` leaves it off the sheet.
 */
export const MartialProficiencyElement = z.strictObject({
  key: z.literal(RuleElementKey.MartialProficiency),
  kind: z.enum(MartialKind).optional(),
  /** Foundry derives it from the label when absent; the importer does the same. */
  slug: RuleSlug,
  definition: Predicate,
  sameAs: MartialCategory.optional(),
  maxRank: RaisedRank.optional(),
  value: RankOrFormula.optional(),
  visible: z.boolean().optional(),
  ...ruleElementBase,
});

export type MartialProficiencyElement = z.infer<typeof MartialProficiencyElement>;

/**
 * Replaces how every proficiency rank becomes a bonus: the table `@prof.<selector>` reads, which the core rules
 * pack defines. A Pioneer element with no Foundry counterpart (Foundry makes Proficiency Without Level a world
 * setting); a variant rule carries it (ADR-0026). Of several in play, the last by priority and then id wins.
 */
export const ProficiencyBonusElement = z.strictObject({
  key: z.literal(RuleElementKey.ProficiencyBonus),
  table: ProficiencyBonusTable,
  ...ruleElementBase,
});

export type ProficiencyBonusElement = z.infer<typeof ProficiencyBonusElement>;
