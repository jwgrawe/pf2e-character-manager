import { BoonProblem, boonProblem, BOONS_MAX, CharacterPatchField } from '@pioneer/character/domain';
import type { Character, CharacterPatch } from '@pioneer/character/domain';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { message, ValidationError } from '@pioneer/shared/kernel';

/** Why adding a boon is refused, by the problem. */
const BOON_REFUSALS: Readonly<Record<BoonProblem, string>> = {
  [BoonProblem.UnknownEffect]: 'character.validation.boonUnknown',
  [BoonProblem.Full]: 'character.validation.boonFull',
};

/** Refuses a boon no loaded pack has as an effect, or one past the most a build lists; taking one off is always allowed. */
export function assertBoonAllowed(registry: ContentRegistry, character: Character, patch: CharacterPatch): void {
  if (patch.field !== CharacterPatchField.AddBoon) {
    return;
  }

  const problem = boonProblem(registry, character.document.build.boons, patch.boon);

  if (problem !== undefined) {
    const refusal =
      problem === BoonProblem.Full
        ? message(BOON_REFUSALS[problem], { maximum: BOONS_MAX })
        : message(BOON_REFUSALS[problem]);

    throw new ValidationError([{ path: ['patch', 'boon'], message: refusal }]);
  }
}
