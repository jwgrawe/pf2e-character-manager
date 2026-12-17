import type { CharacterDocument } from '@pioneer/character/domain';
import type { ChoiceSlot } from '@pioneer/rules/grants';

import type { ApparitionPicks } from './apparition-placement';
import { openPicks, picking } from './choice-search';
import type { PathbuilderImport } from './read-pathbuilder-export';
import type { SpellPlacementContent } from './spell-listing';

/** The flags of Automatic Bonus Progression's skill picks begin so. */
const SKILL_POTENCY_FLAG = 'skill-potency-';

/** Whether the choice is one of Automatic Bonus Progression's skill picks, which only its Potency Bonus mods answer. */
export function isSkillPotencySlot({ flag }: ChoiceSlot): boolean {
  return flag.startsWith(SKILL_POTENCY_FLAG);
}

/** The picks that answer Automatic Bonus Progression's skill choices. */
export interface SkillPotencyPlacement {
  readonly choices: ApparitionPicks;
}

/** The type Pathbuilder gives the bonuses Automatic Bonus Progression grants. */
const POTENCY_BONUS = 'potency bonus';

/** The skills an export lists a Potency Bonus for, the largest bonus first, by the name a pick carries (`athletics`). */
function potencySkills(value: PathbuilderImport): ReadonlyArray<string> {
  return Object.entries(value.reported.mods)
    .flatMap(([statistic, byType]) =>
      Object.entries(byType)
        .filter(([type]) => type.trim().toLowerCase() === POTENCY_BONUS)
        .map(([, bonus]) => ({ skill: statistic.trim().toLowerCase(), bonus })),
    )
    .toSorted((left, right) => right.bonus - left.bonus)
    .map(({ skill }) => skill);
}

/**
 * The skill picks Automatic Bonus Progression opens, filled with the skills the export lists a Potency Bonus for: the
 * one with the largest bonus takes the first pick, which the rules raise first. A skill the export lists that no open pick
 * offers (a Lore, or a pick the level has not opened) is left out; the report shows the difference.
 */
export function placeSkillPotency(
  document: CharacterDocument,
  content: SpellPlacementContent,
  value: PathbuilderImport,
): SkillPotencyPlacement {
  const place = (
    placed: CharacterDocument,
    choices: ApparitionPicks,
    skills: ReadonlyArray<string>,
  ): SkillPotencyPlacement => {
    const [skill, ...rest] = skills;

    if (skill === undefined) {
      return { choices };
    }

    const pick = openPicks(placed, content, isSkillPotencySlot).find(([, option]) => option === skill);

    return pick === undefined
      ? place(placed, choices, rest)
      : place(picking(placed, pick), { ...choices, [pick[0]]: pick[1] }, rest);
  };

  return place(document, {}, potencySkills(value));
}
