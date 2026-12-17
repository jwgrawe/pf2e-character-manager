/**
 * Reads a golden character's headline numbers off the engine, as one plain object a test asserts in full: every
 * defence, the class DC, Hit Points, Speed, every skill and each trained Lore, spell attack and DC for each
 * spellcasting entry, and each Strike's attack and damage. Test support only.
 */
import type { StatisticResult } from '@pioneer/rules/engine';
import { deriveStrikes } from '@pioneer/rules/engine';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import type { Selector } from '@pioneer/rules/sdk';

import { characterStatisticInputs, characterStatistics, characterStrikeRules } from '../character-statistics';
import type { GoldenBuild } from './golden-build';

/** The sixteen skills of Player Core, by selector. */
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

const UNTRAINED = 'untrained';

/** A Strike as a sheet prints it: its attack modifier and its damage (`2d8+4 slashing`, extra dice after a comma). */
export interface GoldenStrike {
  readonly attack: number;
  readonly damage: string;
}

export interface GoldenSheet {
  readonly ac: number;
  readonly hp: number;
  readonly perception: number;
  readonly fortitude: number;
  readonly reflex: number;
  readonly will: number;
  readonly classDc: number;
  readonly speed: number;
  /** Every skill, and each Lore the character is trained in, by selector without `skill:`. */
  readonly skills: Readonly<Record<string, number>>;
  /** Each spellcasting entry's spell attack modifier and spell DC, by the entry's selector. */
  readonly spellcasting: Readonly<Record<string, { readonly attack: number; readonly dc: number }>>;
  readonly strikes: Readonly<Record<string, GoldenStrike>>;
}

function totalOf(stats: ReadonlyMap<Selector, StatisticResult>, selector: string): number {
  // SAFETY: the map is keyed by parsed selectors; a plain string looks one up the same way.
  const result = stats.get(selector as Selector);

  if (result === undefined) {
    throw new Error(`Golden statistic ${selector} was not derived`);
  }

  if (!result.ok) {
    throw new Error(`Golden statistic ${selector} failed: ${JSON.stringify(result.error)}`);
  }

  return result.total;
}

function signed(value: number): string {
  return value === 0 ? '' : value > 0 ? `+${value}` : String(value);
}

/** The golden character's sheet: throws on any statistic that fails or is missing, so a test never reads a gap. */
export function goldenSheet(registry: ContentRegistry, build: GoldenBuild): GoldenSheet {
  const { document, content: slots } = build;
  const context = { registry, slots, variants: [] };
  const inputs = characterStatisticInputs(registry, document, context);
  const stats = characterStatistics(document, { ...context, inputs });
  const total = (selector: string): number => totalOf(stats, selector);

  const lores = [...inputs.ranks.entries()]
    .filter(([selector, rank]) => String(selector).startsWith('skill:lore:') && String(rank) !== UNTRAINED)
    .map(([selector]) => String(selector).slice('skill:'.length))
    .sort();

  const skills = Object.fromEntries([...SKILLS, ...lores].map((skill) => [skill, total(`skill:${skill}`)] as const));

  const spellcasting = Object.fromEntries(
    [...stats.keys()]
      .map(String)
      .filter((selector) => selector.startsWith('spell-attack:'))
      .map((selector) => {
        const entry = selector.slice('spell-attack:'.length);

        return [entry, { attack: total(selector), dc: total(`spell-dc:${entry}`) }] as const;
      }),
  );

  const strikes = deriveStrikes(inputs.weapons ?? [], stats, characterStrikeRules({ ...context, inputs }, document));

  return {
    ac: total('ac'),
    hp: total('hp:max'),
    perception: total('perception'),
    fortitude: total('save:fortitude'),
    reflex: total('save:reflex'),
    will: total('save:will'),
    classDc: total('class-dc'),
    speed: total('speed:land'),
    skills,
    spellcasting,
    strikes: Object.fromEntries(
      strikes.map((strike) => {
        const { damage } = strike;
        const bonus = damage?.bonus?.ok === true ? damage.bonus.total : Number.NaN;
        const extra = (damage?.extra ?? []).map((dice) =>
          [`${dice.count}${dice.die} ${dice.damageType}`, dice.category, dice.critical ? 'critical' : undefined]
            .filter((part) => part !== undefined)
            .join(' '),
        );
        const base =
          damage === undefined ? '' : `${damage.dice}${damage.die ?? ''}${signed(bonus)} ${damage.damageType}`;

        return [
          String(strike.weapon.slug),
          {
            attack: strike.attack?.ok === true ? strike.attack.total : Number.NaN,
            damage: [base, ...extra].join(', '),
          },
        ] as const;
      }),
    ),
  };
}
