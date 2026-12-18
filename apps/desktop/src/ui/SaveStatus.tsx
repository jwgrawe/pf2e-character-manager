import { Text } from '@mantine/core';

import type { SaveState } from '../state/app-store';

/** A quiet "Saved" / "Saving…" / error line: every change is written as it is made (ADR 0017). */
export function SaveStatus({ state, testId = 'save-status' }: { readonly state: SaveState | undefined; readonly testId?: string }) {
  const status = state?.status ?? 'saved';
  const text = state === undefined || state.status === 'saved' ? 'Saved' : state.status === 'failed' ? `Not saved: ${state.error}` : 'Saving…';

  return (
    <Text
      size="xs"
      c={status === 'failed' ? 'red' : 'dimmed'}
      data-testid={testId}
      data-status={status}
      role="status"
      aria-live="polite"
      title={status === 'saved' ? 'Every change is saved as you make it' : undefined}
      style={{ whiteSpace: 'nowrap' }}
    >
      {status === 'saved' ? '✓ ' : ''}
      {text}
    </Text>
  );
}
