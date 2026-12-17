/**
 * The "at the table" view of a character: Hit Points and the death track, defences, conditions with what they do to
 * the sheet, hero and focus points, spell slots by entry and rank, innate spells' daily casts, per-day item and
 * ability uses, and extra tracked resources. Read from the character domain's play state and the maxima the build
 * and content give (the same ones the play service checks edits against). Pure: no I/O, plain serialisable data.
 */
import {
  abilityFrequencies,
  Boundary,
  characterCounted,
  characterDefences,
  characterFocus,
  characterGrants,
  characterInnate,
  characterSpellcasting,
  conditionValued,
  currentHitPoints,
  currentResource,
  heldCount,
  innateUseKey,
  itemActivationsOf,
  itemWands,
  pickedFamiliarAbilityIds,
  preparedReads,
  preparedSlots,
  Resource,
  resourceMaxima,
  slotCountKey,
  spellContent,
  staffSources,
  itemContent,
  trackerUseKey,
} from '@pioneer/character/domain';
import type { CharacterDocument, CountedMaxima, SlotContent, StatisticSources, Tracker } from '@pioneer/character/domain';
import type { Defences } from '@pioneer/rules/engine';
import { SpellPreparation } from '@pioneer/rules/rule-elements';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import type { HitPoints } from '@pioneer/rules/sdk';

import { humanise, labelText, summaryText } from './sheet-view';
import type { SheetView, StatView } from './sheet-view';

/** What a count comes back on, in words. */
const RESETS: Readonly<Record<string, string>> = {
  [Boundary.Round]: 'each round',
  [Boundary.Turn]: 'each turn',
  [Boundary.Rest]: 'on Rest',
  [Boundary.Day]: 'at daily preparations',
  [Boundary.Session]: 'each session',
  [Boundary.PolymorphEffect]: 'when the form ends',
  [Boundary.Manual]: 'by hand',
};

export interface CountView {
  /** The key spends and refunds name (`SpendUse` / `SpendSlot`). */
  readonly key: string;
  readonly held: number;
  readonly max: number;
}

export interface UseView extends CountView {
  readonly label: string;
  /** Where it comes from: a feat or action, an item activation, a wand, an innate spell, a tracker. */
  readonly kind: 'ability' | 'item' | 'wand' | 'innate' | 'tracker';
  readonly resets: string;
}

export interface CastableSpellView {
  /** The spell's content id, for its details. */
  readonly id: string;
  readonly name: string;
  /** The rank it is cast at. */
  readonly rank: number;
  readonly cantrip: boolean;
  /** Set for a prepared slot: the slot key the spell is prepared in. */
  readonly slot?: string;
  /** The count casting it spends (`SpendSlot`): the rank's slots, or its pool's (a wizard's curriculum slot). */
  readonly spend?: string;
  /** An innate spell's daily cast, when it has one (cantrips are at will). */
  readonly use?: CountView;
  /** A prepared slot's spell already cast today (play state `expended`). */
  readonly expended?: boolean;
  /** The rank the spell is printed at, when it is cast heightened above it. */
  readonly baseRank?: number;
  /** What casting it costs in actions (`1`, `2`, `1 to 3`, `reaction`, `10 minutes`). */
  readonly actions?: string;
  /** A staff's spell: the staff and what it costs in charges. */
  readonly staff?: StaffSpellView;
}

/**
 * A spell on a held staff: the staff, the charges it costs a prepared caster, and why it can't be cast. A spontaneous
 * caster may instead spend 1 charge and one of its own slots of the spell's rank or higher (Player Core, Staves): each
 * such slot is in `slotCasts` with what is left of it.
 */
export interface StaffSpellView {
  readonly item: string;
  readonly charges: number;
  readonly problem?: string;
  /** The spontaneous entry's slots that can pay with 1 charge, lowest rank first; absent for a cantrip or a prepared caster. */
  readonly slotCasts?: ReadonlyArray<CountView & { readonly rank: number }>;
}

/** Where a spellcasting block comes from: the class, an archetype's dedication, innate, focus, rituals or a staff. */
export type SpellSourceKind = 'class' | 'archetype' | 'innate' | 'focus' | 'ritual' | 'staff' | 'other';

