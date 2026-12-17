import { deriveStatistics, variantRulesInPlay } from '@pioneer/rules/engine';
import type { StatisticInputs, StatisticResult } from '@pioneer/rules/engine';
import type { ContentRegistry, VariantRuleEntry } from '@pioneer/rules/rule-elements';
import { HitPoints, Proficiency, Selector } from '@pioneer/rules/sdk';

import type { CharacterDocument } from './character-document';
import { overrideRules } from './character-override';
import { withHitPercent } from './character-state-options';
import { customEffectRules } from './custom-effect';
import { characterStatisticContent } from './custom-lore';
import { buildRules, equippedRules } from './equipped';
import type { EquippedRules } from './equipped';
import type { RollAs } from './initiative-roll';
import { itemContent } from './inventory-content';
import { rankOptions } from './language-levels';
import type { SlotContent } from './slot-offer';
import { supportRulesInPlay } from './support-rules';
import { rolledWithSpecial } from './with-special-statistics';

/** What the rules in play are read against: the content, the character's inputs and the variants in force. */
export interface RulesSources {
  readonly registry: ContentRegistry;
  readonly slots: SlotContent;
  readonly inputs: StatisticInputs;
  readonly variants: ReadonlyArray<VariantRuleEntry>;
  /** What the statistics are derived as, when not as plain checks: initiative. */
  readonly as?: RollAs | undefined;
}

/** The statistic the engine derives a character's maximum Hit Points as. */
export const MAX_HP_SELECTOR = Selector.parse('hp:max');

/**
 * The character's maximum Hit Points as the engine derives `hp:max`; undefined while it can't be (no ancestry or class
 * yet, or no statistic for it loaded). A negative total, as a low Constitution at level 1 could give in theory, is 0.
 */
export function maxHitPoints(statistics: ReadonlyMap<Selector, StatisticResult>): HitPoints | undefined {
  const result = statistics.get(MAX_HP_SELECTOR);

  if (result === undefined || !result.ok) {
    return undefined;
  }

  return HitPoints.parse(Math.max(0, result.total));
}

/** The rules its items, conditions and build put in play: variant rules after the items', overrides last so a set one pins. */
export function rulesInPlay(document: CharacterDocument, sources: RulesSources): EquippedRules {
  return withHitPercent(rulesBeforeHealth(document, sources), document.play.hp, (inPlay) => {
    const content = characterStatisticContent(sources.registry, document);

    return content === undefined
      ? undefined
      : maxHitPoints(deriveStatistics(rolledWithSpecial(content, inPlay, sources), sources.inputs, inPlay));
  });
}

/** `ranks` with every skill the content holds that they leave out, as untrained (`skill:occultism:rank:0`). */
function withUntrainedSkills(
  ranks: ReadonlyMap<Selector, Proficiency>,
  { skills }: SlotContent,
): ReadonlyMap<Selector, Proficiency> {
  return new Map([...skills.skills.map(({ selector }) => [selector, Proficiency.Untrained] as const), ...ranks]);
}

/**
 * The rules in play before the Hit Point percent is known, which needs the maximum they derive. Their predicates read
 * the character's ranks as Foundry's actor roll options do (`skill:athletics:rank:4`, `perception:rank:2`), which Quick
 * Climb and Untrained Improvisation need.
 */
function rulesBeforeHealth(
  document: CharacterDocument,
  { registry, slots: read, variants, as, inputs }: RulesSources,
): EquippedRules {
  const slots = { ...read, situation: as?.options };
  const items = itemContent(registry);
  const equipped = equippedRules(document, items, slots);

  const added = [
    ...supportRulesInPlay(registry, slots.supportingSpecies ?? []),
    ...customEffectRules(document),
    ...overrideRules(document),
  ];

  return {
    ...equipped,
    facts: equipped.facts.plus(rankOptions(withUntrainedSkills(inputs.ranks, slots))),
    rules: [
      ...buildRules(document, items, slots),
      ...equipped.rules,
      ...variantRulesInPlay(variants, document.build.choices),
      ...added,
    ],
  };
}
