/**
 * The OCF oracle: builds each character in both engines and compares every number both compute. A character is an
 * OCF file (`characters/`), translated to a golden spec over our packs. Each difference is either triaged in
 * `triage.ts` (our bug, OCF's bug or a modelling difference) or reported as new.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { buildGolden } from '@pioneer/character/domain/testing';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';

import { ocfValues } from './ocf-sheet';
import type { OracleValues } from './ocf-sheet';
import { pioneerValues } from './pioneer-sheet';
import { translate } from './translate';
import type { OcfCharacter } from './translate';
import { TRIAGE } from './triage';
import type { Triage } from './triage';

export const CHARACTERS = path.join(import.meta.dir, 'characters');

/** The slots that pick spells: prepared, repertoire, signature and familiar spells. */
const SPELL_SLOTS = /^(prepared|repertoire|signature|familiar):/u;

export interface Difference {
  readonly key: string;
  readonly ocf: number | string | undefined;
  readonly pioneer: number | string | undefined;
  /** Its triage, when `triage.ts` has one for `<character>/<key>`. */
  readonly triage?: Triage;
}

export interface CharacterComparison {
  readonly character: string;
  readonly compared: number;
  readonly agreed: number;
  readonly differences: ReadonlyArray<Difference>;
  /** What the translation could not carry, the picks no slot took and the slots left open: build gaps, not math. */
  readonly gaps: ReadonlyArray<string>;
  readonly ocfIssues: ReadonlyArray<string>;
}

/** The OCF character files the oracle runs: OCF's own examples and our golden characters, by `<folder>/<name>`. */
export function characterFiles(): Array<string> {
  return readdirSync(CHARACTERS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((folder) =>
      readdirSync(path.join(CHARACTERS, folder.name))
        .filter((file) => file.endsWith('.yaml'))
        .map((file) => `${folder.name}/${file.slice(0, -'.yaml'.length)}`),
    )
    .sort();
}

export function readCharacter(name: string): OcfCharacter {
  // SAFETY: OCF validates the file when it computes the sheet; the translation reads only the fields it knows.
  return Bun.YAML.parse(readFileSync(path.join(CHARACTERS, `${name}.yaml`), 'utf8')) as OcfCharacter;
}

function classSlug(character: OcfCharacter): string {
  const item = character.features?.find((feature) => feature.id === 'class')?.item ?? '';

  return item.split('.').at(-1) ?? '';
}

/** Compares the numbers OCF and our engine compute for the OCF character `name`. */
export function compareCharacter(registry: ContentRegistry, name: string): CharacterComparison {
  const character = readCharacter(name);
  const { spec, untranslated } = translate(registry, character);
  const build = buildGolden(registry, spec);
  const ours: OracleValues = pioneerValues(registry, build, classSlug(character));
  const { values: theirs, issues } = ocfValues(character);
  const keys = [...new Set([...Object.keys(theirs), ...Object.keys(ours)])].sort();
  const differences: Array<Difference> = [];
  let compared = 0;

  for (const key of keys) {
    const ocf = theirs[key];
    const pioneer = ours[key];

    // A Lore only one side trains is a difference; a Strike or spell entry only one side has is listed, not compared.
    if ((ocf === undefined || pioneer === undefined) && !key.startsWith('skill:lore:')) {
      continue;
    }

    compared += 1;

    if (ocf !== pioneer) {
      const triage = TRIAGE[`${name}/${key}`];

      differences.push({ key, ocf, pioneer, ...(triage === undefined ? {} : { triage }) });
    }
  }

  return {
    character: name,
    compared,
    agreed: compared - differences.length,
    differences,
    gaps: [
      ...untranslated.map((each) => `untranslated ${each}`),
      ...build.unused.map((pick) => `unplaced ${String(pick.slot ?? '')} ${pick.value}`.replace('  ', ' ')),
      // Spell picks are not translated (no compared number reads them), so their slots stay open.
      ...build.open.filter((slot) => !SPELL_SLOTS.test(slot)).map((slot) => `open ${slot}`),
      ...build.invalid.map((slot) => `invalid ${slot}`),
    ],
    ocfIssues: issues,
  };
}

function cell(value: number | string | undefined): string {
  return value === undefined ? '—' : String(value).replace(/\|/gu, '\\|');
}

/** The comparisons as a Markdown report: totals, then each character's differences with their triage. */
export function report(comparisons: ReadonlyArray<CharacterComparison>): string {
  const compared = comparisons.reduce((sum, each) => sum + each.compared, 0);
  const agreed = comparisons.reduce((sum, each) => sum + each.agreed, 0);
  const differences = comparisons.flatMap((each) => each.differences);
  const verdicts = new Map<string, number>();

  for (const difference of differences) {
    const verdict = difference.triage?.verdict ?? 'untriaged';

    verdicts.set(verdict, (verdicts.get(verdict) ?? 0) + 1);
  }

  const lines = [
    `Characters: ${comparisons.length}; values compared: ${compared}; agree: ${agreed} (${((100 * agreed) / Math.max(compared, 1)).toFixed(1)}%)`,
    '',
    '| Verdict | Differences |',
    '|---|---:|',
    ...[...verdicts.entries()].sort().map(([verdict, count]) => `| ${verdict} | ${count} |`),
    '',
  ];

  for (const comparison of comparisons) {
    lines.push(`## ${comparison.character}: ${comparison.agreed}/${comparison.compared}`, '');

    if (comparison.differences.length > 0) {
      lines.push('| Value | OCF | Ours | Verdict | Why |', '|---|---|---|---|---|');

      for (const difference of comparison.differences) {
        lines.push(
          `| ${difference.key} | ${cell(difference.ocf)} | ${cell(difference.pioneer)} | ${difference.triage?.verdict ?? 'untriaged'} | ${cell(difference.triage?.why)} |`,
        );
      }

      lines.push('');
    }

    if (comparison.gaps.length > 0) {
      lines.push(`Build gaps: ${comparison.gaps.join('; ')}`, '');
    }

    if (comparison.ocfIssues.length > 0) {
      lines.push(`OCF issues: ${comparison.ocfIssues.join('; ')}`, '');
    }
  }

  return lines.join('\n');
}
