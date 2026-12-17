/**
 * Daily preparations: the day's item modes (a slime's daily mode, a weapon's grip) and the spells prepared in each
 * slot, then one edit that refreshes spell slots, Focus Points and per-day uses. Nothing is changed until Prepare.
 */
import { Alert, Button, Group, Loader, Modal, SegmentedControl, Select, Stack, Switch, Text, Title } from '@mantine/core';
import { useEffect, useState } from 'react';

import type { PreparationView } from '../../engine/desktop-engine';
import { useApp } from '../../state/app-store';

interface ModeChoice {
  readonly on: boolean;
  readonly suboption: string | undefined;
}

export function DailyPreparationsModal({ id, onClose }: { readonly id: string; readonly onClose: () => void }) {
  const preparation = useApp((state) => state.preparation);
  const dailyPreparations = useApp((state) => state.dailyPreparations);
  const [view, setView] = useState<PreparationView>();
  const [modes, setModes] = useState<Readonly<Record<string, ModeChoice>>>({});
  const [prepared, setPrepared] = useState<Readonly<Record<string, string>>>({});
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let live = true;

    preparation(id).then(
      (loaded) => {
        if (live) {
          setView(loaded);
          setModes(Object.fromEntries(loaded.modes.map((mode) => [mode.key, { on: mode.on, suboption: mode.suboption }])));
          setPrepared(Object.fromEntries(loaded.prepared.flatMap((slot) => (slot.current === undefined ? [] : [[slot.slot, slot.current]]))));
        }
      },
      (caught: unknown) => {
        if (live) {
          setError(caught instanceof Error ? caught.message : String(caught));
        }
      },
    );

    return () => {
      live = false;
    };
  }, [id, preparation]);

  const prepare = async (): Promise<void> => {
    if (view === undefined) {
      return;
    }

    setWorking(true);
    setError(undefined);

    try {
      const changedModes = view.modes.flatMap((mode) => {
        const choice = modes[mode.key];

        return choice === undefined || (choice.on === mode.on && choice.suboption === mode.suboption)
          ? []
          : [{ toggle: mode.key, on: choice.on, ...(choice.suboption === undefined ? {} : { suboption: choice.suboption }) }];
      });
      const changedSlots = view.prepared.flatMap((slot) => {
        const selection = prepared[slot.slot];

        return selection === undefined || selection === slot.current ? [] : [{ slot: slot.slot, selection }];
      });

      await dailyPreparations(id, { modes: changedModes, prepared: changedSlots });
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setWorking(false);
    }
  };

  const ranks = [...new Set(view?.prepared.map((slot) => `${slot.entry}|${slot.rank}|${slot.pool ?? ''}`) ?? [])];

  return (
    <Modal opened onClose={onClose} title="Daily preparations" size="lg" data-testid="daily-preparations">
      <Stack>
        <Text size="sm" c="dimmed">
          Spell slots, Focus Points and once-a-day uses come back. Choose today&apos;s item modes and prepared spells first.
        </Text>
        {error !== undefined && <Alert color="red">{error}</Alert>}
        {view === undefined && error === undefined && <Loader size="sm" />}
        {view !== undefined && view.modes.length > 0 && (
          <Stack gap="xs">
            <Title order={6}>Item modes</Title>
            {view.modes.map((mode) => {
              const choice = modes[mode.key] ?? { on: mode.on, suboption: mode.suboption };
              const set = (next: ModeChoice): void => setModes((current) => ({ ...current, [mode.key]: next }));

              return (
                <Stack key={mode.key} gap={4} data-mode={mode.label}>
                  <Switch size="xs" label={mode.label} checked={choice.on} onChange={(event) => set({ ...choice, on: event.currentTarget.checked })} />
                  {mode.suboptions.length > 0 && (
                    <SegmentedControl
                      size="xs"
                      fullWidth
                      value={choice.suboption ?? ''}
                      data={mode.suboptions.map((option) => ({ value: option.value, label: option.label }))}
                      onChange={(suboption) => set({ on: true, suboption })}
                      aria-label={`${mode.label} mode`}
                    />
                  )}
                </Stack>
              );
            })}
          </Stack>
        )}
        {view !== undefined && view.prepared.length > 0 && (
          <Stack gap="xs">
            <Title order={6}>Prepared spells</Title>
            {ranks.map((group) => {
              const [entry, rank, pool] = group.split('|');

              return (
                <Stack key={group} gap={4}>
                  <Text size="xs" c="dimmed">
                    {entry} · {rank === 'cantrip' || rank === '0' ? 'cantrips' : `rank ${rank}`}
                    {pool === '' ? '' : ` · ${pool ?? ''} slot`}
                  </Text>
                  {view.prepared
                    .filter((slot) => slot.entry === entry && slot.rank === rank && (slot.pool ?? '') === pool)
                    .map((slot, index) => (
                      <Select
                        key={slot.slot}
                        size="xs"
                        searchable
                        clearable={false}
                        aria-label={`${entry} rank ${rank} slot ${index + 1}`}
                        placeholder="Empty slot"
                        data={slot.options}
                        value={prepared[slot.slot] ?? null}
                        onChange={(value) => value !== null && setPrepared((current) => ({ ...current, [slot.slot]: value }))}
                      />
                    ))}
                </Stack>
              );
            })}
          </Stack>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void prepare()} loading={working} disabled={view === undefined}>
            Prepare
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
