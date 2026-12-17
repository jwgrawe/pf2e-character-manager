import type { SpellcastingInPlay } from '@pioneer/rules/engine';
import { SpellPreparation } from '@pioneer/rules/rule-elements';
import { SpellRank, STAFF_CANTRIP } from '@pioneer/rules/sdk';
import type { Charges, ContentId, StaffRank } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';

import type { InventoryItem } from './inventory';
import type { ItemContent } from './inventory-content';
import { CarryState } from './item-carry';
import type { ResourceCount } from './resource-count';
import type { SpellContent, SpellOption } from './spell-content';
import { chargesHeld } from './staff-charges';
import type { StaffCharges } from './staff-charges';
import { staffSpells } from './staff-items';
import type { StaffSpell } from './staff-items';

/** Why a spell a staff holds can't be cast by the holder. */
export const StaffSpellProblem = {
  /** None of the holder's spellcasting entries has the spell on its list, or the spell's content is not loaded. */
  NotOnList: 'not-on-list',
  /** An entry has the spell on its list, but casts no spell of its rank. */
  RankTooHigh: 'rank-too-high',
} as const;

export type StaffSpellProblem = ValueOf<typeof StaffSpellProblem>;

/** A spell a staff holds as its holder sees it: the rank it is listed under, its cost, and whether the holder can cast it. */
export interface StaffSourceSpell {
  readonly id: ContentId;
  /** The spell's content; undefined when it is not loaded. */
  readonly spell: SpellOption | undefined;
  readonly rank: StaffRank;
  readonly charges: Charges;
  /** The entry whose tradition lists the spell and casts its rank; undefined when the holder can't cast it. */
  readonly entry: SpellcastingInPlay | undefined;
  /** Why the holder can't cast it, or undefined when they can. */
  readonly problem: StaffSpellProblem | undefined;
}

/** The charges a prepared staff holds. */
export interface StaffSourceCharges {
  readonly left: ResourceCount;
  readonly max: ResourceCount;
}

/** A staff the character holds as a spell source: its spells by rank and the charges it has left. */
export interface StaffSource {
  readonly item: InventoryItem;
  readonly spells: ReadonlyArray<StaffSourceSpell>;
  /** The charges of the staff prepared for the day; undefined for a staff that is not the prepared one. */
  readonly charges: StaffSourceCharges | undefined;
}

/** The highest rank an entry casts: the ranks of its own slots and of its pools; undefined when it casts none. */
function highestRankOf(entry: SpellcastingInPlay): SpellRank | undefined {
  const ranks = [
    ...entry.slots.ranks.map(({ rank }) => rank),
    ...entry.pools.flatMap(({ ranks: pooled }) => pooled.map(({ rank }) => rank)),
  ];

  return ranks.length === 0 ? undefined : SpellRank.parse(Math.max(...ranks));
}

/** Whether `entry` can cast a spell listed at `rank`: a cantrip needs the list only, a ranked spell a slot of its rank. */
function castsRank(entry: SpellcastingInPlay, rank: StaffRank): boolean {
  if (rank === STAFF_CANTRIP) {
    return true;
  }

  const highest = highestRankOf(entry);

  return highest !== undefined && highest >= rank;
}

/** Why no entry casts the spell: none lists it, or those that do cast no spell of its rank. */
function problemOf(
  entry: SpellcastingInPlay | undefined,
  listing: ReadonlyArray<SpellcastingInPlay>,
): StaffSpellProblem | undefined {
  if (entry !== undefined) {
    return undefined;
  }

  return listing.length === 0 ? StaffSpellProblem.NotOnList : StaffSpellProblem.RankTooHigh;
}

/** A spell an item holds as the holder sees it: its content, the entry that casts it, and why none does. */
export interface CastingEntry {
  readonly spell: SpellOption | undefined;
  readonly entry: SpellcastingInPlay | undefined;
  readonly problem: StaffSpellProblem | undefined;
}

/** The spell an item holds, the rank it is listed at, and the content and entries that say who can cast it. */
export interface CastingQuery {
  readonly id: ContentId;
  readonly rank: StaffRank;
  readonly content: SpellContent;
  readonly entries: ReadonlyArray<SpellcastingInPlay>;
}

/**
 * The entry among `entries` that casts spell `id` listed at `rank`: one whose tradition lists the spell (or whose list a
 * `ListSpells` element added it to) and that casts
 * spells of the rank, or why none does. Focus entries have no spell list and are left out by the callers.
 */
export function castingEntry({ id, rank, content, entries }: CastingQuery): CastingEntry {
  const spell = content.anySpell(id);
  const listing =
    spell === undefined
      ? []
      : entries.filter(
          ({ tradition, listedSpells = [] }) => spell.traditions.includes(tradition) || listedSpells.includes(spell.id),
        );
  const entry = listing.find((each) => castsRank(each, rank));

  return { spell, entry, problem: problemOf(entry, listing) };
}

function sourceSpell(
  { spell: id, rank, charges }: StaffSpell,
  content: SpellContent,
  entries: ReadonlyArray<SpellcastingInPlay>,
): StaffSourceSpell {
  return { id, rank, charges, ...castingEntry({ id, rank, content, entries }) };
}

/** What the staves are read from: the inventory and its content, the spells, the spellcasting entries and the charges. */
export interface StaffSourceInputs {
  readonly inventory: ReadonlyArray<InventoryItem>;
  readonly items: ItemContent;
  readonly spells: SpellContent;
  readonly entries: ReadonlyArray<SpellcastingInPlay>;
  readonly charges: StaffCharges;
}

/**
 * The staves the character holds as spell sources (play-and-campaigns.md, "Staves and charged items"): each worn or
 * held staff with its spells by rank, what each costs, and whether the holder can cast it. A staff that is stowed or
 * dropped is no source. A spell is castable when a spellcasting entry's tradition lists it and the entry casts spells of
 * its rank, a cantrip needing the list only; focus entries have no spell list to cast from and are left out. The
 * charges are the prepared staff's, and undefined for any other.
 */
export function staffSources({
  inventory,
  items,
  spells,
  entries,
  charges,
}: StaffSourceInputs): ReadonlyArray<StaffSource> {
  const casters = entries.filter(({ preparation }) => preparation !== SpellPreparation.Focus);

  return inventory.flatMap((item): Array<StaffSource> => {
    if (item.carry.state !== CarryState.Worn && item.carry.state !== CarryState.Held) {
      return [];
    }

    const held = staffSpells(item, items);
    const prepared = charges[item.id];

    return held === undefined
      ? []
      : [
          {
            item,
            spells: held.map((each) => sourceSpell(each, spells, casters)),
            charges: prepared === undefined ? undefined : { left: chargesHeld(charges, item.id), max: prepared.max },
          },
        ];
  });
}
