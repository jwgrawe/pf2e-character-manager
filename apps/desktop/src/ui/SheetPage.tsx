import { Alert, Badge, Button, Card, Center, Grid, Group, List, Loader, SegmentedControl, Stack, Text, Title } from '@mantine/core';
import { useEffect, useState } from 'react';

import type { SheetResult } from '../engine/desktop-engine';
import type { SheetView } from '../engine/sheet-view';
import { useApp } from '../state/app-store';
import { AbilitiesCard } from './sheet/AbilitiesCard';
import { InventoryCard } from './sheet/InventoryCard';
import { ModesCard, SpellsCard } from './sheet/PlayCards';
import { NotesView } from './notes/NotesView';
import { PlayMode } from './sheet/PlayMode';
import { SpellcastingCard } from './sheet/Spellcasting';
import { Row, Skills, Strikes } from './sheet/StatBlocks';
import { Vitals } from './sheet/Vitals';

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
    <Stack gap="sm">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>{view.name}</Title>
          <Text c="dimmed">
            Level {view.level} · {subtitle}
          </Text>
        </div>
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
        <Grid.Col span={{ base: 12, sm: 6, lg: 4 }}>
          <Card withBorder p="sm" data-testid="skills">
            <Text className="card-title" mb={6}>
              Skills
            </Text>
            <Skills view={view} />
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, lg: 4 }}>
          <Stack gap="sm">
            <Strikes view={view} />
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
        <Grid.Col span={{ base: 12, sm: 12, lg: 4 }}>
          {result !== undefined && play !== undefined && <SpellcastingCard id={play.id} play={result.play} {...(play.onPrepare === undefined ? {} : { onPrepare: play.onPrepare })} />}
          {result !== undefined && play === undefined && <SpellsCard spells={result.spells} />}
        </Grid.Col>
        {play !== undefined && result !== undefined && (
          <Grid.Col span={12}>
            <InventoryCard id={play.id} inventory={result.inventory} level={view.level} revision={play.revision} notes={result.extras.entryNotes} />
          </Grid.Col>
        )}
      </Grid>
    </Stack>
  );
}

const SHEET_MODE_KEY = 'pf2e-cm.sheet-mode';

type SheetMode = 'sheet' | 'play' | 'notes';

function storedMode(): SheetMode {
  try {
    const stored = globalThis.localStorage?.getItem(SHEET_MODE_KEY);

    return stored === 'play' || stored === 'notes' ? stored : 'sheet';
  } catch {
    return 'sheet';
  }
}

export function SheetPage({ id }: { readonly id: string }) {
  const [mode, setModeState] = useState<SheetMode>(storedMode);
  const setMode = (next: SheetMode): void => {
    setModeState(next);

    try {
      globalThis.localStorage?.setItem(SHEET_MODE_KEY, next);
    } catch {
      // Remembering the mode is a convenience; without storage it starts on the sheet.
    }
  };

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
        <SegmentedControl
          size="xs"
          value={mode}
          onChange={(value) => setMode(value === 'play' || value === 'notes' ? value : 'sheet')}
          data={[
            { value: 'sheet', label: 'Sheet' },
            { value: 'play', label: 'Play' },
            { value: 'notes', label: 'Notes' },
          ]}
          aria-label="Sheet, play mode or notes"
          data-testid="sheet-mode"
        />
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
      {sheet?.result !== undefined && mode === 'play' && <PlayMode id={id} result={sheet.result} />}
      {sheet?.result !== undefined && mode === 'notes' && <NotesView id={id} result={sheet.result} />}
      {sheet?.result !== undefined && mode === 'sheet' && (
        <Sheet view={sheet.result.view} result={sheet.result} play={{ id, revision: sheet.result, onPrepare: () => openBuild(id) }} />
      )}
    </Stack>
  );
}
