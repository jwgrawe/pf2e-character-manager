import type { GrantRoot } from '@pioneer/rules/grants';
import type { ChoiceValue } from '@pioneer/rules/rule-elements';
import { CompanionKind, FamiliarAbilityType, OriginHopKind } from '@pioneer/rules/sdk';
import type { ContentId, SlotKey } from '@pioneer/rules/sdk';

import { isFamiliarAbilityKey } from './familiar-ability-content';
import type { FamiliarAbilityContent } from './familiar-ability-content';

/** What the roots are read from: the character's picks, the abilities packs offer and which companions are with it. */
export interface MasterAbilityInputs {
  readonly picks: ReadonlyMap<SlotKey, ChoiceValue>;
  readonly familiarAbilities: FamiliarAbilityContent | undefined;
  /** The kinds of companion the character has live. */
  readonly companions: ReadonlyArray<CompanionKind> | undefined;
  /** The kinds whose companion is present and active; each live kind when absent. */
  readonly present: ReadonlyArray<CompanionKind> | undefined;
}

/**
 * The master abilities the day's slots hold, as grant roots with the familiar as their source, so the rule elements
 * they carry change the master's own statistics (familiars.md, "Master abilities on the master's sheet"). They are
 * in play only while the familiar is: with no live familiar, or one that is absent, absorbed or dead, the picks stay
 * on the character and nothing applies. A pick that is not a master ability (a familiar ability changes the familiar)
 * or no longer in the packs gives no root.
 */
export function masterAbilityRoots({
  picks,
  familiarAbilities,
  companions,
  present,
}: MasterAbilityInputs): Array<GrantRoot> {
  const here = present ?? companions ?? [];

  if (familiarAbilities === undefined || !here.includes(CompanionKind.Familiar)) {
    return [];
  }

  const held = new Set<ContentId>();

  const keys = [...picks.keys()]
    .filter((key) => isFamiliarAbilityKey(key))
    .toSorted((left, right) => left.localeCompare(right));

  for (const key of keys) {
    const option = familiarAbilities.options.find(({ id }) => id === picks.get(key));

    if (option?.type === FamiliarAbilityType.Master) {
      held.add(option.id);
    }
  }

  return [...held].map((ability) => ({
    entry: ability,
    hop: { kind: OriginHopKind.Companion, companion: CompanionKind.Familiar, ability },
  }));
}