export interface RankView {
  /** `cantrip` or 1 to 10. */
  readonly rank: string;
  /** The rank's slots, when they are spent (cantrips are not). */
  readonly slots?: CountView;
  /** Slots of the rank kept apart in a pool (a wizard's curriculum slot, a cleric's divine font), by pool. */
  readonly pools?: ReadonlyArray<CountView & { readonly label: string }>;
  readonly spells: ReadonlyArray<CastableSpellView>;
}

export interface CastingEntryView {
  readonly entry: string;
  readonly label: string;
  readonly tradition: string;
  readonly preparation: 'prepared' | 'spontaneous' | 'innate' | 'focus' | 'ritual' | 'staff';
  readonly source: SpellSourceKind;
  /** The spellcasting attribute, for an entry that has one. */
  readonly attribute?: string;
  /** The entry's spell attack and DC, with their breakdowns (the sheet's `spell-attack:<slug>`, `spell-dc:<slug>`). */
  readonly attack?: StatView;
  readonly dc?: StatView;
  /** A prepared entry's spellbook: how many spells it holds, when the player keeps one (ADR 0013). */
  readonly spellbook?: { readonly spells: number };
  /** A staff's charges, when it is the one prepared today. */
  readonly charges?: { readonly held: number; readonly max: number };
  readonly ranks: ReadonlyArray<RankView>;
}

export interface DefenceView {
  readonly type: string;
  readonly value: number | undefined;
  /** Where it comes from (an item, a feat, a condition). */
  readonly source: string;
  /** Set when it applies only in a situation, in words; such a line is not applied to damage. */
  readonly when?: string;
}

export interface ActiveConditionView {
  readonly id: string;
  readonly condition: string;
  readonly name: string;
  readonly value: number | undefined;
  readonly valued: boolean;
  /** What it does to the sheet's numbers as applied: "−2 status: AC, Fortitude, Reflex, …". */
  readonly effects: ReadonlyArray<string>;
}

export interface PlayView {
  readonly hp: { readonly current: number | undefined; readonly max: number | undefined; readonly temp: number; readonly damage: number };
  readonly death: {
    readonly dying: number;
    readonly wounded: number;
    readonly doomed: number;
    readonly dead: boolean;
    /** The dying value that kills: 4 less doomed. */
    readonly deathAt: number;
    /** A recovery check's DC: 10 plus dying. */
    readonly recoveryDc: number;
  };
  readonly defences: {
    readonly immunities: ReadonlyArray<DefenceView>;
    readonly weaknesses: ReadonlyArray<DefenceView>;
    readonly resistances: ReadonlyArray<DefenceView>;
  };
  readonly conditions: ReadonlyArray<ActiveConditionView>;
  /** Every condition the content has, for adding one. */
  readonly conditionOptions: ReadonlyArray<{ readonly id: string; readonly name: string; readonly valued: boolean }>;
  readonly heroPoints: { readonly held: number; readonly max: number };
  readonly focusPoints: { readonly held: number; readonly max: number };
  readonly casting: ReadonlyArray<CastingEntryView>;
  /** Uses of feats, actions, item activations and wands with a frequency. */
  readonly uses: ReadonlyArray<UseView>;
  /** Extra tracked resources, with their definitions. */
  readonly trackers: ReadonlyArray<UseView & { readonly tracker: Tracker }>;
}

/** What the play view reads. */
export interface PlayContext {
  readonly document: CharacterDocument;
  readonly registry: ContentRegistry;
  readonly slots: SlotContent;
  readonly names: ReadonlyMap<string, string>;
  readonly sources: StatisticSources;
  readonly sheet: SheetView;
}

/** The maxima of the character's spell slots and uses, as the play service derives them. */
export function countedOf(document: CharacterDocument, registry: ContentRegistry, slots: SlotContent): CountedMaxima {
  return characterCounted(characterGrants(document, slots), abilityFrequencies(registry), {
    items: document.inventory.items,
    activations: itemActivationsOf(registry),
    wands: itemWands(registry),
    chosen: pickedFamiliarAbilityIds(document, registry),
    trackers: document.play.trackers,
  });
}

