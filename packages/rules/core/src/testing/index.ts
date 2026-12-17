/** Test-only builders for the rules core. Import from `@pioneer/rules/core/testing` in tests only. */
export {
  actorFormulaText,
  actorReferencePath,
  itemReferencePath,
  keyPathText,
  knownReferencePath,
  predicateJson,
  predicateStatementJson,
  predicateTreeJson,
  rollOptionText,
  saveSelectorText,
  skillSelectorText,
  unknownReferencePath,
  validFormulaText,
  withTrigger,
} from './arbitraries';

export { automaticEnding } from './condition-endings';

export type {
  ActionFields,
  ClassFeatureFields,
  ClassFields,
  ConditionFields,
  DeityFields,
  MagicItemFields,
  SpellFields,
} from './content-pack-fields';

export {
  EntryIdentityJson,
  LIST_MAX,
  contentIdJson,
  damageType,
  impliedGrants,
  onlyLevel1,
  positive,
  size,
  slugText,
  smallint,
  withOptional,
} from './json-arbitraries';

export type { JsonObject, JsonValue } from './json-value';

export { plain } from './plain';

export type { Plain } from './plain';

export { PLAYER_CORE_PROFICIENCY_BONUS } from './proficiency-bonus';

export { damageFormulaText, richTextJson } from './rich-text-arbitraries';

export { CORE_NAMESPACES } from './roll-option-namespaces';

export type { RuleJson } from './rule-json';

export { senseData, statisticData } from './rules-core-kind-arbitraries';
