/** Small presentation helpers the Build mode shares: action glyphs, statuses, attribute names. */
import type { ActionCost, SlotView } from '../../engine/build-view';

/** The glyph for a feat's action or a spell's casting time: ◆ ◆◆ ◆◆◆, ⟲ reaction, ◇ free, ◆–◆◆◆ variable, ⧗ longer. */
export const ACTION_GLYPHS: Readonly<Record<ActionCost, string>> = {
  one: '◆',
  two: '◆◆',
  three: '◆◆◆',
  reaction: '⟲',
  free: '◇',
  variable: '◆…',
  longer: '⧗',
};

export const ACTION_NAMES: Readonly<Record<ActionCost, string>> = {
  one: '1 action',
  two: '2 actions',
  three: '3 actions',
  reaction: 'Reaction',
  free: 'Free action',
  variable: 'Varies',
  longer: 'Longer',
};

export const ATTRIBUTE_SHORT: Readonly<Record<string, string>> = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };

export const ATTRIBUTE_LONG: Readonly<Record<string, string>> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

/** A slot's state as a cell shows it: override wins over invalid, which wins over the rest. */
export type CellState = 'open' | 'filled' | 'planned' | 'plan' | 'invalid' | 'override' | 'hidden';

export function cellState(slot: SlotView): CellState {
  if (slot.override !== undefined) {
    return 'override';
  }

  if (slot.status === 'planned') {
    return slot.selection === undefined ? 'plan' : 'planned';
  }

  return slot.status;
}

/** The mark before a cell: ○ open, ✓ chosen, ◌ planned, ⚠ needs re-selection, ⚑ picked anyway. */
export const CELL_MARKS: Readonly<Record<CellState, string>> = {
  open: '○',
  filled: '✓',
  planned: '◌',
  plan: '◌',
  invalid: '⚠',
  override: '⚑',
  hidden: '·',
};

/** "Level 4 Fighter feat, not chosen": a cell's accessible name. */
export function cellName(slot: SlotView): string {
  const state = cellState(slot);
  const pick = slot.selectionName ?? slot.selection;
  const what =
    state === 'open'
      ? 'not chosen'
      : state === 'plan'
        ? 'not planned'
        : state === 'planned'
          ? `planned: ${pick ?? ''}`
          : state === 'invalid'
            ? `needs re-selection: ${pick ?? ''}`
            : state === 'override'
              ? `picked anyway: ${pick ?? ''}`
              : (pick ?? 'chosen');

  return `Level ${slot.level} ${slot.label}, ${what}`;
}