function count(document: CharacterDocument, counted: CountedMaxima, key: string, kind: 'slots' | 'uses'): CountView | undefined {
  const maxima = counted[kind] as ReadonlyMap<string, { readonly max: number }>;
  const known = maxima.get(key);

  if (known === undefined) {
    return undefined;
  }

  const spent = document.play.resources[kind] as Readonly<Record<string, number | undefined>>;

  return { key, max: Number(known.max), held: Number(heldCount({ spent: spent as never, maxima: maxima as never, key: key as never })) };
}

function defenceViews(lines: Defences['weaknesses'] | Defences['immunities'], names: ReadonlyMap<string, string>): Array<DefenceView> {
  return lines.flatMap((line): Array<DefenceView> => {
    const { status } = line;

    if (status.kind === 'failed' || status.kind === 'superseded') {
      return [];
    }

    const value = 'value' in line ? (line.value === undefined ? undefined : Number(line.value)) : undefined;
    const when = status.kind === 'conditional' ? summaryText(status.summary) || 'in some situations' : undefined;

    return [{ type: humanise(String(line.type)), value, source: labelText(line.label, { names }), ...(when === undefined ? {} : { when }) }];
  });
}

/** The sheet's numbers a condition's applied lines change, grouped by bonus and value: "−2 status: AC, saves, Perception". */
function conditionEffects(name: string, sheet: SheetView): Array<string> {
  // Each stat with the group it is summed up in when the whole group is changed alike.
  const stats: Array<[StatView, string | undefined]> = [
    [sheet.ac, undefined],
    ...sheet.saves.map((save): [StatView, string] => [save, 'saves']),
    [sheet.perception, undefined],
    ...(sheet.classDc === undefined ? [] : [[sheet.classDc, undefined] as [StatView, undefined]]),
    ...sheet.spellcasting.flatMap((entry): Array<[StatView, string]> => [
      [entry.attack, 'spell attacks and DCs'],
      [entry.dc, 'spell attacks and DCs'],
    ]),
    ...(sheet.speed === undefined ? [] : [[sheet.speed, undefined] as [StatView, undefined]]),
    ...sheet.attributes.map((attribute): [StatView, string] => [attribute, 'attribute checks']),
    ...sheet.skills.map((skill): [StatView, string] => [skill, 'skills']),
    ...sheet.strikes.flatMap((strike): Array<[StatView, string]> => [
      [strike.attack, 'Strikes'],
      ...(strike.damageBonus === undefined ? [] : [[strike.damageBonus, 'Strike damage'] as [StatView, string]]),
    ]),
  ];
  const sizes = new Map<string, number>();

  for (const [, group] of stats) {
    if (group !== undefined) {
      sizes.set(group, (sizes.get(group) ?? 0) + 1);
    }
  }

  const needle = name.toLowerCase();
  const heads = new Map<string, Array<[string, string | undefined]>>();

  for (const [stat, group] of stats) {
    for (const line of stat.lines) {
      if (line.status !== 'applied' || line.value === undefined || line.value === 0 || !line.label.toLowerCase().startsWith(needle)) {
        continue;
      }

      const head = `${line.value > 0 ? '+' : '−'}${Math.abs(line.value)} ${line.type}`;
      const list = heads.get(head) ?? [];

      list.push([stat.label, group]);
      heads.set(head, list);
    }
  }

  return [...heads].map(([head, all]) => {
    const entries = [...new Map(all.map((entry) => [entry[0], entry])).values()];
    const shown: Array<string> = [];
    const counted = new Map<string, number>();

    for (const [, group] of entries) {
      if (group !== undefined) {
        counted.set(group, (counted.get(group) ?? 0) + 1);
      }
    }

    for (const [label, group] of entries) {
      const count = group === undefined ? 0 : (counted.get(group) ?? 0);

      if (group === undefined) {
        shown.push(label);
      } else if (count === sizes.get(group) || (group === 'skills' && count > 3)) {
        // The whole group (or many skills): one word for it, in the place of its first member.
        const word = count === sizes.get(group) ? (group === 'skills' ? 'all skills' : group) : `${count} skills`;

        if (!shown.includes(word)) {
          shown.push(word);
        }
      } else {
        shown.push(label);
      }
    }

    return `${head}: ${[...new Set(shown)].join(', ')}`;
  });
}

