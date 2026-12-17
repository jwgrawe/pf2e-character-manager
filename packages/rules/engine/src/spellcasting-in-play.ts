import { Truth } from '@pioneer/rules/predicate';
import type { PredicateFacts } from '@pioneer/rules/predicate';
import {
  FOCUS_POOL_MAX,
  FocusPoints,
  RuleElementKey,
  SLOT_COUNT_MAX,
  SlotCount,
  SlotRank,
  SpellPreparation,
} from '@pioneer/rules/rule-elements';
import type { GrantedSpell, RuleSlug, SpellSlotsElement } from '@pioneer/rules/rule-elements';
import { SPELL_RANK_MAX, SpellRank } from '@pioneer/rules/sdk';
import type { ContentId, Origin, Slug } from '@pioneer/rules/sdk';

import type { ModifierInputs, RuleInPlay } from './rule-in-play';
import { truthOf } from './rule-value';
import type { SpellcastingInputs } from './source-inputs';
import { gatherSpells, listedSpells } from './spellcasting-gathered';
import type { Gathered } from './spellcasting-gathered';
import type { DeityRepertoire } from './spellcasting-granted-spells';

/** How many slots an entry or pool has of one rank. */
export interface RankSlots {
  readonly rank: SpellRank;
  readonly count: SlotCount;
}

/** Cantrips and spell slots by rank, lowest rank first; ranks with none are left out. */
export interface SpellSlots {
  /** Absent when there are none. */
  readonly cantrips?: SlotCount;
  readonly ranks: ReadonlyArray<RankSlots>;
}

/** Slots kept apart from an entry's own, because only some spells go in them: a divine font, a curriculum. */
export interface SlotPool extends SpellSlots {
  readonly pool: RuleSlug;
  /** The entry whose `SpellSlots` element first added to the pool, and how it got on the character. */
  readonly origin: Origin;
  /** The spells its slots take, from the `PoolSpells` elements in play for it, each once in the order they name them. */
  readonly spells: ReadonlyArray<ContentId>;
}

/** An entry's slots: its own, from its class's table or the feats that grant them, and its other pools. */
interface EntrySlots {
  readonly slots: SpellSlots;
  /** In pool order. */
  readonly pools: ReadonlyArray<SlotPool>;
}

/** Whether a `SignatureSpells` element in play names the entry (ADR-0047). */
interface EntrySignatures {
  readonly signatures: boolean;
  /** Whether it names every repertoire spell a signature spell, with no slot to pick them in. */
  readonly everySignature: boolean;
}

/** The focus spells the `FocusSpells` elements in play give a focus entry, each once in the order they name them; none
 * for any other entry (ADR-0050). */
interface EntryFocusSpells {
  readonly focusSpells: ReadonlyArray<ContentId>;
  /** The Focus Points the `FocusPool` elements in play add to the pool beyond its spells, at most 3; none for another entry. */
  readonly focusPool: FocusPoints;
}

/** The spells the `RepertoireSpells` elements in play give a spontaneous entry, each once; none for another (ADR-0062). */
/** The spells the `InnateSpells` elements in play give an innate entry, each rank and spell once; none for another (ADR-0067). */
interface EntryInnateSpells {
  readonly innateSpells: ReadonlyArray<GrantedSpell>;
}

interface EntryGrantedSpells {
  readonly grantedSpells: ReadonlyArray<GrantedSpell>;
}

/** The repertoire spells the `RepertoireCount` elements in play add to a spontaneous entry, by rank; none for another (ADR-0063). */
interface EntryRepertoireCounts {
  readonly repertoireCounts: ReadonlyArray<RankSlots>;
}

/** The deity spells the `RepertoireDeitySpells` elements in play let a spontaneous entry add; none for another (ADR-0063). */
interface EntryDeityRepertoire {
  readonly deityRepertoire: ReadonlyArray<DeityRepertoire>;
}

/** An entry as its `SpellcastingEntry` element gives it, before its slots are counted. */
export interface EntryInPlay extends SpellcastingInputs {
  readonly preparation: SpellPreparation;
  /** The entry whose `SpellcastingEntry` element gave it, and how that entry got on the character. */
  readonly origin: Origin;
}

/**
 * A spellcasting entry on the character: what its spell attack and DC read, how it casts, why it is there, and its
 * slots.
 */
export interface SpellcastingInPlay
  extends
    EntryInPlay,
    EntrySlots,
    EntrySignatures,
    EntryFocusSpells,
    EntryGrantedSpells,
    EntryInnateSpells,
    EntryRepertoireCounts,
    EntryDeityRepertoire {
  /** Whether a `DeitySpells` element in play adds the character's deity's spells to its list (ADR-0048). */
  readonly deitySpells: boolean;
  /**
   * The spells the `ListSpells` elements in play add to a prepared or spontaneous entry's list, whatever their tradition
   * or rarity, each once (F1); none for an innate or focus entry.
   */
  readonly listedSpells: ReadonlyArray<ContentId>;
}

