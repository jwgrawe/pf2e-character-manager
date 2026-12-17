import {
  characterSpellcasting,
  isSpellbookPatch,
  preparedReads,
  SpellbookContentProblem,
  spellbookContentProblem,
  SpellbookProblem,
  spellbookProblem,
  SPELLBOOK_MAX,
} from '@pioneer/character/domain';
import type { Character, CharacterPatch, SlotContent } from '@pioneer/character/domain';
import { message, ValidationError } from '@pioneer/shared/kernel';

/** The message key each spellbook refusal is reported with. */
const SPELLBOOK_REFUSALS: Readonly<Record<SpellbookProblem | SpellbookContentProblem, string>> = {
  [SpellbookProblem.NoBook]: 'character.validation.spellbook.noBook',
  [SpellbookProblem.HasBook]: 'character.validation.spellbook.hasBook',
  [SpellbookProblem.Known]: 'character.validation.spellbook.known',
  [SpellbookProblem.NotKnown]: 'character.validation.spellbook.notKnown',
  [SpellbookProblem.Full]: 'character.validation.spellbook.full',
  [SpellbookContentProblem.NotPreparedEntry]: 'character.validation.spellbook.notPreparedEntry',
  [SpellbookContentProblem.UnknownSpell]: 'character.validation.spellbook.unknownSpell',
  [SpellbookContentProblem.OtherTradition]: 'character.validation.spellbook.otherTradition',
};

/**
 * Refuses a spellbook edit for an entry the character doesn't prepare from, a spell no pack has or of another
 * tradition, or one the book already holds or lacks (ADR 0013).
 */
export function assertSpellbookAllowed(character: Character, slots: SlotContent, patch: CharacterPatch): void {
  if (!isSpellbookPatch(patch)) {
    return;
  }

  const reads = preparedReads(character.document, slots);
  const problem =
    spellbookProblem(character.document, patch) ??
    spellbookContentProblem(characterSpellcasting(reads.resolution), reads.spells, patch);

  if (problem !== undefined) {
    const refusal =
      problem === SpellbookProblem.Full
        ? message(SPELLBOOK_REFUSALS[problem], { maximum: SPELLBOOK_MAX })
        : message(SPELLBOOK_REFUSALS[problem]);

    throw new ValidationError([{ path: ['patch'], message: refusal }]);
  }
}