const PREPARATIONS = new Set(['prepared', 'spontaneous', 'innate', 'focus']);

/** The play view of a character, over its content. */
export function playView({ document, registry, slots, names, sources, sheet }: PlayContext): PlayView {
  const { play } = document;
  const max = sheet.hp.total;
  const counted = countedOf(document, registry, slots);
  const entries = characterSpellcasting(characterGrants(document, slots));
  const spells = spellContent(registry);
  const focus = characterFocus(entries, spells, document.level);
  const maxima = resourceMaxima(focus.pool);
  const valued = conditionValued(registry);
  const defences = characterDefences(document, sources);

  // Prepared and repertoire spells, by entry and rank.
  const byEntry = new Map<string, Map<string, Array<CastableSpellView>>>();
  const poolsOf = new Map<string, Set<string>>();
  const expendedSlots = new Set((play.expended ?? []).map(String));
  const lookup = slots.lookup;
  const statOf = (key: string): StatView | undefined => sheet.spellcasting.flatMap((entry) => [entry.attack, entry.dc]).find((stat) => stat.key === key);

  for (const slot of preparedSlots(document, preparedReads(document, slots))) {
    const ranks = byEntry.get(String(slot.entry)) ?? new Map<string, Array<CastableSpellView>>();
    const rank = String(slot.rank);
    const list = ranks.get(rank) ?? [];

    if (slot.pool !== undefined && slot.rank !== 'cantrip') {
      const pools = poolsOf.get(`${String(slot.entry)}|${rank}`) ?? new Set<string>();

      pools.add(String(slot.pool.slug));
      poolsOf.set(`${String(slot.entry)}|${rank}`, pools);
    }

    if (slot.pick !== undefined) {
      const spend = slot.rank === 'cantrip' ? undefined : String(slotCountKey(slot.entry, slot.pool?.slug, slot.rank));

      const expended = slot.preparation === 'prepared' && expendedSlots.has(String(slot.key));
      const own = Number(slot.pick.rank);

      list.push({
        id: String(slot.pick.id),
        name: String(slot.pick.name),
        rank: Number(slot.castRank),
        cantrip: slot.rank === 'cantrip',
        ...(slot.preparation === 'prepared' ? { slot: String(slot.key) } : {}),
        ...(spend === undefined ? {} : { spend }),
        ...(expended ? { expended } : {}),
        ...(!slot.pick.cantrip && own < Number(slot.castRank) ? { baseRank: own } : {}),
        ...actionsOf(slot.pick.cast),
      });
    }

    ranks.set(rank, list);
    byEntry.set(String(slot.entry), ranks);
  }

  const casting: Array<CastingEntryView> = [];

  for (const entry of entries) {
    const preparation = String(entry.preparation);

    if (!PREPARATIONS.has(preparation)) {
      continue;
    }

    const slug = String(entry.slug);
    const attack = statOf(`spell-attack:${slug}`);
    const dc = statOf(`spell-dc:${slug}`);
    const book = document.build.spellbooks[entry.slug];
    const base = {
      entry: slug,
      label: humanise(slug),
      tradition: String(entry.tradition),
      preparation: preparation as CastingEntryView['preparation'],
      source: sourceKind(preparation, originEntries(document, entry.origin).map((id) => lookup.entry(id as never))),
      attribute: String(entry.attribute),
      ...(attack === undefined ? {} : { attack }),
      ...(dc === undefined ? {} : { dc }),
      ...(book === undefined ? {} : { spellbook: { spells: book.length } }),
    };

    if (preparation === 'innate') {
      const innate = characterInnate([entry], spells, document.level)[0]?.spells ?? [];
      const ranks = new Map<string, Array<CastableSpellView>>();

      for (const { spell, rank } of innate) {
        const key = spell.cantrip ? 'cantrip' : String(rank);
        const use = spell.cantrip ? undefined : count(document, counted, String(innateUseKey(entry.slug, spell.id, rank)), 'uses');
        const list = ranks.get(key) ?? [];

        list.push({ id: String(spell.id), name: String(spell.name), rank: Number(rank), cantrip: spell.cantrip, ...(use === undefined ? {} : { use }), ...actionsOf(spell.cast) });
        ranks.set(key, list);
      }

      casting.push({ ...base, ranks: [...ranks].map(([rank, list]) => ({ rank, spells: list })) });
      continue;
    }

    if (preparation === 'focus') {
      const own = focus.entries.find((each) => each.entry.slug === entry.slug)?.spells ?? [];
      const cantrips = own.filter((spell) => spell.cantrip);
      const others = own.filter((spell) => !spell.cantrip);
      const toView = (spell: (typeof own)[number]): CastableSpellView => ({ id: String(spell.id), name: String(spell.name), rank: Number(focus.rank), cantrip: spell.cantrip, ...actionsOf(spell.cast) });

      casting.push({
        ...base,
        ranks: [
          ...(cantrips.length > 0 ? [{ rank: 'cantrip', spells: cantrips.map(toView) }] : []),
          ...(others.length > 0 ? [{ rank: String(focus.rank), spells: others.map(toView) }] : []),
        ],
      });
      continue;
    }

    const ranks = byEntry.get(slug) ?? new Map<string, Array<CastableSpellView>>();
    const views: Array<RankView> = [];
    const rankKeys = new Set([...ranks.keys(), ...entry.slots.ranks.map(({ rank }) => String(rank))]);

    for (const rank of [...rankKeys].toSorted((left, right) => (left === 'cantrip' ? -1 : right === 'cantrip' ? 1 : Number(left) - Number(right)))) {
      const slotCount = rank === 'cantrip' ? undefined : count(document, counted, String(slotCountKey(entry.slug, undefined, Number(rank) as never)), 'slots');

      const pools = [...(poolsOf.get(`${slug}|${rank}`) ?? [])].flatMap((pool) => {
        const view = count(document, counted, String(slotCountKey(entry.slug, pool as never, Number(rank) as never)), 'slots');

        return view === undefined ? [] : [{ ...view, label: humanise(pool) }];
      });

      views.push({
        rank,
        ...(slotCount === undefined ? {} : { slots: slotCount }),
        ...(pools.length === 0 ? {} : { pools }),
        spells: ranks.get(rank) ?? [],
      });
    }

    casting.push({ ...base, ranks: views });
  }

  casting.push(...ritualEntries(document, registry, names), ...staffEntries({ document, registry, spells, entries, names, counted }));

  // Uses: feats and actions, item activations, wands. Innate casts and trackers are shown with their own.
  const itemNames = new Map(document.inventory.items.map((item) => [String(item.id), names.get(String(item.item)) ?? humanise(String(item.item))]));
  const uses: Array<UseView> = [];

  for (const [key, known] of counted.uses) {
    const text = String(key);

    if (text.startsWith('innate:') || text.startsWith('tracker:') || text.endsWith(':overcharge')) {
      continue;
    }

    const held = count(document, counted, text, 'uses');

    if (held === undefined) {
      continue;
    }

    const resets = RESETS[known.boundary] ?? known.boundary;

    if (text.startsWith('wand:')) {
      uses.push({ ...held, label: itemNames.get(text.slice('wand:'.length)) ?? 'Wand', kind: 'wand', resets });
    } else if (names.has(text)) {
      uses.push({ ...held, label: names.get(text) ?? text, kind: 'ability', resets });
    } else {
      const [item, ...activation] = text.split(':');
      const name = itemNames.get(item ?? '') ?? 'Item';

      uses.push({ ...held, label: `${name}: ${humanise(activation.join(':'))}`, kind: 'item', resets });
    }
  }

  const trackers = play.trackers.map((tracker) => {
    const key = String(trackerUseKey(tracker.id));
    const held = count(document, counted, key, 'uses') ?? { key, held: tracker.max, max: tracker.max };

    return { ...held, label: tracker.label, kind: 'tracker' as const, resets: RESETS[counted.uses.get(key as never)?.boundary ?? Boundary.Manual] ?? '', tracker };
  });

  const conditions = play.conditions.map((condition): ActiveConditionView => {
    const name = names.get(String(condition.condition)) ?? 'Unknown condition (content not loaded)';

    return {
      id: String(condition.id),
      condition: String(condition.condition),
      name,
      value: condition.value === undefined ? undefined : Number(condition.value),
      valued: valued.get(condition.condition) === true,
      effects: conditionEffects(name, sheet),
    };
  });

  return {
    hp: {
      current: max === undefined ? undefined : Number(currentHitPoints(play.hp, max as HitPoints)),
      max,
      temp: Number(play.hp.temp),
      damage: Number(play.hp.damage),
    },
    death: {
      dying: Number(play.dying),
      wounded: Number(play.wounded),
      doomed: Number(play.doomed),
      dead: play.dead,
      deathAt: 4 - Number(play.doomed),
      recoveryDc: 10 + Number(play.dying),
    },
    defences: {
      immunities: defenceViews(defences.immunities, names),
      weaknesses: defenceViews(defences.weaknesses, names),
      resistances: defenceViews(defences.resistances, names),
    },
    conditions,
    conditionOptions: [...valued]
      .map(([id, isValued]) => ({ id: String(id), name: names.get(String(id)) ?? humanise(String(id)), valued: isValued }))
      .toSorted((left, right) => left.name.localeCompare(right.name)),
    heroPoints: { held: Number(currentResource(play.resources, Resource.HeroPoints, maxima)), max: Number(maxima[Resource.HeroPoints]) },
    focusPoints: { held: Number(currentResource(play.resources, Resource.FocusPoints, maxima)), max: Number(maxima[Resource.FocusPoints]) },
    casting,
    uses,
    trackers,
  };
}

