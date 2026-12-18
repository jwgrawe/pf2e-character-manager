/**
 * One choice of the Build timeline (ADR 0018): a fixed-size cell with its state mark, what it is and the pick, which
 * opens the shared picker. The picks it asks for (a skill under Assurance) sit indented under it.
 */
import { Tooltip, UnstyledButton } from '@mantine/core';
import type { ReactNode } from 'react';

import type { SlotView } from '../../engine/build-view';
import { queueFor, useOpenPicker } from './build-ui';
import { CELL_MARKS, cellName, cellState } from './glyphs';

export function ChoiceCell({
  slot,
  slots,
  children,
  showLabel = true,
}: {
  readonly slot: SlotView;
  /** The level's slots, for the queue the picker moves through. */
  readonly slots: ReadonlyArray<SlotView>;
  /** The cells of the choices this pick asks for. */
  readonly children?: ReactNode;
  readonly showLabel?: boolean;
}) {
  const open = useOpenPicker();
  const state = cellState(slot);
  const pick = slot.selectionName ?? slot.selection;
  const tip =
    state === 'invalid'
      ? `Needs re-selection: ${slot.reason ?? 'the rules no longer allow it'}`
      : state === 'override'
        ? `Picked anyway, past the rules${slot.override?.note === undefined ? '' : `: ${slot.override.note}`}${slot.reason === undefined ? '' : ` (${slot.reason})`}`
        : state === 'planned' || state === 'plan'
          ? `Level ${slot.level} is not reached yet: a plan, checked again when the character gets there`
          : undefined;
  const button = (
    <UnstyledButton
      className="choice-cell"
      data-slot={slot.key}
      data-state={state}
      data-selection={slot.selection}
      data-required={slot.required ? 'true' : undefined}
      aria-label={cellName(slot)}
      onClick={() => open({ slotKey: slot.key, queue: queueFor(slot, slots) })}
    >
      <span className="cell-mark" aria-hidden="true">
        {CELL_MARKS[state]}
      </span>
      <span className="cell-text">
        {showLabel && (
          <span className="cell-label">
            {slot.label}
            {slot.hint === undefined ? '' : ` · ${slot.hint}`}
          </span>
        )}
        <span className={`cell-pick${pick === undefined ? ' empty' : ''}`}>
          {pick ?? (state === 'plan' ? 'Plan…' : slot.required ? 'Choose…' : 'Optional: choose…')}
        </span>
      </span>
      {state === 'override' && (
        <span className="cell-flag" data-testid="override-flag">
          anyway
        </span>
      )}
    </UnstyledButton>
  );

  return (
    <div className="cell-wrap">
      {tip === undefined ? (
        button
      ) : (
        <Tooltip label={tip} multiline w={300} openDelay={300}>
          {button}
        </Tooltip>
      )}
      {children !== undefined && children !== null && <div className="cell-children">{children}</div>}
    </div>
  );
}

/** A cell with the cells of every choice nested under it, recursively. */
export function NestedCell({
  slot,
  slots,
  tree,
  showLabel,
}: {
  readonly slot: SlotView;
  readonly slots: ReadonlyArray<SlotView>;
  readonly tree: ReadonlyMap<string, ReadonlyArray<SlotView>>;
  readonly showLabel?: boolean;
}) {
  const nested = tree.get(slot.key) ?? [];

  return (
    <ChoiceCell slot={slot} slots={slots} {...(showLabel === undefined ? {} : { showLabel })}>
      {nested.length === 0
        ? undefined
        : nested.map((child) => <NestedCell key={child.key} slot={child} slots={slots} tree={tree} />)}
    </ChoiceCell>
  );
}
