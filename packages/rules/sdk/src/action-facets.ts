import { ContentKind } from '@pioneer/rules/core';
import type { ValueOf } from '@pioneer/shared/kernel';

import {
  ActionCostValue,
  actionCostValue,
  ActionMode,
  actionMode,
  actionSkills,
  featArchetype,
  featSkills,
  SkillValue,
} from './action-facet-values';
import type { ContentEntryModel } from './content-entry';
import { FacetId, FacetLabel, facetLabels, FacetType } from './facet';
import type { FacetDefinition, FacetLeaf } from './facet';
import { FeatCategory } from './feat';

const ActionFacetMessage = {
  ActionCost: FacetLabel.parse('rules.facet.label.actionCost'),
  FeatCategory: FacetLabel.parse('rules.facet.label.featCategory'),
  Archetype: FacetLabel.parse('rules.facet.label.archetype'),
  Skill: FacetLabel.parse('rules.facet.label.skill'),
  Mode: FacetLabel.parse('rules.facet.label.mode'),
  Prerequisites: FacetLabel.parse('rules.facet.label.prerequisites'),
} as const;

const ACTION_COST_LABELS = facetLabels({
  [ActionCostValue.One]: 'rules.facet.actionCost.one',
  [ActionCostValue.Two]: 'rules.facet.actionCost.two',
  [ActionCostValue.Three]: 'rules.facet.actionCost.three',
  [ActionCostValue.Free]: 'rules.facet.actionCost.free',
  [ActionCostValue.Reaction]: 'rules.facet.actionCost.reaction',
  [ActionCostValue.Variable]: 'rules.facet.actionCost.variable',
  [ActionCostValue.Passive]: 'rules.facet.actionCost.passive',
});

const FEAT_CATEGORY_LABELS = facetLabels({
  [FeatCategory.Ancestry]: 'rules.facet.featCategory.ancestry',
  [FeatCategory.Class]: 'rules.facet.featCategory.class',
  [FeatCategory.General]: 'rules.facet.featCategory.general',
  [FeatCategory.Skill]: 'rules.facet.featCategory.skill',
  [FeatCategory.Bonus]: 'rules.facet.featCategory.bonus',
  [FeatCategory.DeityBoon]: 'rules.facet.featCategory.deityBoon',
  [FeatCategory.Calling]: 'rules.facet.featCategory.calling',
  [FeatCategory.Curse]: 'rules.facet.featCategory.curse',
});

const SKILL_LABELS = facetLabels({
  [SkillValue.Acrobatics]: 'rules.facet.skill.acrobatics',
  [SkillValue.Arcana]: 'rules.facet.skill.arcana',
  [SkillValue.Athletics]: 'rules.facet.skill.athletics',
  [SkillValue.Crafting]: 'rules.facet.skill.crafting',
  [SkillValue.Deception]: 'rules.facet.skill.deception',
  [SkillValue.Diplomacy]: 'rules.facet.skill.diplomacy',
  [SkillValue.Intimidation]: 'rules.facet.skill.intimidation',
  [SkillValue.Lore]: 'rules.facet.skill.lore',
  [SkillValue.Medicine]: 'rules.facet.skill.medicine',
  [SkillValue.Nature]: 'rules.facet.skill.nature',
  [SkillValue.Occultism]: 'rules.facet.skill.occultism',
  [SkillValue.Performance]: 'rules.facet.skill.performance',
  [SkillValue.Religion]: 'rules.facet.skill.religion',
  [SkillValue.Society]: 'rules.facet.skill.society',
  [SkillValue.Stealth]: 'rules.facet.skill.stealth',
  [SkillValue.Survival]: 'rules.facet.skill.survival',
  [SkillValue.Thievery]: 'rules.facet.skill.thievery',
  [SkillValue.None]: 'rules.facet.skill.none',
});

const MODE_LABELS = facetLabels({
  [ActionMode.Encounter]: 'rules.facet.mode.encounter',
  [ActionMode.Exploration]: 'rules.facet.mode.exploration',
  [ActionMode.Downtime]: 'rules.facet.mode.downtime',
});