const ACTION_WORDS: Readonly<Record<string, string>> = { one: '1', two: '2', three: '3', free: 'free', reaction: 'reaction', time: 'longer' };

/** The actions casting takes, as the spell row's icon reads them: `1`, `1–3`, `reaction`, `longer`. */
function actionsOf(cast: ReadonlyArray<string>): { readonly actions?: string } {
  const words = cast.map((each) => ACTION_WORDS[each] ?? each);

  if (words.length === 0) {
    return {};
  }

  const counts = words.filter((word) => /^\d$/u.test(word));

  return { actions: counts.length > 1 ? `${counts[0]}–${counts.at(-1)}` : words.join(' or ') };
}

/**
 * The entries an entry's origin passes through: the entry holding its rule element, each entry that granted the next,
 * and each pick a choice made on the way.
 */
function originEntries(
  document: CharacterDocument,
  origin: { readonly entry: unknown; readonly hops: ReadonlyArray<{ readonly kind: string; readonly by?: unknown; readonly slot?: unknown }> },
): Array<string> {
  const choices = document.build.choices as Readonly<Record<string, unknown>>;

  return [
    String(origin.entry),
    ...origin.hops.flatMap((hop) => {
      if (hop.kind === 'grant' && hop.by !== undefined) {
        return [String(hop.by)];
      }

      const picked = hop.kind === 'choice' ? choices[String(hop.slot)] : undefined;

      return picked === undefined ? [] : [String(picked)];
    }),
  ];
}

