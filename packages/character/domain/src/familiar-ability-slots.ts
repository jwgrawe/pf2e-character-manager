import { evaluatePredicate, Truth } from '@pioneer/rules/predicate';
import type { PredicateFacts } from '@pioneer/rules/predicate';
import { ChoiceValue } from '@pioneer/rules/rule-elements';
import {
  CompanionKind,
  FamiliarFeature,
  FamiliarPrerequisiteType,
  Level,
  predicateOf,
  Proficiency,
  SlotKey,
  SpellRank,
} from '@pioneer/rules/sdk';
import type { FamiliarAbilityPrerequisite } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';

import type { CharacterDocument } from './character-document';
import { familiarAbilitiesOf } from './familiar-abilities';
import { FAMILIAR_ABILITY_PREFIX } from './familiar-ability-content';
import type { FamiliarAbilityOption } from './familiar-ability-content';
import { prerequisiteReads } from './feat-slots';
import { preparedSlots } from './prepared-spells';
import type { SlotPick } from './slot-offer';
import { preparedReads } from './slot-reads';
import type { SlotContent } from './slot-reads';

/**
 * Skilled can be taken again for another skill (Player Core, Familiar Abilities), so another slot holding it does not
 * take it off the list.
 */
const REPEATABLE = new Set(['action:skilled']);

/** The class features a prerequisite names that the engine sets as a roll option (`feature:infused-reagents`). */
const FEATURE_OPTIONS: Readonly<Partial<Record<FamiliarFeature, string>>> = {
  [FamiliarFeature.InfusedReagents]: 'feature:infused-reagents',
  [FamiliarFeature.QuickAlchemy]: 'feature:quick-alchemy',
  [FamiliarFeature.AdvancedAlchemy]: 'feature:advanced-alchemy',
  [FamiliarFeature.VersatileVials]: 'feature:versatile-vials',
};

/** One of the day's picks: a familiar or master ability the master carries it, as a slot on the character (ADR-0044). */
export interface FamiliarAbilitySlot {
  readonly key: SlotKey;
  /** Every ability the slot takes: those whose prerequisites are not known to fail, and that no other slot holds. */
  readonly options: ReadonlyArray<FamiliarAbilityOption>;
  readonly stored: ChoiceValue | undefined;
  /** Undefined while the slot is empty, or holds something it doesn't offer. */
  readonly pick: FamiliarAbilityOption | undefined;
}

/** Whether a prerequisite holds, fails, or cannot be told from what the character records. */
function truthOf(
  prerequisite: FamiliarAbilityPrerequisite,
  facts: PredicateFacts,
  { level, ranks, others }: { level: Level; ranks: ReadonlyArray<SpellRank>; others: ReadonlySet<string> },
): Truth {
  switch (prerequisite.type) {
    case FamiliarPrerequisiteType.Level: {
      return level >= prerequisite.level ? Truth.True : Truth.False;
    }

    case FamiliarPrerequisiteType.Class: {
      return evaluatePredicate(predicateOf([prerequisite.class]), facts);
    }

    case FamiliarPrerequisiteType.Feature: {
      const option = FEATURE_OPTIONS[prerequisite.feature];

      return option === undefined ? Truth.Unknown : evaluatePredicate(predicateOf([option]), facts);
    }

    case FamiliarPrerequisiteType.SpellSlotRank: {
      return ranks.some((rank) => rank >= prerequisite.rank) ? Truth.True : Truth.False;
    }

    case FamiliarPrerequisiteType.SkillRank: {
      const rank = Object.values(Proficiency).indexOf(prerequisite.rank);

      return evaluatePredicate(predicateOf([{ gte: [`${prerequisite.skill}:rank`, rank] }]), facts);
    }

    case FamiliarPrerequisiteType.Ability: {
      return others.has(prerequisite.ability) ? Truth.True : Truth.False;
    }

    // Nothing records a master's tradition apart from its spellcasting entries, nor the kind of its familiar.
    case FamiliarPrerequisiteType.Tradition:
    case FamiliarPrerequisiteType.FamiliarKind: {
      return Truth.Unknown;
    }

    default: {
      const unreachable: never = prerequisite;
      throw new TypeError(`Unhandled familiar ability prerequisite: ${JSON.stringify(unreachable)}`);
    }
  }
}

/**
 * The day's slots of familiar and master abilities: as many as the familiar carries (`familiarAbilitiesOf`), none for a
 * character without a live familiar. A slot takes any ability whose prerequisites are not known to fail against the
 * character, which another slot does not hold already. Picking again replaces the slot's ability, so a new day's picks
 * never pile up on the last one's.
 */
export function familiarAbilitySlots(document: CharacterDocument, content: SlotContent): Array<FamiliarAbilitySlot> {
  const abilities = content.familiarAbilities;

  if (abilities === undefined || content.companions?.includes(CompanionKind.Familiar) !== true) {
    return [];
  }

  const level = Level.parse(document.level);
  const facts = prerequisiteReads(document, content).factsAt(level);
  const reads = preparedReads(document, content, level);

  const ranks = preparedSlots(document, reads).flatMap((slot) => {
    const rank = SpellRank.safeParse(slot.rank);

    return rank.success ? [rank.data] : [];
  });

  const { total } = familiarAbilitiesOf(document, content);
  const keys = Array.from({ length: total }, (_unused, index) => SlotKey.parse(`${FAMILIAR_ABILITY_PREFIX}${index}`));

  return keys.map((key): FamiliarAbilitySlot => {
    const stored = document.build.choices[key];
    const heldElsewhere = new Set(keys.filter((other) => other !== key).map((other) => document.build.choices[other]));
    const others = abilities.options.filter((option) => heldElsewhere.has(ChoiceValue.parse(option.id)));
    const taken = new Set(others.map(({ id }) => id));
    const carried = new Set(others.map(({ slug }) => String(slug)));

    const options = abilities.options.filter(
      (option) =>
        (!taken.has(option.id) || REPEATABLE.has(option.slug)) &&
        option.prerequisites.every(
          (prerequisite) => truthOf(prerequisite, facts, { level, ranks, others: carried }) !== Truth.False,
        ),
    );

    return { key, options, stored, pick: options.find((option) => option.id === stored) };
  });
}

/** Why a familiar ability slot refuses a pick: the character hasn't the slot, or it doesn't take the ability. */
export const FamiliarAbilityRefusal = { NotOpen: 'notOpen', NotOffered: 'notOffered' } as const;

export type FamiliarAbilityRefusal = ValueOf<typeof FamiliarAbilityRefusal>;

/** Why a pick can't be the ability a slot holds, or undefined when it can. */
export function familiarAbilityRefusal(
  document: CharacterDocument,
  content: SlotContent,
  { slot: key, selection }: SlotPick,
): FamiliarAbilityRefusal | undefined {
  const slot = familiarAbilitySlots(document, content).find((each) => each.key === key);

  if (slot === undefined) {
    return FamiliarAbilityRefusal.NotOpen;
  }

  return slot.options.some((option) => option.id === selection) ? undefined : FamiliarAbilityRefusal.NotOffered;
}

export { isFamiliarAbilityKey } from './familiar-ability-content';
