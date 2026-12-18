/**
 * Turns the engine's results into the plain, serialisable view the sheet renders: every number with its breakdown
 * (base terms, applied and non-applying modifier lines, overrides) and its situational lines kept apart, never added
 * to the total. Pure: no I/O, no DOM; runs in the engine worker and in tests.
 */
import type {
  BaseTerm,
  BreakdownLine,
  ModifierLabel,
  OverrideLine,
  StatisticInputs,
  StatisticResult,
  Strike,
  WeaponInputs,
} from '@pioneer/rules/engine';
import type { PredicateSummary } from '@pioneer/rules/predicate';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import type { Selector } from '@pioneer/rules/sdk';
import type { MessageDescriptor } from '@pioneer/shared/kernel';

import { isManualLine } from './manual-line';

/** How a number is shown: a modifier (`+5`) or a value (AC 16, 17 HP, 25 feet). */
export type StatDisplay = 'modifier' | 'value';

export interface TermView {
  readonly label: string;
  readonly formula: string;
  readonly value: number;
}

export type LineStatusView = 'applied' | 'suppressed' | 'inactive' | 'failed';

export interface LineView {
  readonly label: string;
  /** The bonus type: status, circumstance, item, proficiency, untyped… */
  readonly type: string;
  readonly value: number | undefined;
  readonly status: LineStatusView;
  /** Why a line does not count (stacking, predicate…). */
  readonly note?: string;
}

export interface ConditionalView {
  readonly label: string;
  readonly type: string;
  readonly value: number | undefined;
  /** When it would apply, in words. */
  readonly when: string;
  /** Set when an applied line of the same type is at least as large, so claiming this one changes nothing. */
  readonly beaten?: boolean;
}

export interface OverrideView {
  readonly label: string;
  readonly text: string;
  readonly status: string;
}

export interface StatView {
  readonly key: string;
  readonly label: string;
  readonly display: StatDisplay;
  /** Undefined when the engine could not derive the number; `error` says why. */
  readonly total: number | undefined;
  readonly rank?: string;
  readonly base: ReadonlyArray<TermView>;
  readonly lines: ReadonlyArray<LineView>;
  readonly conditional: ReadonlyArray<ConditionalView>;
  readonly overrides: ReadonlyArray<OverrideView>;
  readonly error?: string;
}

export interface StrikeView {
  readonly key: string;
  readonly name: string;
  /** The weapon's content entry, so its name can open its rules text; absent for an unarmed attack no entry gives. */
  readonly entry?: string;
  readonly traits: ReadonlyArray<string>;
  readonly attack: StatView;
  readonly map: readonly [number, number];
  /** e.g. `1d6+4 bludgeoning`; undefined for a Strike that deals no damage. */
  readonly damageText: string | undefined;
  /** The dice alone (`1d6`), shown before the flat bonus's own breakdown. */
  readonly damageDice: string | undefined;
  readonly damageType: string | undefined;
  readonly damageBonus: StatView | undefined;
  readonly notes: ReadonlyArray<string>;
}

export interface SpellcastingView {
  readonly key: string;
  readonly label: string;
  readonly tradition: string;
  readonly attack: StatView;
  readonly dc: StatView;
}

export interface SheetView {
  readonly id: string;
  readonly name: string;
  readonly level: number;
  readonly ancestry: string | undefined;
  readonly heritage: string | undefined;
  readonly background: string | undefined;
  readonly className: string | undefined;
  /** The six attribute modifiers, as the `attribute:<key>` statistics derive them. */
  readonly attributes: ReadonlyArray<StatView>;
  readonly hp: StatView;
  readonly ac: StatView;
  readonly saves: ReadonlyArray<StatView>;
  readonly perception: StatView;
  readonly classDc: StatView | undefined;
  readonly spellcasting: ReadonlyArray<SpellcastingView>;
  readonly speed: StatView | undefined;
  readonly skills: ReadonlyArray<StatView>;
  readonly strikes: ReadonlyArray<StrikeView>;
  /** Problems the engine reported: statistics that failed, content the character uses that is not loaded. */
  readonly issues: ReadonlyArray<string>;
}

