import { CharacterPatchField, RitualProblem, ritualProblem, RITUALS_MAX } from '@pioneer/character/domain';
import type { Character, CharacterPatch } from '@pioneer/character/domain';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { message, ValidationError } from '@pioneer/shared/kernel';

/** Why learning a ritual is refused, by the problem. */
const RITUAL_REFUSALS: Readonly<Record<RitualProblem, string>> = {
  [RitualProblem.UnknownRitual]: 'character.validation.ritualUnknown',
  [RitualProblem.Full]: 'character.validation.ritualFull',
};

/** Refuses a ritual no loaded pack has, or one past the most a build lists; forgetting one is always allowed. */
export function assertRitualAllowed(registry: ContentRegistry, character: Character, patch: CharacterPatch): void {
  if (patch.field !== CharacterPatchField.AddRitual) {
    return;
  }

  const problem = ritualProblem(registry, character.document.build.rituals, patch.ritual);

  if (problem !== undefined) {
    const refusal =
      problem === RitualProblem.Full
        ? message(RITUAL_REFUSALS[problem], { maximum: RITUALS_MAX })
        : message(RITUAL_REFUSALS[problem]);

    throw new ValidationError([{ path: ['patch', 'ritual'], message: refusal }]);
  }
}
