import { ChoiceValue } from '@pioneer/rules/rule-elements';
import { Level } from '@pioneer/rules/sdk';
import type { SlotKey } from '@pioneer/rules/sdk';

import { boostSlots } from './attribute-boosts';
import type { CharacterDocument } from './character-document';
import { SlotStatus, SlotSubjectKind } from './character-slot';
import type { CharacterSlot } from './character-slot';
import { familiarAbilitySlots } from './familiar-ability-slots';
import { familiarSpellSlots } from './familiar-spells';
import { featSlots } from './feat-slots';
import { languageSlots } from './languages';
import { preparedSlots } from './prepared-spells';
import { PrerequisiteStatus } from './prerequisite-status';
import { signatureSlots } from './signature-spells';
import { skillSlots } from './skill-training';
import { languageReads, preparedReads, resolveSlotsAt, rootSlotOptions, skillReads } from './slot-offer';
import type { SlotContent } from './slot-offer';
import { slotContextOf } from './slot-reads';

/** A read of the slot `key`'s options as picks, for one kind of slot. */
type Candidates = (document: CharacterDocument, content: SlotContent, key: SlotKey) => ReadonlyArray<ChoiceValue>;

interface Identified {
  readonly id: ChoiceValue;
}

/** The ids of the things a slot offers, each as a pick. */
function idsOf(options: ReadonlyArray<Identified> | undefined): ReadonlyArray<ChoiceValue> {
  return (options ?? []).map(({ id }) => ChoiceValue.parse(id));
}

/**
 * A `ChoiceSet` slot as the character's level opens it, its options as picks; a feat slot offers only the feats whose
 * prerequisites are met, no dedication waits on and the character has no other way (a pick in
 * another slot, a background or a feature granting it: a second one would read invalid). A feat whose prerequisites are
 * unknown is left out: they may not hold. A repeatable feat is left out too, once taken.
 */
const choiceCandidates: Candidates = (document, content, key) => {
  const resolution = resolveSlotsAt(Level.parse(document.level), slotContextOf(document, content));
  const feat = featSlots(document, content).find((slot) => slot.key === key);

  if (feat !== undefined) {
    const held = new Set<ChoiceValue>(resolution.items.map(({ entry }) => ChoiceValue.parse(entry.id)));

    return feat.options
      .filter((option) => option.status === PrerequisiteStatus.Met && option.locked === undefined)
      .filter((option) => !held.has(ChoiceValue.parse(option.value)))
      .map((option) => ChoiceValue.parse(option.value));
  }

  return (resolution.open.find((slot) => slot.key === key)?.options ?? []).map((option) => option.value);
};

const CANDIDATES: Readonly<Record<SlotSubjectKind, Candidates>> = {
  [SlotSubjectKind.Root]: (document, content, key) => rootSlotOptions(document, content, key).map(({ value }) => value),
  [SlotSubjectKind.Boost]: (document, content, key) =>
    (boostSlots(document, content.boosts).find((slot) => slot.key === key)?.options ?? []).map((attribute) =>
      ChoiceValue.parse(attribute),
    ),
  [SlotSubjectKind.Skill]: (document, content, key) =>
    idsOf(skillSlots(document, skillReads(document, content)).find((slot) => slot.key === key)?.options),
  [SlotSubjectKind.Language]: (document, content, key) =>
    idsOf(languageSlots(document, languageReads(document, content)).find((slot) => slot.key === key)?.options),
  [SlotSubjectKind.Choice]: choiceCandidates,
  [SlotSubjectKind.Spell]: (document, content, key) =>
    idsOf(preparedSlots(document, preparedReads(document, content)).find((slot) => slot.key === key)?.options),
  [SlotSubjectKind.Signature]: (document, content, key) =>
    idsOf(signatureSlots(document, preparedReads(document, content)).find((slot) => slot.key === key)?.options),
  [SlotSubjectKind.FamiliarSpell]: (document, content, key) =>
    idsOf(familiarSpellSlots(document, preparedReads(document, content)).find((slot) => slot.key === key)?.options),
  [SlotSubjectKind.FamiliarAbility]: (document, content, key) =>
    idsOf(familiarAbilitySlots(document, content).find((slot) => slot.key === key)?.options),
  /** A voluntary flaw is never filled for the character. */
  [SlotSubjectKind.Flaw]: () => [],
  /** Alternate ancestry boosts are the player's choice, never filled for the character. */
  [SlotSubjectKind.AlternateBoosts]: () => [],
};

/**
 * What an open slot offers, as picks, for every kind of slot the character fills: its own slots, a boost, a trained
 * skill or increase, a language, a `ChoiceSet`, a prepared or repertoire spell, a signature spell. Nothing outside the
 * list is accepted, though `slotRefusal` has the last word on what is inside. Empty for a slot that isn't open.
 */
export function slotCandidates(
  document: CharacterDocument,
  content: SlotContent,
  slot: CharacterSlot,
): ReadonlyArray<ChoiceValue> {
  return slot.status === SlotStatus.Open ? CANDIDATES[slot.subject.kind](document, content, slot.key) : [];
}
