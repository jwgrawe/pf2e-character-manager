import { Badge, Card, Group, ScrollArea, Stack, Text, UnstyledButton } from '@mantine/core';
import { useEffect, useRef } from 'react';

import type { LevelChip, LevelSummary } from '../../engine/build-view';

const STATE_TEXT: Readonly<Record<LevelSummary['state'], string>> = {
  done: 'All chosen',
  open: 'Choices open',
  invalid: 'Needs re-selection',
  planned: 'Not reached yet',
  empty: 'Nothing to choose',
};

const STATE_COLOR: Readonly<Record<LevelSummary['state'], string>> = {
  done: 'teal',
  open: 'orange',
  invalid: 'red',
  planned: 'gray',
  empty: 'gray',
};

/** A chip's state: invalid wins over open, open over planned. */
function chipState(chip: LevelChip): 'invalid' | 'open' | 'planned' | 'done' {
  if (chip.invalid > 0) {
    return 'invalid';
  }

  if (chip.open > 0) {
    return 'open';
  }

  return chip.planned > 0 && chip.filled < chip.total ? 'planned' : 'done';
}

function Chip({ chip, reached }: { readonly chip: LevelChip; readonly reached: boolean }) {
  const state = chipState(chip);
  const count = chip.total > 1 ? ` ${chip.filled}/${chip.total}` : '';
  const mark = state === 'invalid' ? '!' : state === 'done' && chip.filled > 0 ? '✓' : '○';
  const color = state === 'invalid' ? 'red' : state === 'open' && reached ? 'orange' : state === 'done' && chip.filled > 0 ? 'teal' : 'gray';
  const picks = chip.picks.length > 0 ? `: ${chip.picks.join(', ')}` : '';

  return (
    <Badge
      size="xs"
      radius="sm"
      color={color}
      variant={state === 'done' && chip.filled > 0 ? 'light' : 'outline'}
      title={`${chip.label}${picks}${state === 'invalid' ? ' (needs re-selection)' : state === 'open' ? ' (not chosen yet)' : ''}`}
      data-chip-state={state}
      style={{ textTransform: 'none' }}
    >
      {mark} {chip.label}
      {count}
    </Badge>
  );
}

/**
 * The build's levels 1–20 at a glance: each level's choices by kind (boosts, feats by type, skill increases, class
 * choices, spells) as chips that read filled, open or invalid, and the class features gained there. The character's
 * level is marked; levels above it are a plan. Clicking a level opens its choices for editing.
 */
export function LevelTimeline({
  timeline,
  shown,
  onSelect,
  hidden,
}: {
  readonly timeline: ReadonlyArray<LevelSummary>;
  readonly shown: number;
  readonly onSelect: (level: number) => void;
  readonly hidden: number;
}) {
  const active = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' });
  }, [shown]);

  return (
    <Card withBorder p={4} w={300} style={{ flexShrink: 0 }} data-testid="level-timeline">
      <ScrollArea.Autosize mah="calc(100vh - 260px)" type="auto">
        <Stack gap={2}>
          {timeline.map((level) => {
            const reached = level.state !== 'planned';

            return (
              <UnstyledButton
                key={level.level}
                ref={level.level === shown ? active : undefined}
                className={`slot-row timeline-row${level.level === shown ? ' active' : ''}${level.current ? ' current' : ''}`}
                onClick={() => onSelect(level.level)}
                data-level={level.level}
                data-state={level.state}
                aria-current={level.level === shown ? 'true' : undefined}
                aria-label={`Level ${level.level}: ${STATE_TEXT[level.state]}`}
              >
                <Group justify="space-between" wrap="nowrap" gap={4}>
                  <Group gap={6} wrap="nowrap">
                    <Text size="sm" fw={level.current ? 700 : 500} c={reached ? 'inherit' : 'dimmed'}>
                      Level {level.level}
                    </Text>
                    {level.current && (
                      <Badge size="xs" variant="filled" color="blue">
                        current
                      </Badge>
                    )}
                  </Group>
                  <Badge size="xs" variant={level.state === 'done' ? 'light' : 'outline'} color={STATE_COLOR[level.state]}>
                    {level.state === 'done' ? '✓' : STATE_TEXT[level.state]}
                  </Badge>
                </Group>
                {level.chips.length > 0 && (
                  <Group gap={3} mt={3}>
                    {level.chips.map((chip) => (
                      <Chip key={chip.label} chip={chip} reached={reached} />
                    ))}
                  </Group>
                )}
                {level.features.length > 0 && (
                  <Text size="xs" c="dimmed" mt={2} lineClamp={2} title={level.features.join(', ')}>
                    {level.features.join(' · ')}
                  </Text>
                )}
              </UnstyledButton>
            );
          })}
          {hidden > 0 && (
            <Text size="xs" c="dimmed" p={4}>
              {hidden} kept pick{hidden === 1 ? '' : 's'} for slots the character no longer has
            </Text>
          )}
        </Stack>
      </ScrollArea.Autosize>
    </Card>
  );
}
