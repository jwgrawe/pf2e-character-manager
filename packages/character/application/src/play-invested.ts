import { INVESTED_MAX, PlayCommandField, reinvest } from '@pioneer/character/domain';
import type { Character, InventoryItemId, PlayEdit } from '@pioneer/character/domain';
import { ValidationError } from '@pioneer/shared/kernel';
import type { Temporal } from '@pioneer/shared/kernel';

/** What the invested items of a daily preparations are checked and written against. */
export interface InvestedEdit {
  readonly character: Character;
  readonly now: Temporal.Instant;
}

/** The items a daily preparations leaves invested; undefined when it leaves them as they are, and for any other edit. */
export function investedOf(command: PlayEdit): ReadonlyArray<InventoryItemId> | undefined {
  return command.field === PlayCommandField.DailyPreparations ? command.invested : undefined;
}

/**
 * The character with the items of a daily preparations invested and the others off, within the investment limit.
 * Undefined when the edit leaves the invested items alone. Refuses the whole edit when the set is refused.
 */
export function investedAfter({ character, now }: InvestedEdit, command: PlayEdit): Character | undefined {
  const wanted = investedOf(command);

  if (wanted === undefined) {
    return undefined;
  }

  const outcome = reinvest(character.document.inventory, wanted, INVESTED_MAX);

  if ('refusal' in outcome) {
    const { item, message } = outcome.refusal;
    const path = item === undefined ? ['command', 'invested'] : ['command', 'invested', wanted.indexOf(item)];

    throw new ValidationError([{ path, message }]);
  }

  const { inventory, off, on } = outcome.reinvestment;

  return off.length + on.length === 0 ? undefined : character.withInventory(inventory, now);
}