const ATTRIBUTES: ReadonlyArray<readonly [string, string]> = [
  ['str', 'Strength'],
  ['dex', 'Dexterity'],
  ['con', 'Constitution'],
  ['int', 'Intelligence'],
  ['wis', 'Wisdom'],
  ['cha', 'Charisma'],
];

const ATTRIBUTE_NAMES: ReadonlyMap<string, string> = new Map(ATTRIBUTES);

const SKILLS: ReadonlyArray<string> = [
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
];

const RANK_LETTER: Readonly<Record<string, string>> = {
  untrained: 'U',
  trained: 'T',
  expert: 'E',
  master: 'M',
  legendary: 'L',
};

/** `some-slug` as `Some slug`. */
export function humanise(slug: string): string {
  const words = slug.replaceAll(/[-_]/gu, ' ').trim();

  return words.length === 0 ? slug : words.charAt(0).toUpperCase() + words.slice(1);
}

export function signed(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

/** Every content entry's name by id, for labels that point at an entry. */
export function nameIndex(registry: ContentRegistry): ReadonlyMap<string, string> {
  const names = new Map<string, string>();

  // Variant rules (Automatic Bonus Progression's potency lines) are named in breakdowns too.
  for (const entry of [...registry.ancestries(), ...registry.creatures(), ...registry.statistics(), ...registry.variantRules()]) {
    const { name } = entry.definition as { readonly name?: string };

    if (name !== undefined) {
      names.set(String(entry.id), name);
    }
  }

  for (const pack of registry.packs) {
    for (const entry of pack.otherEntries) {
      names.set(String(entry.id), String(entry.name));
    }
  }

  return names;
}

/** English text for the predicate summaries and engine messages the sheet shows. */
function phraseText(descriptor: MessageDescriptor): string {
  const params = descriptor.params ?? {};
  const not = params['negated'] === 'yes' ? 'not ' : '';
  const slug = String(params['slug'] ?? params['option'] ?? '');
  const short = (option: string): string => humanise(option.split(':').at(-1) ?? option);

  switch (descriptor.key) {
    case 'predicate.summary.action':
      return `${not}using ${humanise(slug)}`;
    case 'predicate.summary.terrain':
      return `${not}in ${humanise(slug).toLowerCase()} terrain`;
    case 'predicate.summary.lighting':
      return `${not}in ${humanise(slug).toLowerCase()} light`;
    case 'predicate.summary.targetTrait':
      return `target is ${not}${humanise(slug).toLowerCase()}`;
    case 'predicate.summary.targetCondition':
      return `target is ${not}${humanise(slug).toLowerCase()}`;
    case 'predicate.summary.targetMark':
      return `target is ${not}marked (${humanise(slug).toLowerCase()})`;
    case 'predicate.summary.initiativeStatistic':
      return `${not}rolling initiative with ${humanise(slug).toLowerCase()}`;
    case 'predicate.summary.option':
      return `${not}${short(String(params['option'] ?? ''))}`;
    case 'predicate.summary.equals':
      return `${short(String(params['option']))} ${not ? '≠' : '='} ${String(params['value'])}`;
    case 'predicate.summary.greater':
      return `${short(String(params['option']))} ${not ? '≤' : '>'} ${String(params['value'])}`;
    case 'predicate.summary.greaterOrEqual':
      return `${short(String(params['option']))} ${not ? '<' : '≥'} ${String(params['value'])}`;
    case 'predicate.summary.less':
      return `${short(String(params['option']))} ${not ? '≥' : '<'} ${String(params['value'])}`;
    case 'predicate.summary.lessOrEqual':
      return `${short(String(params['option']))} ${not ? '>' : '≤'} ${String(params['value'])}`;
    default:
      return messageText(descriptor);
  }
}

/** A message key the app has no wording for yet, shown readably with its parameters rather than dropped. */
export function messageText(descriptor: MessageDescriptor): string {
  const name = descriptor.key.split('.').at(-1) ?? descriptor.key;
  const words = name.replaceAll(/([a-z])([A-Z])/gu, '$1 $2').toLowerCase();
  const params = Object.entries(descriptor.params ?? {})
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(', ');

  return params.length === 0 ? humanise(words) : `${humanise(words)} (${params})`;
}

export function summaryText(summary: PredicateSummary | undefined): string {
  if (summary === undefined) {
    return 'in some situations';
  }

  switch (summary.kind) {
    case 'phrase':
      return phraseText(summary.message);
    case 'authored':
      return String(summary.text);
    case 'all':
      return summary.parts.map((part) => summaryText(part)).join(' and ');
    case 'any':
      return summary.parts.map((part) => summaryText(part)).join(' or ');
    case 'exactly-one':
      return `exactly one of: ${summary.parts.map((part) => summaryText(part)).join(', ')}`;
    case 'all-or-none':
      return `all or none of: ${summary.parts.map((part) => summaryText(part)).join(', ')}`;
  }
}

/** What the view builders read names and ranks from. */
export interface ViewContext {
  readonly names: ReadonlyMap<string, string>;
  readonly inputs: StatisticInputs;
}

export function labelText(label: ModifierLabel, context: Pick<ViewContext, 'names'>): string {
  if ('entry' in label) {
    return context.names.get(String(label.entry)) ?? 'Unknown content entry';
  }

  if ('text' in label) {
    return String(label.text);
  }

  return messageText(label.message);
}

function attributeLabel(slug: string): string {
  return ATTRIBUTE_NAMES.get(slug) ?? humanise(slug);
}

/** A base term in words: `@attr.dex.capped` is "Dexterity (capped by armour)", `@prof.ac` "Proficiency (trained)". */
export function termLabel(formula: string, rank: string | undefined): string {
  const attribute = /^@attr\.([a-z]+)(\.capped)?$/u.exec(formula);

  if (attribute !== null) {
    const name = attribute[1] === 'key' ? 'Key attribute' : attributeLabel(attribute[1] ?? '');

    return attribute[2] === undefined ? name : `${name} (capped by armour)`;
  }

  if (/^@(prof\.|spellcasting\.prof|weapon\.prof)/u.test(formula)) {
    return rank === undefined ? 'Proficiency' : `Proficiency (${rank})`;
  }

  const known: Readonly<Record<string, string>> = {
    '10': 'Base',
    '@level': 'Level',
    '@ancestry.hp': 'Ancestry Hit Points',
    '(@class.hp + @attr.con) * @level': 'Class Hit Points + Constitution, per level',
    '@ancestry.speed': 'Ancestry speed',
    '@spellcasting.attr': 'Spellcasting attribute',
    '@weapon.attr': 'Attribute',
    '@weapon.damage': 'Attribute (damage)',
    '@stat.spell-attack': 'Spell attack modifier',
  };

  return known[formula] ?? formula;
}

function termView(term: BaseTerm, rank: string | undefined): TermView {
  if (term.kind === 'rounding') {
    return { label: 'Rounding', formula: '', value: term.value };
  }

  const value = term.sign === '-' ? -term.value : term.value;

  return { label: termLabel(String(term.formula), rank), formula: `${term.sign} ${term.formula}`, value };
}

function lineNote(line: BreakdownLine): string | undefined {
  switch (line.status.kind) {
    case 'suppressed':
      return line.status.reason === 'stacking' ? 'does not stack with a larger bonus of its type' : line.status.reason;
    case 'inactive':
      return 'its condition does not hold';
    case 'failed':
      return messageText(line.status.error);
    default:
      return undefined;
  }
}

function overrideView(line: OverrideLine, context: ViewContext): OverrideView {
  return {
    label: labelText(line.label, context),
    text: `${line.phase === 'base' ? 'base' : 'total'} ${String(line.mode)} ${String(line.value ?? '?')}: ${line.replaced} → ${line.result}`,
    status: line.status.kind,
  };
}

export interface StatOptions {
  readonly display?: StatDisplay;
  /** The selector whose proficiency rank the sheet shows; the statistic's own by default. */
  readonly rankOf?: string;
  /** The rank shown when the character has none for it (a skill it is untrained in). */
  readonly defaultRank?: string;
}

export function statView(
  key: string,
  label: string,
  result: StatisticResult | undefined,
  context: ViewContext,
  options: StatOptions = {},
): StatView {
  const display = options.display ?? 'modifier';
  const rank = context.inputs.ranks.get((options.rankOf ?? key) as Selector) ?? options.defaultRank;
  const rankView = rank === undefined ? {} : { rank: String(rank) };

  if (result === undefined) {
    return {
      key,
      label,
      display,
      total: undefined,
      base: [],
      lines: [],
      conditional: [],
      overrides: [],
      error: 'Not derived: the content that defines it is not loaded or the character lacks the choice it needs',
      ...rankView,
    };
  }

  if (!result.ok) {
    return {
      key,
      label,
      display,
      total: undefined,
      base: [],
      lines: [],
      conditional: [],
      overrides: [],
      error: messageText(result.error),
      ...rankView,
    };
  }

  const lines: Array<LineView> = [];
  const conditional: Array<ConditionalView> = [];

  for (const line of result.lines) {
    const text = labelText(line.modifier.label, context);
    // A labelled manual adjustment reads "Manual: <label>" wherever it shows.
    const label = isManualLine(line.modifier.origin) ? `Manual: ${text}` : text;
    const base = { label, type: String(line.modifier.type), value: line.value };

    if (line.status.kind === 'conditional') {
      conditional.push({
        ...base,
        when: summaryText(line.status.summary),
        ...(line.status.beatenBy === undefined ? {} : { beaten: true }),
      });
    } else {
      const note = lineNote(line);
      lines.push({ ...base, status: line.status.kind, ...(note === undefined ? {} : { note }) });
    }
  }

  return {
    key,
    label,
    display,
    total: result.total,
    base: result.base.map((term) => termView(term, rank === undefined ? undefined : String(rank))),
    lines,
    conditional,
    overrides: [...result.overrides.map((line) => overrideView(line, context)), ...speedFloorView(result)],
    ...rankView,
  };
}

/** The Speed rules' line, when they held a Speed at 0 (one the character lacks) or at 5 feet (E15). */
function speedFloorView(result: StatisticResult & { readonly ok: true }): ReadonlyArray<OverrideView> {
  const floor = result.speedFloor;

  if (floor === undefined) {
    return [];
  }

  return [
    floor.kind === 'none'
      ? { label: 'No such Speed', text: `modifiers to every Speed don't give one: ${floor.was} → 0`, status: 'applied' }
      : { label: 'Least Speed', text: `a penalty can't reduce a Speed below 5 feet: ${floor.was} → 5`, status: 'applied' },
  ];
}

export function rankLetter(rank: string | undefined): string {
  return rank === undefined ? '' : (RANK_LETTER[rank] ?? rank.charAt(0).toUpperCase());
}

/** The sixteen skills, then every Lore the character is trained in. */
export function skillViews(statistics: ReadonlyMap<Selector, StatisticResult>, context: ViewContext): Array<StatView> {
  const core = SKILLS.map((slug) => statView(`skill:${slug}`, humanise(slug), statistics.get(`skill:${slug}` as Selector), context, {
      defaultRank: 'untrained',
    }),
  );
  const lores = [...context.inputs.ranks.keys()]
    .map(String)
    .filter((key) => key.startsWith('skill:lore:'))
    .toSorted()
    .map((key) => statView(key, `${humanise(key.slice('skill:lore:'.length))} Lore`, statistics.get(key as Selector), context));

  return [...core, ...lores];
}

export function attributeViews(
  statistics: ReadonlyMap<Selector, StatisticResult>,
  context: ViewContext,
): Array<StatView> {
  return ATTRIBUTES.map(([key, label]) =>
    statView(`attribute:${key}`, label, statistics.get(`attribute:${key}` as Selector), context),
  );
}

function damageText(strike: Strike): string | undefined {
  const { damage } = strike;

  if (damage === undefined) {
    return undefined;
  }

  const bonus = damage.bonus?.ok === true ? damage.bonus.total : 0;
  const dice = damage.die === undefined ? `${damage.dice}` : `${damage.dice}${damage.die}`;
  const flat = bonus === 0 ? '' : signed(bonus);

  return `${dice}${flat} ${String(damage.damageType)}`;
}

/** The basic unarmed attack every character has (Player Core, "Unarmed Attacks"), named for itself. */
const FIST_SLUG = 'fist';

/**
 * What the sheet calls a weapon: the label a feature gives its attack ("Claw"), the item's own name for a weapon the
 * character carries, and otherwise the attack itself from its slug ("Fist"). A granted attack's origin is the feature,
 * heritage or ancestry that gives it, never its name: the fist every character has is put down to the ancestry.
 */
export function strikeName(weapon: Strike['weapon'], names: ReadonlyMap<string, string>): string {
  if (weapon.label !== undefined) {
    return String(weapon.label);
  }

  const carried = weapon.origin?.hops.some((hop) => hop.kind === 'inventory') === true;
  const item = carried && weapon.origin !== undefined ? names.get(String(weapon.origin.entry)) : undefined;

  return item ?? humanise(String(weapon.slug));
}

/** The entry whose rules text a Strike's name opens: its item, or the feature giving it; none for the basic fist. */
function strikeEntry(weapon: Strike['weapon'], names: ReadonlyMap<string, string>): string | undefined {
  const entry = weapon.origin?.entry === undefined ? undefined : String(weapon.origin.entry);
  const carried = weapon.origin?.hops.some((hop) => hop.kind === 'inventory') === true;

  if (entry === undefined || !names.has(entry) || (String(weapon.slug) === FIST_SLUG && !carried)) {
    return undefined;
  }

  return entry;
}

export function strikeView(strike: Strike, context: ViewContext): StrikeView {
  const { weapon } = strike;
  const slug = String(weapon.slug);
  const entry = strikeEntry(weapon, context.names);
  const name = strikeName(weapon, context.names);

  return {
    key: slug,
    name,
    ...(entry === undefined ? {} : { entry }),
    traits: weapon.traits.map((trait) => humanise(String(trait))),
    attack: statView(`strike:${slug}`, `${name} attack`, strike.attack, context, { rankOf: `attack:${weapon.category}` }),
    map: [strike.map.second, strike.map.third],
    damageText: damageText(strike),
    damageDice:
      strike.damage === undefined
        ? undefined
        : strike.damage.die === undefined
          ? `${strike.damage.dice}`
          : `${strike.damage.dice}${strike.damage.die}`,
    damageType: strike.damage === undefined ? undefined : String(strike.damage.damageType),
    damageBonus:
      strike.damage === undefined ? undefined : statView(`strike-damage:${slug}`, `${name} damage`, strike.damage.bonus, context),
    notes: strike.notes.map((note) => {
      const { text } = note as { readonly text?: unknown };

      return typeof text === 'string' ? text : 'Note';
    }),
  };
}

/**
 * Every item alteration a weapon could not take, as an issue line naming the element's source, the weapon and the value:
 * "Powerful Fist: an item alteration gives Fist a damage die of 7 faces, which is no die size; it keeps its d4".
 */
export function alterationIssues(weapons: ReadonlyArray<WeaponInputs>, names: ReadonlyMap<string, string>): Array<string> {
  return weapons.flatMap((weapon) => {
    // The slug names the weapon or attack itself (`fist`, `longsword`); its origin may be the feature that grants it.
    const name = weapon.label === undefined ? humanise(String(weapon.slug)) : String(weapon.label);
    const die = weapon.damage?.die === undefined ? 'die' : String(weapon.damage.die);

    return (weapon.alterationProblems ?? []).map((problem) => {
      const source = problem.origin === undefined ? 'An item alteration' : (names.get(String(problem.origin.entry)) ?? 'Unknown source');

      return `${source}: an item alteration gives ${name} a damage die of ${Number(problem.value)} faces, which is no die size; it keeps its ${die}`;
    });
  });
}

/** Every statistic that failed to derive, as an issue line. */
export function failedStatistics(statistics: ReadonlyMap<Selector, StatisticResult>): Array<string> {
  return [...statistics.values()].flatMap((result) =>
    result.ok ? [] : [`${String(result.selector)}: ${messageText(result.error)}`],
  );
}
