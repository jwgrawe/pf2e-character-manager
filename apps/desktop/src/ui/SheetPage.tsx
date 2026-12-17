import { Alert, Badge, Button, Card, Center, Grid, Group, List, Loader, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useEffect } from 'react';

import type { SheetResult } from '../engine/desktop-engine';
import { rankLetter, signed } from '../engine/sheet-view';
import type { SheetView, StatView } from '../engine/sheet-view';
import { useApp } from '../state/app-store';
import { InventoryCard } from './sheet/InventoryCard';
import { ModesCard, SpellsCard } from './sheet/PlayCards';
import { StatNumber } from './StatNumber';

function Row({ stat, rank = true }: { readonly stat: StatView; readonly rank?: boolean }) {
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

function BigStat({ stat, caption }: { readonly stat: StatView; readonly caption: string }) {
  return (
    <Stack gap={0} align="center">
      <StatNumber stat={stat} size="1.6rem" />
      <Text size="xs" c="dimmed">
        {caption}
      </Text>
    </Stack>
  );
}

/** Hit Points: current of maximum (the maximum's breakdown on hover), and temporary Hit Points when there are any. */
function HitPoints({ stat, hitPoints }: { readonly stat: StatView; readonly hitPoints: SheetResult['hitPoints'] | undefined }) {
  if (hitPoints?.current === undefined) {
    return <BigStat stat={stat} caption="Hit Points" />;
  }

  return (
    <Stack gap={0} align="center" data-testid="hit-points">
      <Group gap={4} align="baseline" wrap="nowrap">
        <Text fz="1.6rem" fw={700} lh={1}>
          {hitPoints.current}
        </Text>
        <Text c="dimmed">/</Text>
        <StatNumber stat={stat} size="1.15rem" />
      </Group>
      <Text size="xs" c="dimmed">
        Hit Points{hitPoints.temp > 0 ? ` (+${hitPoints.temp} temp)` : ''}
      </Text>
    </Stack>
  );
}

function Strikes({ view }: { readonly view: SheetView }) {
  return (
    <Card withBorder>
      <Title order={5} mb="xs">
        Strikes
      </Title>
      {view.strikes.length === 0 ? (
        <Text size="sm" c="dimmed">
          No Strikes.
        </Text>
      ) : (
        <Stack gap="sm">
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

/**
 * The character sheet. With `play`, the inventory, modes and spells cards are shown and edit the character (saved at
 * once); without it (the wizard's live preview) the sheet is read-only.
 */
export function Sheet({
  view,
  result,
  play,
}: {
  readonly view: SheetView;
  readonly result?: SheetResult;
  readonly play?: { readonly id: string; readonly revision: unknown; readonly onPrepare?: () => void };
}) {
  const subtitle = [view.ancestry, view.heritage === undefined ? undefined : `(${view.heritage})`, view.background, view.className]
    .filter((part) => part !== undefined)
    .join(' · ');

  return (
    <Stack>
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>{view.name}</Title>
          <Text c="dimmed">
            Level {view.level} · {subtitle}
          </Text>
        </div>
        <Text size="xs" c="dimmed">
          Hover or click any number for its breakdown. <span style={{ color: 'var(--mantine-color-orange-7)' }}>◆</span>{' '}
          marks situational modifiers.
        </Text>
      </Group>
      {view.issues.length > 0 && (
        <Alert color="orange" title="The engine reported problems">
          <List size="sm">
            {view.issues.map((issue) => (
              <List.Item key={issue}>{issue}</List.Item>
            ))}
          </List>
        </Alert>
      )}
      <Grid>
        <Grid.Col span={{ base: 12, md: 6, lg: 4 }}>
          <Stack>
            <Card withBorder>
              <Title order={5} mb="xs">
                Attributes
              </Title>
              <SimpleGrid cols={3} spacing="xs">
                {view.attributes.map((attribute) => (
                  <Stack key={attribute.key} gap={0} align="center">
                    <StatNumber stat={attribute} size="1.15rem" />
                    <Text size="xs" c="dimmed" tt="uppercase" title={attribute.label}>
                      {attribute.key.replace('attribute:', '')}
                    </Text>
                  </Stack>
                ))}
              </SimpleGrid>
            </Card>
            <Card withBorder>
              <Title order={5} mb="xs">
                Defences
              </Title>
              <Group justify="space-around" mb="xs">
                <HitPoints stat={view.hp} hitPoints={result?.hitPoints} />
                <BigStat stat={view.ac} caption="Armor Class" />
              </Group>
              {view.saves.map((save) => (
                <Row key={save.key} stat={save} />
              ))}
            </Card>
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 6, lg: 4 }}>
          <Stack>
            <Card withBorder>
              <Title order={5} mb="xs">
                Perception &amp; DCs
              </Title>
              <Row stat={view.perception} />
              {view.classDc !== undefined && <Row stat={view.classDc} />}
              {view.speed !== undefined && <Row stat={view.speed} rank={false} />}
              {view.spellcasting.map((entry) => (
                <Stack key={entry.key} gap={0} mt={6}>
                  <Text size="xs" c="dimmed" tt="capitalize">
                    {entry.label} ({entry.tradition})
                  </Text>
                  <Row stat={entry.attack} />
                  <Row stat={entry.dc} />
                </Stack>
              ))}
            </Card>
            <Strikes view={view} />
            {result !== undefined && <SpellsCard spells={result.spells} {...(play?.onPrepare === undefined ? {} : { onPrepare: play.onPrepare })} />}
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 6, lg: 4 }}>
          <Stack>
            <Card withBorder data-testid="skills">
              <Title order={5} mb="xs">
                Skills
              </Title>
              <Stack gap={2}>
                {view.skills.map((skill) => (
                  <Row key={skill.key} stat={skill} />
                ))}
              </Stack>
            </Card>
            {play !== undefined && result !== undefined && <ModesCard id={play.id} toggles={result.toggles} />}
          </Stack>
        </Grid.Col>
        {play !== undefined && result !== undefined && (
          <Grid.Col span={12}>
            <InventoryCard id={play.id} inventory={result.inventory} level={view.level} revision={play.revision} />
          </Grid.Col>
        )}
      </Grid>
    </Stack>
  );
}

export function SheetPage({ id }: { readonly id: string }) {
  const sheet = useApp((state) => state.sheets[id]);
  const navigate = useApp((state) => state.navigate);
  const openSheet = useApp((state) => state.openSheet);
  const markSheetPainted = useApp((state) => state.markSheetPainted);
  const openBuild = useApp((state) => state.openBuild);
  const unsaved = useApp((state) => state.unsaved[id] === true);

  useEffect(() => {
    if (sheet === undefined) {
      openSheet(id);
    }
  }, [id, sheet, openSheet]);

  useEffect(() => {
    if (sheet?.status === 'ready') {
      // After the browser has painted the sheet.
      requestAnimationFrame(() => setTimeout(() => markSheetPainted(id), 0));
    }
  }, [id, sheet?.status, markSheetPainted]);

  return (
    <Stack>
      <Group>
        <Button variant="subtle" size="xs" onClick={() => navigate({ name: 'characters' })}>
          ← Characters
        </Button>
        <Button variant="light" size="xs" onClick={() => openBuild(id)} title="Choices at every level, and levelling up">
          Level up / edit build
        </Button>
        {unsaved && (
          <Badge color="orange" variant="light" title="The build page has edits not yet saved">
            unsaved build edits
          </Badge>
        )}
      </Group>
      {(sheet === undefined || sheet.status === 'loading') && (
        <Center mih={200}>
          <Loader />
        </Center>
      )}
      {sheet?.status === 'failed' && (
        <Alert color="red" title="The sheet could not be computed">
          {sheet.error}
        </Alert>
      )}
      {sheet?.result !== undefined && (
        <Sheet view={sheet.result.view} result={sheet.result} play={{ id, revision: sheet.result, onPrepare: () => openBuild(id) }} />
      )}
    </Stack>
  );
}
