/**
 * English wording for the engine's message keys the builder shows most. Keys without wording here are still shown,
 * readably, by `messageText` (never dropped).
 */
import type { MessageDescriptor } from '@pioneer/shared/kernel';

import { messageText } from './sheet-view';

const WORDING: Readonly<Record<string, string>> = {
  'rules.choices.invalid.notOffered': 'This slot no longer offers it',
  'rules.choices.invalid.contentNotLoaded': 'Its content is not loaded (a book or homebrew pack that is not enabled)',
  'rules.choices.invalid.boostTaken': 'Another boost of the same set already raises this attribute',
  'rules.choices.invalid.flawTaken': 'Another flaw already lowers this attribute',
  'rules.choices.invalid.skillTrained': 'The skill is already trained from another source',
  'rules.choices.invalid.skillRankCapped': 'The skill cannot be raised to that rank at this level',
  'rules.choices.invalid.languageKnown': 'The language is already known',
  'rules.choices.invalid.spellNoAccess': 'The character has no access to this uncommon or rare spell',
  'rules.choices.invalid.spellUnfit': 'The spell does not fit this slot',
  'rules.choices.invalid.spellNotInPool': 'The spell is not in this pool',
  'rules.choices.invalid.spellNotInRepertoire': 'The spell is not in the repertoire',
  'rules.choices.invalid.prerequisitesNotMet': 'Its prerequisites are no longer met',
  'rules.choices.invalid.dedicationLocked': 'Another dedication needs more of its archetype feats first',
  'rules.choices.invalid.noSlot': 'The character no longer has this slot',
  'rules.choices.invalid.noHeritageSlot': 'The ancestry offers no heritage slot',
  'rules.choices.invalid.noLanguageSlot': 'There is no language slot for it',
  'rules.choices.invalid.noSpellSlot': 'There is no spell slot for it',
  'rules.choices.override.noSlot': 'The character has no such slot at any level, so there is nothing to pick anyway',
  'character.validation.slotNotOpen': 'That slot is not open at this level',
  'character.validation.notOffered': 'That choice is not offered here',
  'character.validation.skillTrained': 'That skill is already trained',
  'character.validation.skillRankCapped': 'That skill cannot be raised further at this level',
  'character.validation.languageKnown': 'That language is already known',
  'character.validation.spellNoAccess': 'The character has no access to that uncommon or rare spell',
  'character.validation.prerequisitesNotMet': "The feat's prerequisites are not met",
  'character.validation.insufficientCoins': 'Not enough coins',
  'character.validation.investedLimit': 'Already at the investiture limit (10 invested items)',
  'character.validation.unknownAncestry': 'That ancestry is not loaded',
  'engine.action.requirementsNotMet': 'Its requirements are not met',
  'engine.action.requirementsUnknown': 'Its requirements depend on the situation',
  'engine.action.requirementsText': 'It has requirements: check them before using it',
  'engine.action.frequencySpent': 'No uses left until it refreshes',
  'engine.action.formCantCast': 'The current form cannot cast spells',
  'engine.action.formCantSpeak': 'The current form cannot speak',
  'engine.action.formNoHands': 'The current form has no hands to use',
  'rules.choices.invalid.spellNotInSpellbook': 'The spell is not in the spellbook',
  'rules.choices.invalid.cantripAlreadyPrepared': 'Already prepared in another cantrip slot',
  'character.validation.spellNotInSpellbook': 'That spell is not in the spellbook: learn it first',
  'character.validation.cantripAlreadyPrepared': 'Already prepared in another cantrip slot',
  'character.validation.spellbook.noBook': 'The entry keeps no spellbook',
  'character.validation.spellbook.hasBook': 'The entry already keeps a spellbook',
  'character.validation.spellbook.known': 'The spell is already in the spellbook',
  'character.validation.spellbook.notKnown': 'The spell is not in the spellbook',
  'character.validation.spellbook.full': 'The spellbook is full',
  'character.validation.spellbook.notPreparedEntry': 'The character does not prepare spells from that entry',
  'character.validation.spellbook.unknownSpell': 'That spell is not loaded',
  'character.validation.spellbook.otherTradition': "That spell is not on the entry's spell list",
  'character.validation.preparedCastNotPrepared': 'No spell is prepared in that slot',
  'character.validation.preparedCastUnknownSlot': 'The character has no slot of that rank to cast from',
  'character.validation.preparedCastExpended': 'That prepared spell has already been cast today',
  'character.validation.preparedCastNoSlotLeft': 'Every slot of that rank is already spent',
  'character.validation.preparedCastNotExpended': 'That prepared spell has not been cast',
  'character.validation.storage.noLocation': 'There is no such storage location',
  'character.validation.storage.locationExists': 'A storage location already has that name',
  'character.validation.storage.tooManyLocations': 'There are already as many storage locations as allowed',
  'character.validation.storage.notEmpty': 'Move or remove what is stored there first',
  'character.validation.storage.noLine': 'That item is not there',
  'character.validation.storage.samePlace': 'The item is already there',
  'character.validation.storage.keyItem': 'A key item (one the build gives) stays with the character',
  'character.validation.storage.full': 'There is no room for it there',
  'character.validation.storage.shortCoins': 'There are not that many coins there',
  'character.validation.storage.splitContainer': 'A container with things in it moves whole',
  'character.validation.storage.badQuantity': 'There are not that many of the item',
  'character.validation.storage.idTaken': 'Could not split the stack (try again)',
};

type Params = Readonly<Record<string, unknown>>;

/** Wording that reads the message's parameters: damage adjustments. */
const PHRASED: Readonly<Record<string, (params: Params) => string>> = {
  'dice.damage.immune': ({ type }) => `immune to ${String(type)}`,
  'rules.element.itemAlterationDieSize': ({ value }) => `A damage die of ${String(value)} faces is no die size: use 4, 6, 8, 10 or 12 (d4 to d12)`,
  'dice.damage.weakness': ({ value, target }) => `weakness ${String(target)} +${String(value)}`,
  'dice.damage.weaknessMaterial': ({ value, material }) => `weakness ${String(material)} +${String(value)}`,
  'dice.damage.resistance': ({ value, target, prevented }) => `resistance ${String(target)} ${String(value)}${prevented === undefined ? '' : ` (−${String(prevented)})`}`,
  'dice.damage.resistanceMaterial': ({ value, material, prevented }) =>
    `resistance ${String(material)} ${String(value)}${prevented === undefined ? '' : ` (−${String(prevented)})`}`,
};

export function englishMessage(descriptor: MessageDescriptor): string {
  const phrased = PHRASED[descriptor.key];

  return WORDING[descriptor.key] ?? (phrased === undefined ? undefined : phrased((descriptor.params ?? {}) as Params)) ?? messageText(descriptor);
}
