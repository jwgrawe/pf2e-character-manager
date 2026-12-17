/**
 * Aggregates the per-export rows `pathbuilder-shard.ts` writes into a per-statistic agreement table.
 * Pure: no I/O, so it is unit-tested.
 */

/** One value the importer's discrepancy report found different. */
export interface DifferenceRow {
  readonly selector: string;
  readonly kind: 'total' | 'rank';
  readonly pathbuilder: string;
  readonly pioneer: string;
}

/** One Pathbuilder weapon and the engine's Strike with the same name, if any. */
export interface StrikeRow {
  readonly weapon: string;
  readonly pathbuilder: { readonly attack: number; readonly damage: string };
  readonly pioneer: { readonly attack: number | undefined; readonly damage: string } | undefined;
}

export interface ImportedRow {
  readonly file: string;
  readonly class: string;
  readonly level: number;
  readonly compared: number;
  readonly differences: ReadonlyArray<DifferenceRow>;
  readonly unmatched: ReadonlyArray<string>;
  readonly skillGaps: number;
  readonly spellGaps: number;
  readonly unplacedBoosts: number;
  readonly modifierDifferences: number;
  readonly failedStatistics: ReadonlyArray<string>;
  readonly strikes: ReadonlyArray<StrikeRow>;
}

export interface FailedRow {
  readonly file: string;
  readonly error: string;
}

export type ShardResult = ImportedRow | FailedRow;

/** The statistic family a compared selector belongs to. */
export function family(selector: string, kind: 'total' | 'rank'): string {
  const base = selector.startsWith('skill:')
    ? 'skill'
    : selector.startsWith('save:')
      ? 'save'
      : selector.startsWith('spell-slots')
        ? 'spell-slots'
        : selector.startsWith('spell-dc')
          ? 'spell-dc'
          : (selector.split(':')[0] ?? selector);

  return `${base} ${kind}`;
}

export interface Summary {
  readonly characters: number;
  readonly imported: number;
  readonly errors: ReadonlyArray<FailedRow>;
  readonly compared: number;
  readonly differing: number;
  /** Characters with no difference at all. */
  readonly exact: number;
  /** Differences by statistic family (`<family> <kind>`), sorted by count. */
  readonly byFamily: ReadonlyArray<readonly [string, number]>;
  /** Characters with at least one total difference in each headline statistic. */
  readonly charactersMismatched: ReadonlyArray<readonly [string, number]>;
  readonly strikes: {
    readonly weapons: number;
    readonly matched: number;
    readonly attackAgree: number;
    readonly damageAgree: number;
  };
  readonly failedStatistics: number;
}

const HEADLINE = [
  'ac',
  'hp:max',
  'speed',
  'perception',
  'save:fortitude',
  'save:reflex',
  'save:will',
  'class-dc',
  'focus-points',
] as const;

function isImported(row: ShardResult): row is ImportedRow {
  return !('error' in row);
}

export function summarize(rows: ReadonlyArray<ShardResult>): Summary {
  const imported = rows.filter(isImported);
  const errors = rows.filter((row): row is FailedRow => !isImported(row));
  const byFamily = new Map<string, number>();

  for (const row of imported) {
    for (const difference of row.differences) {
      const key = family(difference.selector, difference.kind);

      byFamily.set(key, (byFamily.get(key) ?? 0) + 1);
    }
  }

  const strikes = imported.flatMap((row) => row.strikes);
  const matched = strikes.filter((strike) => strike.pioneer !== undefined);

  return {
    characters: rows.length,
    imported: imported.length,
    errors,
    compared: imported.reduce((sum, row) => sum + row.compared, 0),
    differing: imported.reduce((sum, row) => sum + row.differences.length, 0),
    exact: imported.filter((row) => row.differences.length === 0).length,
    byFamily: [...byFamily.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    charactersMismatched: HEADLINE.map((selector) => [
      selector,
      imported.filter((row) => row.differences.some((d) => d.kind === 'total' && d.selector === selector)).length,
    ]),
    strikes: {
      weapons: strikes.length,
      matched: matched.length,
      attackAgree: matched.filter((strike) => strike.pioneer?.attack === strike.pathbuilder.attack).length,
      damageAgree: matched.filter((strike) => strike.pioneer?.damage === strike.pathbuilder.damage).length,
    },
    failedStatistics: imported.reduce((sum, row) => sum + row.failedStatistics.length, 0),
  };
}

function percent(part: number, whole: number): string {
  return whole === 0 ? 'n/a' : `${((100 * part) / whole).toFixed(1)}%`;
}

/** The summary as Markdown. */
export function renderSummary(summary: Summary): string {
  const lines = [
    `Characters: ${summary.characters}, imported ${summary.imported}, import errors ${summary.errors.length}`,
    `Values compared: ${summary.compared}, differing ${summary.differing}, agreement ${percent(summary.compared - summary.differing, summary.compared)}`,
    `Characters with no difference: ${summary.exact}`,
    `Statistics the engine failed to derive: ${summary.failedStatistics}`,
    '',
    '| Statistic | Characters with a total mismatch |',
    '|---|---:|',
    ...summary.charactersMismatched.map(([selector, count]) => `| ${selector} | ${count} |`),
    '',
    '| Family | Differences |',
    '|---|---:|',
    ...summary.byFamily.map(([key, count]) => `| ${key} | ${count} |`),
    '',
    `Strikes: ${summary.strikes.weapons} Pathbuilder weapons, ${summary.strikes.matched} matched by name; ` +
      `attack agrees ${summary.strikes.attackAgree}/${summary.strikes.matched} (${percent(summary.strikes.attackAgree, summary.strikes.matched)}), ` +
      `damage agrees ${summary.strikes.damageAgree}/${summary.strikes.matched} (${percent(summary.strikes.damageAgree, summary.strikes.matched)})`,
  ];

  for (const error of summary.errors) {
    lines.push(`- import error: ${error.file}: ${error.error.slice(0, 160)}`);
  }

  return lines.join('\n');
}
