/** Blocks of the sheet shared by the sheet and play mode: a statistic row with its rank, Strikes, skills. */
import { Badge, Card, Group, Stack, Text } from '@mantine/core';

import { rankLetter, signed } from '../../engine/sheet-view';
import type { SheetView, StatView } from '../../engine/sheet-view';
import { EntryName } from '../EntryDetail';
import { StatNumber } from '../StatNumber';

/**
 * One statistic as a label / rank / value row in fixed columns (`.stat-row`): the value sits right after the label,
 * and every row lines up the same whatever its label or number.
 */
export function Row({ stat, rank = true }: { readonly stat: StatView; readonly rank?: boolean }) {
  return (
    <div className="stat-row" data-row={stat.key}>
      <Text size="sm" truncate title={stat.label}>
        {stat.label}
      </Text>
      <span className="stat-row-rank">
        {rank && stat.rank !== undefined && (
          <Badge size="xs" variant="outline" color={stat.rank === 'untrained' ? 'gray' : 'teal'} title={stat.rank}>
            {rankLetter(stat.rank)}
          </Badge>
        )}
      </span>
      <span className="stat-row-value">
        <StatNumber stat={stat} />
      </span>
    </div>
  );
}

/** The Strikes; with `characterId`, a weapon's name opens its rules text (ADR 0018). */
export function Strikes({ view, characterId }: { readonly view: SheetView; readonly characterId?: string }) {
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
                {characterId !== undefined && strike.entry !== undefined ? (
                  <EntryName characterId={characterId} contentId={strike.entry} name={strike.name} fw={600} />
                ) : (
                  <Text size="sm" fw={600}>
                    {strike.name}
                  </Text>
                )}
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

/** The skills as compact rows; `columns` lays them out in as many fixed-width columns as fit (Play mode's tab). */
export function Skills({ view, compact = false, columns = false }: { readonly view: SheetView; readonly compact?: boolean; readonly columns?: boolean }) {
  return (
    <div className={`stat-list${compact ? ' compact' : ''}${columns ? ' columns' : ''}`} data-testid="skill-list">
      {view.skills.map((skill) => (
        <Row key={skill.key} stat={skill} />
      ))}
    </div>
  );
}
