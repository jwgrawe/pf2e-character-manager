import { isPreparedCast, PreparedCastField, PreparedCastProblem, preparedCastProblem, preparedReads, preparedSlots } from '@pioneer/character/domain';
import type { Character, CountedMaxima, PlayCommand, PlayState, SlotContent } from '@pioneer/character/domain';
import { message, ValidationError } from '@pioneer/shared/kernel';

/** The message each refused prepared cast answers with. */
const PREPARED_CAST_MESSAGES = {
  [PreparedCastProblem.NotPreparedSlot]: 'character.validation.preparedCastNotPrepared',
  [PreparedCastProblem.UnknownSlot]: 'character.validation.preparedCastUnknownSlot',
  [PreparedCastProblem.AlreadyExpended]: 'character.validation.preparedCastExpended',
  [PreparedCastProblem.NoSlotLeft]: 'character.validation.preparedCastNoSlotLeft',
  [PreparedCastProblem.NotExpended]: 'character.validation.preparedCastNotExpended',
} as const satisfies Record<PreparedCastProblem, string>;

/** What a prepared cast is checked against: the character's slot content and slot counts. */
export interface PreparedCastReads {
  readonly character: Character;
  readonly slots: SlotContent;
  readonly counted: CountedMaxima;
}

/**
 * Refuses a cast from a prepared slot that holds no spell the character can cast from it (an empty slot, a cantrip, a
 * repertoire slot), one already cast today or with no slot of its rank left, and taking back a cast that wasn't made.
 */
export function checkPreparedCast(play: PlayState, command: PlayCommand, { character, slots, counted }: PreparedCastReads): void {
  if (!isPreparedCast(command)) {
    return;
  }

  const fail = (problem: PreparedCastProblem): never => {
    throw new ValidationError([{ path: ['command', 'slot'], message: message(PREPARED_CAST_MESSAGES[problem]) }]);
  };

  if (command.field === PreparedCastField.CastPrepared) {
    const slot = preparedSlots(character.document, preparedReads(character.document, slots)).find((each) => each.key === command.slot);

    if (slot?.preparation !== 'prepared' || slot.pick === undefined || slot.rank === 'cantrip') {
      fail(PreparedCastProblem.NotPreparedSlot);
    }
  }

  const problem = preparedCastProblem(play, command, counted);

  if (problem !== undefined) {
    fail(problem);
  }
}
