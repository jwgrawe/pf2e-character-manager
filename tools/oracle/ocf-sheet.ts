/**
 * Reads the numbers the oracle compares off the Open Character Format reference engine (`@opencharacter/engine`,
 * Apache-2.0) over its orc-2e pack (ORC License). Dev and test only: nothing in the app imports this.
 *
 * Only sheets are computed, and Strikes are rolled with fixed dice: no homebrew and no innate cast, the two paths the
 * OCF spike had to patch (see docs/research/02-build-path/ocf_handson.md), so the published 0.4.1 packages are used as
 * they are.
 */
import { computeSheet, diceFrom, loadRuleset, startAction } from '@opencharacter/engine';
import type { CharacterDoc, Ruleset } from '@opencharacter/engine';
import release from '@opencharacter/orc-2e';

import { itemSlug } from './translate';
import type { OcfCharacter } from './translate';

/** The compared numbers, by key (`ac`, `skill:athletics`, `strike:longsword:attack`); text for a damage roll. */
export type OracleValues = Readonly<Record<string, number | string>>;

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

const FIELDS: Readonly<Record<string, string>> = {
  level: 'level',
  ac: 'defenses.ac',
  hp: 'hp.max',
  perception: 'perception.mod',
  fortitude: 'saves.fortitude.mod',
  reflex: 'saves.reflex.mod',
  will: 'saves.will.mod',
  classDc: 'classDc.value',
  speed: 'speed.land',
};

/** A die roll in an action's log: OCF's roll items. */
interface RollItem {
  readonly kind: 'dice' | 'flat';
  readonly count?: number;
  readonly sides?: number;
  readonly value?: number;
  readonly tags?: ReadonlyArray<string>;
}

interface LogStep {
  readonly step: string;
  readonly items?: ReadonlyArray<RollItem>;
  readonly summary?: { readonly flags?: { readonly damageType?: string } };
}

/** The d20 face every Strike rolls, and the face of every damage die: a plain hit with the lowest damage. */
const D20 = 10;
const FACES = [D20, ...Array.from({ length: 64 }, () => 1)];

let loaded: Ruleset | undefined;

/** The orc-2e ruleset, loaded once. */
export function ocfRuleset(): Ruleset {
  if (loaded === undefined) {
    const result = loadRuleset([release]);

    if (!result.ok) {
      throw new Error(`OCF could not load orc-2e: ${JSON.stringify(result.errors)}`);
    }

    loaded = result.ruleset;
  }

  return loaded;
}

function strikeRun(ruleset: Ruleset, character: CharacterDoc, entry: string, ac: number): ReadonlyArray<LogStep> {
  const result = startAction(
    ruleset,
    character,
    {
      action: { id: 'orc-2e:strike', entry },
      // SAFETY: a participant's view needs only its id and the values the action reads; OCF's View type asks more.
      participants: { target: [{ id: 'target', values: { 'orc-2e:defenses.ac': ac } } as never] },
    },
    diceFrom(FACES),
  );

  if (!('status' in result) || result.status !== 'finished') {
    throw new Error(`OCF Strike with ${entry} did not finish: ${JSON.stringify(result).slice(0, 300)}`);
  }

  return result.log as ReadonlyArray<LogStep>;
}

function total(items: ReadonlyArray<RollItem>): number {
  return items.reduce((sum, item) => sum + (item.value ?? 0), 0);
}

function signed(value: number): string {
  return value === 0 ? '' : value > 0 ? `+${value}` : String(value);
}

/** A Strike's attack modifier and its damage (`2d8+4 slashing`, extra dice after a comma), as the golden sheet prints. */
function strike(ruleset: Ruleset, character: CharacterDoc, entry: string): { attack: number; damage: string } {
  // Against AC 100 the Strike misses, which shows the attack; against that total it hits, which shows the damage.
  const attackStep = strikeRun(ruleset, character, entry, 100).find((step) => step.step === 'attack');
  const attack = total(attackStep?.items ?? []) - D20;
  const damageStep = strikeRun(ruleset, character, entry, attack + D20).find((step) => step.step === 'damage');
  const items = damageStep?.items ?? [];
  const weapon = items.find((item) => item.kind === 'dice' && item.tags?.includes('part.weapon-die') === true);
  const flat = total(items.filter((item) => item.kind === 'flat'));
  const type = damageStep?.summary?.flags?.damageType ?? '?';
  const extra = items
    .filter((item) => item.kind === 'dice' && item !== weapon)
    .map((item) => {
      const tag = item.tags?.find((each) => each.startsWith('damage.'))?.slice('damage.'.length) ?? '?';

      return `${item.count ?? '?'}d${item.sides ?? '?'} ${tag}`;
    });
  const base = weapon === undefined ? `${flat}` : `${weapon.count ?? '?'}d${weapon.sides ?? '?'}${signed(flat)}`;

  return { attack, damage: [`${base} ${type}`, ...extra].join(', ') };
}

/** The entry of the fist every character has, which is no inventory item. */
const FIST_ENTRY = 'orc-2e-weapons-fist';

/** The slug a Strike's entry names: its inventory item's, or `fist`. */
function strikeSlug(character: OcfCharacter, entry: string): string {
  const item = character.inventory?.find((each) => each.id === entry)?.item;

  return item === undefined ? (entry === FIST_ENTRY ? 'fist' : entry) : itemSlug(item);
}

/** The numbers OCF computes for `character`, and the issues and errors its sheet reports. */
export function ocfValues(character: OcfCharacter): { values: OracleValues; issues: ReadonlyArray<string> } {
  const ruleset = ocfRuleset();
  // SAFETY: the file was read from YAML OCF validates; computeSheet reports what it rejects in `errors`.
  const doc = character as unknown as CharacterDoc;
  const sheet = computeSheet(ruleset, doc);
  const field = (path: string): unknown => sheet.values[`orc-2e:${path}`]?.value;
  const values: Record<string, number | string> = {};

  for (const [key, path] of Object.entries(FIELDS)) {
    values[key] = Number(field(path));
  }

  for (const skill of SKILLS) {
    values[`skill:${skill}`] = Number(field(`skills.${skill}.mod`));
  }

  for (const key of Object.keys(sheet.values)) {
    const lore = /^orc-2e:skills\.lore\.([a-z-]+)\.rank$/u.exec(key);

    if (lore !== null && Number(sheet.values[key]?.value) > 0) {
      values[`skill:lore:${lore[1]}`] = Number(field(`skills.lore.${lore[1]}.mod`));
    }
  }

  if (Number(field('spellcasting.dc')) > 10) {
    values['spell-dc'] = Number(field('spellcasting.dc'));
    values['spell-attack'] = Number(field('spellcasting.attack'));
  }

  for (const action of sheet.actions) {
    const { entry } = action as { action: string; entry?: string };

    if ((action as { action: string }).action === 'orc-2e:strike' && entry !== undefined) {
      const slug = strikeSlug(character, entry);
      const { attack, damage } = strike(ruleset, doc, entry);

      values[`strike:${slug}:attack`] = attack;
      values[`strike:${slug}:damage`] = damage;
    }
  }

  return {
    values,
    issues: [...sheet.errors, ...sheet.issues].map((issue) => JSON.stringify(issue).slice(0, 200)),
  };
}