/** Shared by feats and actions, so a mixed list filters both by one facet. */
const ACTION_COST_FACET: FacetDefinition = {
  id: FacetId.parse('action-cost'),
  type: FacetType.Set,
  label: ActionFacetMessage.ActionCost,
  values: ACTION_COST_LABELS,
  derive: (entry): ReadonlyArray<FacetLeaf> => {
    if (entry.kind === ContentKind.Feat) {
      return [actionCostValue(entry.data.action)];
    }

    return entry.kind === ContentKind.Action ? [actionCostValue(entry.data)] : [];
  },
};

/** Shared by feats and actions, like the action cost. */
const SKILL_FACET: FacetDefinition = {
  id: FacetId.parse('skill'),
  type: FacetType.Set,
  label: ActionFacetMessage.Skill,
  values: SKILL_LABELS,
  derive: (entry): ReadonlyArray<FacetLeaf> => {
    if (entry.kind === ContentKind.Feat) {
      return featSkills(entry);
    }

    return entry.kind === ContentKind.Action ? actionSkills(entry) : [];
  },
};

/** A feat's category: a closed set, so its values carry labels. */
export const FEAT_CATEGORY_FACET: FacetDefinition = {
  id: FacetId.parse('feat-category'),
  type: FacetType.Set,
  label: ActionFacetMessage.FeatCategory,
  values: FEAT_CATEGORY_LABELS,
  derive: (entry): ReadonlyArray<FacetLeaf> => (entry.kind === ContentKind.Feat ? [entry.data.category] : []),
};

/** The feat facets (content-model.md, "Filters"), beyond the common ones; prerequisites met is `prerequisitesMetFacet`. */
export const FEAT_FACETS: ReadonlyArray<FacetDefinition> = [
  FEAT_CATEGORY_FACET,
  ACTION_COST_FACET,
  {
    id: FacetId.parse('archetype'),
    type: FacetType.Set,
    label: ActionFacetMessage.Archetype,
    derive: (entry): ReadonlyArray<FacetLeaf> => (entry.kind === ContentKind.Feat ? featArchetype(entry) : []),
  },
  SKILL_FACET,
];

/** The action facets beyond the common ones; an action's traits are the common `traits` facet. */
export const ACTION_FACETS: ReadonlyArray<FacetDefinition> = [
  ACTION_COST_FACET,
  {
    id: FacetId.parse('mode'),
    type: FacetType.Set,
    label: ActionFacetMessage.Mode,
    values: MODE_LABELS,
    derive: (entry): ReadonlyArray<FacetLeaf> => (entry.kind === ContentKind.Action ? [actionMode(entry)] : []),
  },
  SKILL_FACET,
];

/** Whether a character meets a feat's prerequisites, as a facet value (ADR-0002: unknown is an answer of its own). */
export const PrerequisiteValue = { Met: 'met', Unknown: 'unknown', Unmet: 'unmet' } as const;

export type PrerequisiteValue = ValueOf<typeof PrerequisiteValue>;

/** How a character's prerequisites read for a feat; the sdk can't see the character, so the caller supplies it. */
export type PrerequisiteStatusOf = (entry: ContentEntryModel) => PrerequisiteValue;

export const PREREQUISITES_MET_FACET = FacetId.parse('prerequisites-met');

const PREREQUISITE_LABELS = facetLabels({
  [PrerequisiteValue.Met]: 'rules.facet.prerequisites.met',
  [PrerequisiteValue.Unknown]: 'rules.facet.prerequisites.unknown',
  [PrerequisiteValue.Unmet]: 'rules.facet.prerequisites.unmet',
});

/**
 * The "prerequisites met" feat facet, made per character: `statusOf` closes over what the character has. It is not
 * in `FEAT_FACETS`, which hold only what an entry alone decides. An entry that isn't a feat has no value.
 */
export function prerequisitesMetFacet(statusOf: PrerequisiteStatusOf): FacetDefinition {
  return {
    id: PREREQUISITES_MET_FACET,
    type: FacetType.Set,
    label: ActionFacetMessage.Prerequisites,
    values: PREREQUISITE_LABELS,
    derive: (entry): ReadonlyArray<FacetLeaf> => (entry.kind === ContentKind.Feat ? [statusOf(entry)] : []),
  };
}
