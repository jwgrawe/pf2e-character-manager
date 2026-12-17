import { SpellPreparation } from '@pioneer/rules/rule-elements';
import type { SpellcastingInPlay } from '@pioneer/rules/engine';
import type { ValueOf } from '@pioneer/shared/kernel';

import type { SpellContent } from './spell-content';
import { SpellbookPatchField } from './spellbooks';
import type { SpellbookPatch } from './spellbooks';

/** Why the content refuses a spellbook edit: the entry or the spell it names (ADR 0013). */
export const SpellbookContentProblem = {
  /** The character has no prepared spellcasting entry of that slug at its level. */
  NotPreparedEntry: 'not-prepared-entry',
  /** No loaded pack has the spell, or it is a focus spell, which no book holds. */
  UnknownSpell: 'unknown-spell',
  /** The spell is not of the entry's tradition and no feature lists it for the entry. */
  OtherTradition: 'other-tradition',
} as const;

export type SpellbookContentProblem = ValueOf<typeof SpellbookContentProblem>;

/**
 * Why `patch` names an entry or spell the character's content doesn't allow, or undefined when it allows it. Starting
 * or learning into a book needs a prepared entry; a learned spell must be one of its tradition's or one a feature lists
 * for it. Stopping a book and forgetting a spell are always allowed, so a book outliving its entry can be emptied.
 */
export function spellbookContentProblem(
  entries: ReadonlyArray<SpellcastingInPlay>,
  spells: SpellContent,
  patch: SpellbookPatch,
): SpellbookContentProblem | undefined {
  if (patch.field === SpellbookPatchField.StopSpellbook || patch.field === SpellbookPatchField.ForgetSpell) {
    return undefined;
  }

  const entry = entries.find((each) => each.slug === patch.entry && each.preparation === SpellPreparation.Prepared);

  if (entry === undefined) {
    return SpellbookContentProblem.NotPreparedEntry;
  }

  if (patch.field === SpellbookPatchField.StartSpellbook) {
    return undefined;
  }

  const spell = spells.spell(patch.spell);

  if (spell === undefined) {
    return SpellbookContentProblem.UnknownSpell;
  }

  return spell.traditions.includes(entry.tradition) || entry.listedSpells.includes(spell.id)
    ? undefined
    : SpellbookContentProblem.OtherTradition;
}
