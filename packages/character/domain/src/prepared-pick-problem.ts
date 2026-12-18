import type { ValueOf } from '@pioneer/shared/kernel';

/** Why a stored pick naming a loaded spell isn't on offer in its slot. */
export const PreparedPickProblem = {
  /** An uncommon or rare spell the build lists no access to; with access it would fit. */
  NoAccess: 'noAccess',
  /** A spell of another tradition, too high a rank, a cantrip in a spell slot or a spell in a cantrip slot. */
  Unfit: 'unfit',
  /** In a pool's slot, a spell the pool doesn't take (a divine font's other font). */
  NotInPool: 'notInPool',
  /** In an entry's own slot, a spell that fits but isn't in the spellbook the player keeps for it (ADR 0013). */
  NotInSpellbook: 'notInSpellbook',
  /**
   * In a prepared entry's own cantrip slot, a cantrip an earlier cantrip slot of the entry already holds: a cantrip is
   * cast at will and never expended, so a second slot holding it adds nothing (Player Core, "Cantrips"). Ranked spells
   * may be prepared in several slots.
   */
  AlreadyPrepared: 'alreadyPrepared',
} as const;

export type PreparedPickProblem = ValueOf<typeof PreparedPickProblem>;