/** `items` in the code-unit order of their slugs, so a result never depends on the host's locale. */
function bySlug<Item>(items: ReadonlyArray<Item>, slugOf: (item: Item) => Slug): ReadonlyArray<Item> {
  return items.toSorted((left, right) => {
    const [leftSlug, rightSlug] = [slugOf(left), slugOf(right)];

    if (leftSlug === rightSlug) {
      return 0;
    }

    return leftSlug < rightSlug ? -1 : 1;
  });
}

/** A rank a count is kept under once `highest` is resolved: cantrips, or 1 to 10. */
type CountedRank = SpellRank | typeof SlotRank.Cantrip;

/** Counts by rank as the elements add them up, each clamped to `SLOT_COUNT_MAX`. */
type Tally = Map<CountedRank, SlotCount>;

function add(tally: Tally, rank: CountedRank, value: SlotCount): void {
  const total = (tally.get(rank) ?? 0) + value;
  tally.set(rank, SlotCount.parse(Math.min(total, SLOT_COUNT_MAX)));
}

function slotsOf(tally: Tally): SpellSlots {
  const cantrips = tally.get(SlotRank.Cantrip);

  const ranks = [...tally]
    .flatMap(([rank, count]): Array<RankSlots> => (rank === SlotRank.Cantrip ? [] : [{ rank, count }]))
    .toSorted((left, right) => left.rank - right.rank);

  return cantrips === undefined ? { ranks } : { cantrips, ranks };
}

/**
 * The highest rank of the entry's own slots that abilities giving more slots can use: 10th-rank slots never count
 * (Player Core: "you can't use 10th-rank slots with abilities that give you more spell slots").
 */
function highestRank(tally: Tally): SpellRank | undefined {
  const ranks = [...tally.keys()]
    .filter((rank): rank is SpellRank => rank !== SlotRank.Cantrip)
    .filter((rank) => rank < SPELL_RANK_MAX);

  return ranks.length === 0 ? undefined : SpellRank.parse(Math.max(...ranks));
}

export interface PlacedSlots {
  readonly element: SpellSlotsElement;
  readonly origin: Origin;
}

interface PoolTally {
  readonly origin: Origin;
  readonly tally: Tally;
}

/** The entry's own slots of a fixed rank and its cantrips, counted before `highest` is known. */
function fixedOwnSlots(placed: ReadonlyArray<PlacedSlots>): Tally {
  const own: Tally = new Map();

  for (const { element } of placed) {
    if (element.pool === undefined && element.rank !== SlotRank.Highest) {
      add(own, element.rank, element.value);
    }
  }

  return own;
}

/** The spells each of an entry's pools takes, by pool. */
type PoolSpells = ReadonlyMap<RuleSlug, ReadonlyArray<ContentId>>;

const NO_POOL_SPELLS: PoolSpells = new Map();

/**
 * An entry's own slots and pools from the `SpellSlots` elements that name it, each pool with the spells `poolSpells`
 * gives it. Counts add up per pool and rank; `highest` is the highest rank below 10th its own fixed slots reach, so it
 * is read once those are counted, and adds nothing to an entry with none.
 */
function entrySlots(placed: ReadonlyArray<PlacedSlots>, poolSpells: PoolSpells): EntrySlots {
  const own = fixedOwnSlots(placed);
  const highest = highestRank(own);
  const pools = new Map<RuleSlug, PoolTally>();

  for (const { element, origin } of placed) {
    const rank = element.rank === SlotRank.Highest ? highest : element.rank;

    if (rank !== undefined && element.pool !== undefined) {
      const pool = pools.get(element.pool) ?? { origin, tally: new Map() };
      add(pool.tally, rank, element.value);
      pools.set(element.pool, pool);
    } else if (highest !== undefined && element.pool === undefined && element.rank === SlotRank.Highest) {
      add(own, highest, element.value);
    }
  }

  return {
    slots: slotsOf(own),
    pools: bySlug(
      [...pools].map(([pool, { origin, tally }]): SlotPool =>
        Object.assign(slotsOf(tally), { pool, origin, spells: poolSpells.get(pool) ?? [] }),
      ),
      ({ pool }) => pool,
    ),
  };
}

function holds(rule: RuleInPlay, facts: PredicateFacts): boolean {
  return truthOf(rule.element.predicate, facts) === Truth.True;
}

