/** Pips for held points, slots and uses, and the play edit they run; shared by play mode and the spellcasting blocks. */
import { Group, Text, UnstyledButton } from '@mantine/core';
import type { PlayCommand } from '@pioneer/character/domain';

import type { CountView } from '../../engine/play-view';
import { useApp } from '../../state/app-store';

/** Runs one edit, showing a refusal instead of dropping it. */
export type Run = (label: string, action: () => Promise<unknown>) => Promise<void>;

/** One play edit by command (the engine validates it). */
export function usePlayEdit(id: string, run: Run): (label: string, command: Record<string, unknown>) => Promise<void> {
  const playEdit = useApp((state) => state.playEdit);

  return (label, command) => run(label, () => playEdit(id, command as unknown as PlayCommand));
}

/**
 * A row of pips, filled for what is held. With `onPip`, a pip is a button: a filled one spends, an empty one gives
 * back (so a spontaneous caster can spend a slot of any rank, and a point can be set by hand).
 */
export function Pips({ held, max, label, onPip }: { readonly held: number; readonly max: number; readonly label: string; readonly onPip?: (filled: boolean) => void }) {
  if (max > 10) {
    return (
      <Text size="sm" fw={700} aria-label={`${label}: ${held} of ${max}`} role="group" data-held={held}>
        {held}/{max}
      </Text>
    );
  }

  return (
    <Group gap={3} wrap="nowrap" aria-label={`${label}: ${held} of ${max}`} data-held={held} role="group">
      {Array.from({ length: max }, (_unused, index) => (
        <UnstyledButton
          key={index}
          className={`pip${index < held ? ' held' : ''}`}
          disabled={onPip === undefined}
          aria-label={index < held ? `Spend ${label}` : `Give back ${label}`}
          title={onPip === undefined ? undefined : index < held ? 'Spend one' : 'Give one back'}
          onClick={() => onPip?.(index < held)}
        />
      ))}
    </Group>
  );
}

/** A count's pips; a slot's (or use's) pip spends one when filled and gives one back when empty. */
export function CountPips({ id, count, label, kind, run }: { readonly id: string; readonly count: CountView; readonly label: string; readonly kind: 'slot' | 'use'; readonly run: Run }) {
  const edit = usePlayEdit(id, run);
  const spend = kind === 'slot' ? { field: 'spendSlot', slot: count.key } : { field: 'spendUse', use: count.key };
  const refund = kind === 'slot' ? { field: 'refundSlot', slot: count.key } : { field: 'refundUse', use: count.key };

  return <Pips held={count.held} max={count.max} label={label} onPip={(filled) => void edit(label, filled ? spend : refund)} />;
}

