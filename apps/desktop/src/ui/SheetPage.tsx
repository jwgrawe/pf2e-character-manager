import { Alert, Card, Center, Grid, Group, List, Loader, Stack, Text, Title } from '@mantine/core';
import { useEffect } from 'react';

import type { SheetResult } from '../engine/desktop-engine';
import type { SheetView } from '../engine/sheet-view';
import { useApp } from '../state/app-store';
import { AbilitiesCard } from './sheet/AbilitiesCard';
import { FeaturesCard } from './sheet/FeaturesCard';
import { InventoryCard } from './sheet/InventoryCard';
import { ModesCard, SpellsCard } from './sheet/PlayCards';
import { NotesView } from './notes/NotesView';
import { PlayMode } from './sheet/PlayMode';
import { SpellcastingCard } from './sheet/Spellcasting';
import { Row, Skills, Strikes } from './sheet/StatBlocks';
import { Vitals } from './sheet/Vitals';

/**
 * The character sheet. With `play`, the inventory, modes and spells cards are shown and edit the character (saved at
 * once); without it (Build's "Sheet" peek) the sheet is read-only.
 */
export function Sheet({
  view,
  result,
  play,
  titled = true,
}: {
  readonly view: SheetView;
  readonly result?: SheetResult;
  readonly play?: { readonly id: string; readonly revision: unknown; readonly onPrepare?: () => void };
  /** Whether to show the name and level (the character header shows them on the sheet page). */
  readonly titled?: boolean;
}) {
  const subtitle = [view.ancestry, view.heritage === undefined ? undefined : `(${view.heritage})`, view.background, view.className]
    .filter((part) => part !== undefined)
    .join(' · ');

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="flex-end">
        {titled ? (
          <div>
            <Title order={2}>{view.name}</Title>
            <Text c="dimmed">
              Level {view.level} · {subtitle}
            </Text>
          </div>
        ) : (
          <Text size="sm" c="dimmed">
            {subtitle}
          </Text>
        )}
        <Text size="xs" c="dimmed">
          Hover or click any number for its breakdown. <span style={{ color: 'var(--mantine-color-orange-text)' }}>◆</span>{' '}
          marks situational modifiers.
        </Text>
      </Group>
      <Vitals view={view} hitPoints={result?.hitPoints} />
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
        <Grid.Col span={{ base: 12, sm: 5, lg: 3 }}>
          <Card withBorder p="sm" data-testid="skills">
            <Text className="card-title" mb={6}>
              Skills
            </Text>
            <Skills view={view} />
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 7, lg: 4 }}>
          <Stack gap="sm">
            <Strikes view={view} {...(play === undefined ? {} : { characterId: play.id })} />
            {view.spellcasting.length > 0 && result === undefined && (
              <Card withBorder p="sm">
                <Text className="card-title" mb={6}>
                  Spellcasting
                </Text>
                {view.spellcasting.map((entry) => (
                  <Stack key={entry.key} gap={0} mb={4}>
                    <Text size="xs" c="dimmed" tt="capitalize">
                      {entry.label} ({entry.tradition})
                    </Text>
                    <Row stat={entry.attack} />
                    <Row stat={entry.dc} />
                  </Stack>
                ))}
              </Card>
            )}
            {play !== undefined && result !== undefined && <ModesCard id={play.id} toggles={result.toggles} />}
            {play !== undefined && result !== undefined && <AbilitiesCard id={play.id} result={result} />}
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 12, lg: 5 }}>
          {result !== undefined && play !== undefined && <SpellcastingCard id={play.id} play={result.play} {...(play.onPrepare === undefined ? {} : { onPrepare: play.onPrepare })} />}
          {result !== undefined && play === undefined && <SpellsCard spells={result.spells} />}
        </Grid.Col>
        {play !== undefined && (
          <Grid.Col span={12}>
            <FeaturesCard id={play.id} revision={play.revision} />
          </Grid.Col>
        )}
        {play !== undefined && result !== undefined && (
          <Grid.Col span={12}>
            <InventoryCard id={play.id} inventory={result.inventory} level={view.level} revision={play.revision} notes={result.extras.entryNotes} />
          </Grid.Col>
        )}
      </Grid>
    </Stack>
  );
}

/** Play mode's tabs (Play, Sheet, Notes) for a character; the header above it switches Build | Play and the tabs. */
export function SheetPage({ id }: { readonly id: string }) {
  const mode = useApp((state) => state.sheetMode);
  const sheet = useApp((state) => state.sheets[id]);
  const openSheet = useApp((state) => state.openSheet);
  const openCharacter = useApp((state) => state.openCharacter);
  const markSheetPainted = useApp((state) => state.markSheetPainted);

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
      {sheet?.result !== undefined && mode === 'play' && <PlayMode id={id} result={sheet.result} />}
      {sheet?.result !== undefined && mode === 'notes' && <NotesView id={id} result={sheet.result} />}
      {sheet?.result !== undefined && mode === 'sheet' && (
        <Sheet view={sheet.result.view} result={sheet.result} play={{ id, revision: sheet.result, onPrepare: () => openCharacter(id, 'build') }} titled={false} />
      )}
    </Stack>
  );
}
