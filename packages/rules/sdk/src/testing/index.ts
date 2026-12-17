/**
 * Test-only builders and fakes. Import from `@pioneer/rules/sdk/testing` in
 * tests; never from production code (kept out of the main barrel).
 */

export type { MagicItemFields, RuleJson, Plain, JsonObject, JsonValue } from '@pioneer/rules/core/testing';

export {
  automaticEnding,
  actorFormulaText,
  actorReferencePath,
  itemReferencePath,
  keyPathText,
  knownReferencePath,
  predicateJson,
  predicateStatementJson,
  predicateTreeJson,
  rollOptionText,
  unknownReferencePath,
  validFormulaText,
  richTextJson,
  EntryIdentityJson,
  slugText,
  PLAYER_CORE_PROFICIENCY_BONUS,
  CORE_NAMESPACES,
  plain,
} from '@pioneer/rules/core/testing';

export { installRulesFakes } from './fakes';

export { predicateFrom, predicateTable, statementFrom } from './predicate-from-tree';

export type { PredicateTableJson } from '@pioneer/rules/core';

export {
  ancestryData,
  archetypeData,
  backgroundData,
  classData,
  deityOrPhilosophyData,
  heritageData,
} from './build-kind-arbitraries';

export { effectData, ritualData, spellcastingTraditionData, spellData } from './magic-kind-arbitraries';

export { filterStateOf } from '../facet-state-testing';
