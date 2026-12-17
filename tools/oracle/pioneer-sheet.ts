/**
 * Reads the numbers the oracle compares off our engine, under the same keys as `ocf-sheet.ts`. Unlike the golden
 * sheet it does not throw: a statistic that fails reads as `failed: <reason>`, a difference the oracle reports.
 */
import { characterStatisticInputs, characterStatistics, characterStrikeRules } from '@pioneer/character/domain';
import type { GoldenBuild } from '@pioneer/character/domain/testing';
import { deriveStrikes } from '@pioneer/rules/engine';
import type { StatisticResult } from '@pioneer/rules/engine';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import type { Selector } from '@pioneer/rules/sdk';

import type { OracleValues } from './ocf-sheet';

const SKILLS = [
  'acrobatics',
  'arcana',
  'athletics',
  'crafting',
  'deception',
  'diplomacy',
  'intimidation',
  'medicine',
  'nature',
  'occultism',
  'performance',
  'religion',
  'society',
  'stealth',
  'survival',
  'thievery',
] as const;

const SELECTORS: Readonly<Record<string, string>> = {
  ac: 'ac',
  hp: 'hp:max',
  perception: 'perception',
  fortitude: 'save:fortitude',
  reflex: 'save:reflex',
  will: 'save:will',
  classDc: 'class-dc',
  speed: 'speed:land',
};

function signed(value: number): string {
  return value === 0 ? '' : value > 0 ? `+${value}` : String(value);
}

/** Our numbers for `build`, by the oracle's keys. `classSlug` picks the spellcasting entry OCF's spell DC is compared with. */
export function pioneerValues(registry: ContentRegistry, build: GoldenBuild, classSlug: string): OracleValues {
  const { document, content: slots } = build;
  const context = { registry, slots, variants: [] };
  const inputs = characterStatisticInputs(registry, document, context);
  const stats = characterStatistics(document, { ...context, inputs });
  const read = (selector: string): number | string => {
    // SAFETY: the map is keyed by parsed selectors; a plain string looks one up the same way.
    const result: StatisticResult | undefined = stats.get(selector as Selector);

    if (result === undefined) {
      return 'missing';
    }

    return result.ok ? result.total : `failed: ${JSON.stringify(result.error).slice(0, 120)}`;
  };
  const values: Record<string, number | string> = { level: document.level };

  for (const [key, selector] of Object.entries(SELECTORS)) {
    values[key] = read(selector);
  }

  for (const skill of SKILLS) {
    values[`skill:${skill}`] = read(`skill:${skill}`);
  }

  for (const [selector, rank] of inputs.ranks.entries()) {
    if (String(selector).startsWith('skill:lore:') && String(rank) !== 'untrained') {
      values[String(selector)] = read(String(selector));
    }
  }

  const entries = (inputs.spellcasting ?? []).map(({ slug }) => String(slug));
  const entry = entries.find((slug) => slug === classSlug) ?? entries.find((slug) => !slug.endsWith('-focus'));

  if (entry !== undefined) {
    values['spell-dc'] = read(`spell-dc:${entry}`);
    values['spell-attack'] = read(`spell-attack:${entry}`);
  }

  const strikes = deriveStrikes(inputs.weapons ?? [], stats, characterStrikeRules({ ...context, inputs }, document));

  for (const strike of strikes) {
    const slug = String(strike.weapon.slug);
    const { damage } = strike;
    const bonus = damage?.bonus?.ok === true ? damage.bonus.total : Number.NaN;
    const extra = (damage?.extra ?? []).map((dice) => `${dice.count}${dice.die} ${dice.damageType}`);
    const base = damage === undefined ? '' : `${damage.dice}${damage.die ?? ''}${signed(bonus)} ${damage.damageType}`;

    values[`strike:${slug}:attack`] = strike.attack?.ok === true ? strike.attack.total : 'failed';
    values[`strike:${slug}:damage`] = [base, ...extra].join(', ');
  }

  return values;
}