/** What `spellcastingInPlay` has gathered before it reads any rule. */
function nothingGathered(): Gathered {
  return {
    entries: new Map(),
    slots: new Map(),
    poolSpells: new Map(),
    deitySpells: new Set(),
    listSpells: [],
    signatures: new Set(),
    everySignature: new Set(),
    focusSpells: new Map(),
    focusPool: new Map(),
    innateSpells: new Map(),
    grantedSpells: new Map(),
    repertoireCounts: new Map(),
    deityRepertoire: new Map(),
  };
}

/**
 * Adds what one rule in play gives, if it holds: an entry the first time its slug holds, slots, pool spells, the
 * entries deity or signature spells name, or focus spells.
 */
function gather(gathered: Gathered, rule: RuleInPlay, facts: PredicateFacts): void {
  const { element, origin } = rule;

  if (!holds(rule, facts)) {
    return;
  }

  if (element.key === RuleElementKey.SpellcastingEntry && !gathered.entries.has(element.slug)) {
    const { slug, tradition, attribute, preparation } = element;
    gathered.entries.set(slug, { slug, tradition, attribute, preparation, origin });
  }

  if (element.key === RuleElementKey.SpellSlots) {
    gathered.slots.set(element.entry, [...(gathered.slots.get(element.entry) ?? []), { element, origin }]);
  }

  gatherSpells(gathered, element);
}

/** The Focus Points the `FocusPool` elements in play add to a focus entry's pool, at most 3; none for any other entry. */
function pointsAdded(gathered: ReadonlyMap<Slug, number>, entry: EntryInPlay): FocusPoints {
  const added = entry.preparation === SpellPreparation.Focus ? (gathered.get(entry.slug) ?? 0) : 0;

  return FocusPoints.parse(Math.min(added, FOCUS_POOL_MAX));
}

/**
 * The spellcasting entries the `SpellcastingEntry` elements in play give (ADR-0040): one per slug, from the first
 * element with that slug whose predicate holds, in slug order. One that depends on the situation gives none on the
 * sheet. Each is a source `StatisticInputs.spellcasting` derives a spell attack and DC for, with the slots the
 * `SpellSlots` elements in play give it (ADR-0041) and the spells the `PoolSpells` elements in play give its pools
 * (ADR-0045), and whether a `DeitySpells` element in play adds the deity's spells to its list (ADR-0048). A spontaneous
 * entry a `SignatureSpells` element in play names has signature spells (ADR-0047); a prepared or innate one never does.
 * A focus entry has the spells the `FocusSpells` elements in play name it (ADR-0050); any other entry has none. A spontaneous entry's repertoire spells are those of its `RepertoireSpells` elements (ADR-0062).
 * An innate entry has the spells the `InnateSpells` elements in play name it (ADR-0067). A prepared or spontaneous
 * entry lists the spells the `ListSpells` elements in play add to it or its tradition (F1).
 */
export function spellcastingInPlay({ rules, facts }: ModifierInputs): ReadonlyArray<SpellcastingInPlay> {
  const gathered = nothingGathered();

  for (const rule of rules) {
    gather(gathered, rule, facts);
  }

  const {
    entries,
    slots,
    poolSpells,
    deitySpells,
    listSpells,
    signatures,
    everySignature,
    focusSpells,
    focusPool,
    innateSpells,
    grantedSpells,
    repertoireCounts,
    deityRepertoire,
  } = gathered;

  return bySlug(
    [...entries.values()].map((entry): SpellcastingInPlay => {
      const spontaneous = entry.preparation === SpellPreparation.Spontaneous;
      const counted = entrySlots(slots.get(entry.slug) ?? [], poolSpells.get(entry.slug) ?? NO_POOL_SPELLS);
      const focus = entry.preparation === SpellPreparation.Focus ? (focusSpells.get(entry.slug) ?? []) : [];
      const listing = spontaneous || entry.preparation === SpellPreparation.Prepared;

      return Object.assign(counted, entry, {
        deitySpells: deitySpells.has(entry.slug),
        listedSpells: listing ? listedSpells(listSpells, entry) : [],
        signatures: spontaneous && signatures.has(entry.slug),
        everySignature: spontaneous && everySignature.has(entry.slug),
        focusSpells: focus,
        focusPool: pointsAdded(focusPool, entry),
        innateSpells: entry.preparation === SpellPreparation.Innate ? (innateSpells.get(entry.slug) ?? []) : [],
        grantedSpells: spontaneous ? (grantedSpells.get(entry.slug) ?? []) : [],
        repertoireCounts: spontaneous ? (repertoireCounts.get(entry.slug) ?? []) : [],
        deityRepertoire: spontaneous ? (deityRepertoire.get(entry.slug) ?? []) : [],
      });
    }),
    ({ slug }) => slug,
  );
}
