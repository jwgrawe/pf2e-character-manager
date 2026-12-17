/** Blocks of the sheet shared by the sheet and play mode: a statistic row with its rank, Strikes, skills. */
import { Badge, Card, Group, Stack, Text } from '@mantine/core';

import { rankLetter, signed } from '../../engine/sheet-view';
import type { SheetView, StatView } from '../../engine/sheet-view';
import { StatNumber } from '../StatNumber';

export function Row({ stat, rank = true }: { readonly stat: StatView; readonly rank?: boolean }) {
  return (
    <Group justify="space-between" wrap="nowrap" gap="xs">
      <Text size="sm">{stat.label}</Text>
      <Group gap={6} wrap="nowrap">
        {rank && stat.rank !== undefined && (
          <Badge size="xs" variant="outline" color={stat.rank === 'untrained' ? 'gray' : 'teal'} title={stat.rank}>
            {rankLetter(stat.rank)}
          </Badge>
        )}
        <StatNumber stat={stat} />
      </Group>
    </Group>
  );
}

export function Strikes({ view }: { readonly view: SheetView }) {
  return (
    <Card withBorder p="sm" data-testid="strikes">
      <Text className="card-title" mb={6}>
        Strikes
      </Text>
      {view.strikes.length === 0 ? (
        <Text size="sm" c="dimmed">
          No Strikes.
        </Text>
      ) : (
        <Stack gap={6}>
          {view.strikes.map((strike) => (
            <Stack key={strike.key} gap={2}>
              <Group justify="space-between" wrap="nowrap">
                <Text size="sm" fw={600}>
                  {strike.name}
                </Text>
                <Group gap={6} wrap="nowrap">
                  <StatNumber stat={strike.attack} />
                  <Text size="xs" c="dimmed" title="Multiple attack penalty">
                    {strike.attack.total === undefined
                      ? ''
                      : `${signed(strike.attack.total + strike.map[0])} / ${signed(strike.attack.total + strike.map[1])}`}
                  </Text>
                </Group>
              </Group>
              <Group justify="space-between" wrap="nowrap">
                <Text size="xs" c="dimmed">
                  {strike.traits.join(', ')}
                </Text>
                <Group gap={4} wrap="nowrap" title={strike.damageText}>
                  <Text size="sm">{strike.damageDice ?? 'no damage'}</Text>
                  {strike.damageBonus !== undefined && <StatNumber stat={strike.damageBonus} />}
                  <Text size="sm">{strike.damageType}</Text>
                </Group>
              </Group>
            </Stack>
          ))}
        </Stack>
      )}
    </Card>
  );
}

export function Skills({ view, compact = false }: { readonly view: SheetView; readonly compact?: boolean }) {
  return (
    <Stack gap={compact ? 0 : 2}>
      {view.skills.map((skill) => (
        <Row key={skill.key} stat={skill} />
      ))}
    </Stack>
  );
}
