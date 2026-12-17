import { specialStatistics } from '@pioneer/rules/engine';
import type { StatisticContent } from '@pioneer/rules/engine';
import type { Slug } from '@pioneer/rules/sdk';

import type { EquippedRules } from './equipped';
import { contentRolledAs } from './initiative-roll';
import type { RollAs } from './initiative-roll';

/** What the special statistics are derived with: the roll the statistics are for, and the spellcasting entries. */
interface SpecialSources {
  readonly as?: RollAs | undefined;
  readonly inputs: { readonly spellcasting?: ReadonlyArray<{ readonly slug: Slug }> | undefined };
}

/**
 * `content` as it is derived for a roll made `as` something (initiative), with the statistics the `SpecialStatistic`
 * elements in `rules` give the character, `class-spell` ones from the best of the spellcasting `entries`.
 */
export function rolledWithSpecial(
  content: StatisticContent,
  rules: EquippedRules,
  { as, inputs }: SpecialSources,
): StatisticContent {
  const rolled = contentRolledAs(content, as);

  const special = specialStatistics(
    rules,
    (inputs.spellcasting ?? []).map(({ slug }) => slug),
  );

  return special.length === 0 ? rolled : { ...rolled, definitions: [...rolled.definitions, ...special] };
}