/**
 * Where an entry comes from, read from the content entries its origin passes through: an archetype's dedication (or any
 * archetype feat) anywhere on the way, else the class (or a class feature), else something else (an ancestry feat, a
 * background); innate and focus entries are their own kind.
 */
function sourceKind(
  preparation: string,
  path: ReadonlyArray<{ readonly kind: string; readonly rollOptions: ReadonlyArray<unknown> } | undefined>,
): SpellSourceKind {
  if (preparation === 'innate' || preparation === 'focus') {
    return preparation;
  }

  const found = path.filter((each) => each !== undefined);

  if (found.some((each) => each.rollOptions.some((option) => String(option) === 'trait:dedication' || String(option) === 'trait:archetype'))) {
    return 'archetype';
  }

  return found.some((each) => ['class', 'classfeature', 'class-feature'].includes(String(each.kind))) ? 'class' : 'other';
}

/** The rituals the character knows, as one block: no slots, each cast by its own checks. */
function ritualEntries(document: CharacterDocument, registry: ContentRegistry, names: ReadonlyMap<string, string>): Array<CastingEntryView> {
  if (document.build.rituals.length === 0) {
    return [];
  }

  const all = new Map(registry.packs.flatMap((pack) => pack.otherEntries).filter((entry) => entry.kind === 'ritual').map((entry) => [String(entry.id), entry]));

  const spells = document.build.rituals.map((id): CastableSpellView => {
    const entry = all.get(String(id));
    const rank = Number((entry?.data as { readonly rank?: number } | undefined)?.rank ?? 1);

    return { id: String(id), name: entry === undefined ? (names.get(String(id)) ?? 'Unknown ritual (content not loaded)') : String(entry.name), rank, cantrip: false, actions: 'longer' };
  });

  const ranks = new Map<string, Array<CastableSpellView>>();

  for (const spell of spells.toSorted((left, right) => left.rank - right.rank || left.name.localeCompare(right.name))) {
    ranks.set(String(spell.rank), [...(ranks.get(String(spell.rank)) ?? []), spell]);
  }

  return [
    {
      entry: 'rituals',
      label: 'Rituals',
      tradition: 'any',
      preparation: 'ritual',
      source: 'ritual',
      ranks: [...ranks].map(([rank, list]) => ({ rank, spells: list })),
    },
  ];
}

