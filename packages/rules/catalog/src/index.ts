import type { ContentPackLoader } from '@pioneer/rules/rule-elements';

import { packLoader } from './checked-loader';
import { coreRulesLoader } from './core-rules-loader';

export { BookRegistry, bookRegistry } from './book-registry';

export { proposeAonMappings } from './aon-matcher';

export type { AonListing, AonMatchable, AonProposals } from './aon-matcher';

export { proposeCreatureActions } from './creature-actions';

export { proposeGrantedActions } from './granted-actions';

export type { ActionGranter, GrantedAction, GrantedActionProposals } from './granted-actions';

export { classifyRemasterCandidate } from './remaster-audit';

export type { RemasterCandidate, RemasterClass } from './remaster-audit';

export type { CreatureActionProposals } from './creature-actions';

export { checkEnrichment } from './enrichment-check';

export type { EnrichmentCheck, EnrichmentTarget } from './enrichment-check';

export { checkPackSources, packEntries, SourceCheckError, sourceIssues } from './source-check';

export { FOUNDRY_IMPORTS, foundryReleaseUrl } from './foundry-imports';

export type { FoundryImport } from './foundry-imports';

export type { MissourcedEntry, SourcedEntry } from './source-check';

export { sourceCoverage } from './source-coverage';

export type { BookCoverage } from './source-coverage';

export { prerequisiteCoverage } from './prerequisite-coverage';

export type { PrerequisiteCoverage } from './prerequisite-coverage';

export { triggerCoverage } from './trigger-coverage';

export type { TriggerCoverage, UnmatchedPhrasing } from './trigger-coverage';

export { entryAction, matchTrigger, triggerMatches } from './trigger-matcher';

export { staffCoverage } from './staff-coverage';

export type { StaffCoverage } from './staff-coverage';

export { isStaffEntry, matchStaffSpells, spellIndex, staffMatches, STAFF_TRAIT } from './staff-matcher';

export type { SpellIndex, StaffMatch } from './staff-matcher';

export { prerequisiteMatches } from './prerequisite-matcher';

export type { PrerequisiteMatch } from './prerequisite-matcher';

export type { RefNames, TriggerMatch } from './trigger-matcher';

/**
 * The `core-rules` pack as a loader: the one pack the web app reads. Every other official pack is in
 * `@pioneer/rules/catalog/official-packs`, for the api, tools and tests; importing it from an app bundle pulls the
 * whole content directory in.
 */
export const coreRulesCatalog: ContentPackLoader = packLoader(coreRulesLoader);
