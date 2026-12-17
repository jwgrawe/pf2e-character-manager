import { boostSets } from './attribute-boosts';
import type { BoostContent, BoostSlot } from './attribute-boosts';
import type { CharacterDocument } from './character-document';

/**
 * The boost slots whose pick repeats an earlier slot's in the same set (ADR-0064): a boost an import keeps although the
 * rule gives a set's boosts different attributes (a Pathbuilder export can boost one attribute twice in a Gradual
 * Attribute Boosts group). It still raises the attribute, and breaks a rule until another pick replaces it. Worked out
 * on every read; nothing flagged is stored.
 */
export function repeatedBoosts(document: CharacterDocument, content: BoostContent): ReadonlyArray<BoostSlot> {
  return boostSets(document, content).flatMap((set) =>
    set.slots.filter(
      (slot, index) => slot.pick !== undefined && set.slots.slice(0, index).some((other) => other.pick === slot.pick),
    ),
  );
}