/** Each staff the character holds or wears, with its spells and, for the one prepared today, its charges. */
function staffEntries({
  document,
  registry,
  spells,
  entries,
  names,
  counted,
}: {
  readonly document: CharacterDocument;
  readonly registry: ContentRegistry;
  readonly spells: ReturnType<typeof spellContent>;
  readonly entries: ReturnType<typeof characterSpellcasting>;
  readonly names: ReadonlyMap<string, string>;
  readonly counted: CountedMaxima;
}): Array<CastingEntryView> {
  const sources = staffSources({
    inventory: document.inventory.items,
    items: itemContent(registry),
    spells,
    entries,
    charges: document.play.resources.staff,
  });

  return sources.map((source): CastingEntryView => {
    const ranks = new Map<string, Array<CastableSpellView>>();

    for (const each of source.spells) {
      const key = each.spell?.cantrip === true ? 'cantrip' : String(each.rank);
      const problem = each.problem === undefined ? undefined : humanise(String(each.problem));
      // A spontaneous caster's other way to pay: 1 charge and a slot of its own of the spell's rank or higher.
      const { entry } = each;
      const slotCasts =
        entry === undefined || entry.preparation !== SpellPreparation.Spontaneous || key === 'cantrip'
          ? []
          : entry.slots.ranks
              .filter((slot) => Number(slot.rank) >= Number(each.rank))
              .flatMap((slot) => {
                const view = count(document, counted, String(slotCountKey(entry.slug, undefined, slot.rank)), 'slots');

                return view === undefined ? [] : [{ ...view, rank: Number(slot.rank) }];
              });

      ranks.set(key, [
        ...(ranks.get(key) ?? []),
        {
          id: String(each.id),
          name: each.spell === undefined ? (names.get(String(each.id)) ?? 'Unknown spell (content not loaded)') : String(each.spell.name),
          rank: Number(each.rank),
          cantrip: each.spell?.cantrip === true,
          staff: {
            item: String(source.item.id),
            charges: Number(each.charges),
            ...(problem === undefined ? {} : { problem }),
            ...(slotCasts.length === 0 ? {} : { slotCasts }),
          },
          ...actionsOf(each.spell?.cast ?? []),
        },
      ]);
    }

    return {
      entry: `staff:${String(source.item.id)}`,
      label: names.get(String(source.item.item)) ?? 'Staff',
      tradition: [...new Set(source.spells.flatMap((each) => (each.entry === undefined ? [] : [String(each.entry.tradition)])))].join(', ') || '—',
      preparation: 'staff',
      source: 'staff',
      ...(source.charges === undefined ? {} : { charges: { held: Number(source.charges.left), max: Number(source.charges.max) } }),
      ranks: [...ranks].toSorted(([left], [right]) => (left === 'cantrip' ? -1 : right === 'cantrip' ? 1 : Number(left) - Number(right))).map(([rank, list]) => ({ rank, spells: list })),
    };
  });
}
