import type { GrantEntry } from '@pioneer/rules/grants';
import { evaluatePredicate, PredicateFacts, Truth } from '@pioneer/rules/predicate';
import type { NamespaceTable } from '@pioneer/rules/predicate';
import { MartialKind, RuleElementKey } from '@pioneer/rules/rule-elements';
import type { ChoiceValue } from '@pioneer/rules/rule-elements';
import { ContentId, ContentKind, RollOption, Selector } from '@pioneer/rules/sdk';
import type { Predicate, Trait } from '@pioneer/rules/sdk';

import { FAVOURED, TRAINS_WEAPON, UNTHEMED } from './generation-theme';
import type { ThemeWeight, WeaponTheme } from './generation-theme';
import type { ItemEntry } from './inventory-content';
import type { SlotContent } from './slot-offer';

/** A weapon group or base as content names it: `group:sword`, `base:longsword`. */
const WEAPON_NAME = /(?<![\w-])(?:group|base):[a-z-]+/gu;

/** The weapons an entry's rules and prerequisites name, read once per entry as content never changes. */
const READ = new WeakMap<GrantEntry, ReadonlySet<Selector>>();

function namedBy(entry: GrantEntry, predicate: Predicate | undefined): ReadonlySet<Selector> {
  const text = JSON.stringify([entry.rules, predicate]);
  const read = READ.get(entry) ?? new Set(Array.from(text.matchAll(WEAPON_NAME), ([name]) => Selector.parse(name)));
  READ.set(entry, read);

  return read;
}

/** Whether `named` has the group or base of the themed weapon. */
function names(named: ReadonlySet<Selector>, { group, base }: WeaponTheme): boolean {
  return (
    (group !== undefined && named.has(Selector.parse(`group:${group}`))) ||
    (base !== undefined && named.has(Selector.parse(`base:${base}`)))
  );
}

/** Whether `entry` raises the rank of the themed weapon's category (`attack:martial`). */
function trains(entry: GrantEntry, { category }: WeaponTheme): boolean {
  return entry.rules.some((rule) => rule.key === RuleElementKey.Proficiency && rule.selector === `attack:${category}`);
}

/** The themed weapon, and the weapons on sale that fit it, whose traits a `MartialProficiency` may be gated on. */
export type WeaponFit = WeaponTheme & { readonly fitting?: ReadonlyArray<ItemEntry> | undefined };

/** What an `item:` roll option names: a weapon's category, group, base or trait. */
type ItemFact = WeaponTheme['category'] | NonNullable<WeaponTheme['group']> | NonNullable<WeaponTheme['base']> | Trait;

function optionOf(namespace: 'category' | 'group' | 'base' | 'trait', value: ItemFact): RollOption {
  return RollOption.parse(`item:${namespace}:${value}`);
}

/** The roll options of the themed weapon alone, for when no weapon on sale fits it. */
function themeOptions({ category, group, base }: WeaponTheme): ReadonlyArray<RollOption> {
  const options = [optionOf('category', category)];

  if (group !== undefined) {
    options.push(optionOf('group', group));
  }

  if (base !== undefined) {
    options.push(optionOf('base', base));
  }

  return options;
}

/** The roll options of one weapon on sale: its category, group, base and traits. */
function itemOptions(entry: ItemEntry): ReadonlyArray<RollOption> {
  const traits = entry.traits.map((trait) => optionOf('trait', trait));

  if (entry.kind !== ContentKind.Weapon) {
    return traits;
  }

  const { category, group, baseItem } = entry.data;

  return [
    optionOf('category', category),
    ...(group === undefined ? [] : [optionOf('group', group)]),
    ...(baseItem === undefined ? [] : [optionOf('base', baseItem)]),
    ...traits,
  ];
}

/** The facts of each weapon the theme may be armed with, read once per set of weapons as content never changes. */
const FACTS = new WeakMap<ReadonlyArray<ItemEntry>, ReadonlyArray<PredicateFacts>>();

function factsOf({ fitting = [], ...theme }: WeaponFit, namespaces: NamespaceTable): ReadonlyArray<PredicateFacts> {
  const read =
    FACTS.get(fitting) ??
    (fitting.length === 0 ? [themeOptions(theme)] : fitting.map((each) => itemOptions(each))).map(
      (options) => new PredicateFacts(options, namespaces),
    );

  FACTS.set(fitting, read);

  return read;
}

/** Whether a `MartialProficiency` of `entry` covers some weapon the theme may be armed with. */
function trainsByDefinition(entry: GrantEntry, weapon: WeaponFit, namespaces: NamespaceTable): boolean {
  const facts = factsOf(weapon, namespaces);

  return entry.rules.some(
    (rule) =>
      rule.key === RuleElementKey.MartialProficiency &&
      (rule.kind ?? MartialKind.Attack) === MartialKind.Attack &&
      facts.some((each) => evaluatePredicate(rule.definition, each) === Truth.True),
  );
}

/**
 * How much a class, ancestry or feat favours `weapon`: `FAVOURED` when its rules or prerequisites name the weapon's
 * group or base, `TRAINS_WEAPON` when it trains its category or a `MartialProficiency` covers the weapon, and the least when it does neither.
 */
export function weaponAffinity(content: SlotContent, pick: ChoiceValue, weapon: WeaponFit): ThemeWeight {
  const id = ContentId.safeParse(pick);
  const entry = id.success ? content.lookup.entry(id.data) : undefined;

  if (entry === undefined) {
    return UNTHEMED;
  }

  if (names(namedBy(entry, content.feats.feat(entry.id)?.predicate), weapon)) {
    return FAVOURED;
  }

  return trains(entry, weapon) || trainsByDefinition(entry, weapon, content.namespaces) ? TRAINS_WEAPON : UNTHEMED;
}
