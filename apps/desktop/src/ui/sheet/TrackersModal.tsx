/**
 * Tracked resources: anything else the table counts (Stamina, Resolve, an item's charges), each with a maximum and
 * when it comes back. They are kept with the character's play state and counted like any per-day use.
 */
import { ActionIcon, Alert, Button, Group, Modal, NumberInput, Select, Stack, Text, TextInput } from '@mantine/core';
import type { Tracker } from '@pioneer/character/domain';
import { useState } from 'react';

import { useApp } from '../../state/app-store';
import { HELP } from '../help';

interface Row {
  readonly id: string;
  readonly label: string;
  readonly max: number | string;
  readonly resets: string;
}

const RESETS = [
  { value: 'rest', label: 'on Rest' },
  { value: 'day', label: 'at daily preparations' },
  { value: 'session', label: 'each session' },
  { value: 'manual', label: 'by hand' },
];

function slug(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function TrackersModal({ id, trackers, onClose }: { readonly id: string; readonly trackers: ReadonlyArray<Tracker>; readonly onClose: () => void }) {
  const setTrackers = useApp((state) => state.setTrackers);
  const [rows, setRows] = useState<ReadonlyArray<Row>>(trackers.map((tracker) => ({ id: String(tracker.id), label: tracker.label, max: tracker.max, resets: tracker.resets })));
  const [error, setError] = useState<string>();

  const update = (index: number, change: Partial<Row>): void => setRows((current) => current.map((row, at) => (at === index ? { ...row, ...change } : row)));

  const save = async (): Promise<void> => {
    setError(undefined);
    const taken = new Set<string>();
    const out = rows.map((row) => {
      let key = row.id === '' ? slug(row.label) || 'resource' : row.id;

      for (let suffix = 2; taken.has(key); suffix += 1) {
        key = `${slug(row.label).slice(0, 36) || 'resource'}-${suffix}`;
      }

      taken.add(key);

      return { id: key, label: row.label.trim(), max: Number(row.max), resets: row.resets };
    });

    try {
      await setTrackers(id, out as unknown as ReadonlyArray<Tracker>);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <Modal opened onClose={onClose} title="Tracked resources" size="lg" data-testid="trackers-modal">
      <Stack>
        <Text size="sm" c="dimmed">
          {HELP.trackedResources.line} They are kept in the character file and listed under Uses &amp; resources in Play.
        </Text>
        {error !== undefined && <Alert color="red">{error}</Alert>}
        {rows.map((row, index) => (
          <Group key={index} gap="xs" align="flex-end" wrap="nowrap">
            <TextInput size="xs" style={{ flex: 1 }} label="Name" aria-label="Resource name" value={row.label} maxLength={60} onChange={(event) => update(index, { label: event.currentTarget.value })} />
            <NumberInput size="xs" w={80} label="Max" aria-label="Resource maximum" min={1} max={999} allowDecimal={false} value={row.max} onChange={(max) => update(index, { max })} />
            <Select size="xs" w={190} label="Comes back" aria-label="Comes back" data={RESETS} value={row.resets} onChange={(resets) => resets !== null && update(index, { resets })} allowDeselect={false} />
            <ActionIcon variant="subtle" color="red" aria-label={`Remove ${row.label}`} onClick={() => setRows((current) => current.filter((_row, at) => at !== index))}>
              ×
            </ActionIcon>
          </Group>
        ))}
        <Group justify="space-between">
          <Button variant="subtle" size="xs" disabled={rows.length >= 20} onClick={() => setRows((current) => [...current, { id: '', label: '', max: 1, resets: 'day' }])}>
            Add resource
          </Button>
          <Group>
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={rows.some((row) => row.label.trim() === '')}>
              Done
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}
