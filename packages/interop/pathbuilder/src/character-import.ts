import { Character } from '@pioneer/character/domain';
import { Endpoint, HttpMethod, NoParams, NoQuery } from '@pioneer/shared/kernel';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { ModifierDifference, UnplacedBoost } from './boost-placement';
import type { ContentLookup } from './content-lookup';
import { DiscrepancyReport } from './discrepancy-report';
import { ImportKind, ImportKindSchema, PathbuilderName } from './import-kind';
import type { ImportedName } from './import-kind';
import { buildImportReport, MatchStatus, Occurrences } from './import-report';
import type { ReportRow } from './import-report';
import { PathbuilderFileJson } from './pathbuilder-export';
import type { PathbuilderImport } from './read-pathbuilder-export';
import { SkillGap } from './skill-placement';
import { SpellGap } from './spell-listing';

/** The longest link accepted: a Pathbuilder link with tracking parameters is far shorter. */
const URL_MAX_LENGTH = 2048;

/** Why a name was not carried over. */
export const UnmatchedReason = {
  Unmatched: MatchStatus.Unmatched,
  KindNotLoaded: MatchStatus.KindNotLoaded,
  /** The name matched content, but its slot doesn't offer it: a heritage of another ancestry. */
  NotOffered: 'not-offered',
  /** A language no loaded content defines: kept on the character as a custom language, not lost. */
  Custom: 'custom',
} as const;

export type UnmatchedReason = ValueOf<typeof UnmatchedReason>;

/** How many imported inventory lines or feats break a table rule. */
export const RuleBreakingCount = z.int().nonnegative().brand<'RuleBreakingCount'>();

export type RuleBreakingCount = z.infer<typeof RuleBreakingCount>;

export const UnmatchedName = z.object({
  name: PathbuilderName,
  occurrences: Occurrences,
  reason: z.enum(UnmatchedReason),
});

export type UnmatchedName = z.infer<typeof UnmatchedName>;

export const UnmatchedGroup = z.object({ kind: ImportKindSchema, names: z.array(UnmatchedName).readonly() });

export type UnmatchedGroup = z.infer<typeof UnmatchedGroup>;

/**
 * What an import left behind: names that matched no content or none their slot offers, by kind, the boosts no slot took, the skill ranks no slot reached, and the attributes whose modifier from the placed boosts isn't Pathbuilder's.
 */
export const CharacterImportReport = z.object({
  unmatched: z.array(UnmatchedGroup).readonly(),
  unplacedBoosts: z.array(UnplacedBoost).readonly(),
  skillGaps: z.array(SkillGap).readonly(),
  spellGaps: z.array(SpellGap).readonly(),
  modifierDifferences: z.array(ModifierDifference).readonly(),
  discrepancies: DiscrepancyReport,
  ruleBreaking: RuleBreakingCount,
  /** The imported feats no slot offers, kept on the character and flagged rather than forced into a slot. */
  ruleBreakingFeats: RuleBreakingCount,
  /** The imported heritage, languages, spells and repeated attribute boosts no slot holds, kept on the character and flagged the same way. */
  ruleBreakingPicks: RuleBreakingCount,
});

export type CharacterImportReport = z.infer<typeof CharacterImportReport>;

/** Why `row` was not carried over, or undefined when it was: matched, and not among the names its slot refused. */
function unmatchedReason(row: ReportRow, notOffered: ReadonlyArray<ImportedName>): UnmatchedReason | undefined {
  if (row.status !== MatchStatus.Matched && row.kind === ImportKind.Language) {
    return UnmatchedReason.Custom;
  }

  if (row.status !== MatchStatus.Matched) {
    return row.status;
  }

  const refused = notOffered.some((name) => name.kind === row.kind && name.name === row.name);

  return refused ? UnmatchedReason.NotOffered : undefined;
}

function unmatchedGroups(
  value: PathbuilderImport,
  lookup: ContentLookup,
  notOffered: ReadonlyArray<ImportedName>,
): Array<UnmatchedGroup> {
  return buildImportReport(value.names, lookup).groups.flatMap((group): Array<UnmatchedGroup> => {
    const names = group.rows.flatMap((row): Array<UnmatchedName> => {
      const reason = unmatchedReason(row, notOffered);

      return reason === undefined ? [] : [{ name: row.name, occurrences: row.occurrences, reason }];
    });

    return names.length === 0 ? [] : [{ kind: group.kind, names }];
  });
}

/**
 * What the import did with the export: the matched names their slot refused (a heritage of another ancestry), the
 * boosts no slot took, and where the derived modifiers part from Pathbuilder's.
 */
export interface ImportOutcome {
  readonly notOffered: ReadonlyArray<ImportedName>;
  readonly unplacedBoosts: ReadonlyArray<UnplacedBoost>;
  readonly skillGaps: ReadonlyArray<SkillGap>;
  readonly spellGaps: ReadonlyArray<SpellGap>;
  readonly modifierDifferences: ReadonlyArray<ModifierDifference>;
  readonly discrepancies: DiscrepancyReport;
  readonly ruleBreaking: RuleBreakingCount;
  readonly ruleBreakingFeats: RuleBreakingCount;
  readonly ruleBreakingPicks: RuleBreakingCount;
}

/** The report shown on a character created from `value`. */
export function characterImportReport(
  value: PathbuilderImport,
  lookup: ContentLookup,
  { notOffered, ...boosts }: ImportOutcome,
): CharacterImportReport {
  return { unmatched: unmatchedGroups(value, lookup, notOffered), ...boosts };
}

export const PathbuilderImportResponse = z.object({ character: Character.codec, report: CharacterImportReport });

export type PathbuilderImportResponse = z.output<typeof PathbuilderImportResponse>;

/** What the user pasted: a link to their export on Pathbuilder. The server decides whether it is one. */
export const FetchExportBody = z.object({ url: z.string().max(URL_MAX_LENGTH) });

export type FetchExportBody = z.infer<typeof FetchExportBody>;

/** The export as Pathbuilder served it, to read like a pasted one. */
export const FetchExportResponse = z.object({ export: z.unknown() });

export type FetchExportResponse = z.infer<typeof FetchExportResponse>;

/**
 * Create a character from a Pathbuilder export. The body is the export itself; the server reads it again and never
 * trusts a client's preview. The body is any JSON on purpose: the service is the trust boundary, so a bad export
 * comes back as its own problem rather than a generic schema 422. Lives here, not in `CharacterContract`, because this lib already depends on the
 * character domain.
 */
export const PathbuilderImportContract = {
  import: new Endpoint({
    method: HttpMethod.Post,
    path: '/characters/import/pathbuilder',
    params: NoParams,
    query: NoQuery,
    body: PathbuilderFileJson,
    response: PathbuilderImportResponse,
  }),
  /** The export a pasted Pathbuilder JSON URL points at, fetched by the server (never by the client). */
  fetchExport: new Endpoint({
    method: HttpMethod.Post,
    path: '/characters/import/pathbuilder/fetch',
    params: NoParams,
    query: NoQuery,
    body: FetchExportBody,
    response: FetchExportResponse,
  }),
} as const;
