/**
 * The bar above every view of an open character (Build, Sheet, Play, Notes): which view is shown and a one-click
 * switch between them, the character's name and campaign profile, Undo / Redo for the session's changes, whether
 * everything is saved, and the character's menu (open at start-up, rename, move, history).
 */
import { ActionIcon, Alert, Anchor, Badge, Button, Group, Menu, Paper, SegmentedControl, Stack, Text, Title, Tooltip } from '@mantine/core';
import { useState } from 'react';

import { OPTIONAL_RULES } from '../../engine/profile';
import { useApp } from '../../state/app-store';
import type { CharacterView } from '../../state/app-store';
import { MoveModal, RenameModal } from '../CharactersPage';
import { HELP } from '../help';
import { HistoryModal } from '../HistoryModal';
import { SaveStatus } from '../SaveStatus';

/** Each view's label, colour and help key: Build and Play are the two modes, Sheet and Notes views beside them. */
interface ViewInfo {
  readonly value: CharacterView;
  readonly label: string;
  readonly color: 'grape' | 'blue' | 'teal' | 'yellow';
  readonly help: 'buildMode' | 'sheetMode' | 'playMode' | 'notesMode';
}

const PLAY: ViewInfo = { value: 'play', label: 'Play', color: 'teal', help: 'playMode' };

const VIEWS: ReadonlyArray<ViewInfo> = [
  { value: 'build', label: 'Build', color: 'grape', help: 'buildMode' },
  { value: 'sheet', label: 'Sheet', color: 'blue', help: 'sheetMode' },
  PLAY,
  { value: 'notes', label: 'Notes', color: 'yellow', help: 'notesMode' },
];


function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function CharacterHeader({ id, view }: { readonly id: string; readonly view: CharacterView }) {
  const character = useApp((state) => state.characters.find((each) => each.summary.id === id));
  const profiles = useApp((state) => state.settings.profiles);
  const startCharacter = useApp((state) => state.settings.startCharacter);
  const creating = useApp((state) => state.creating === id);
  const log = useApp((state) => state.sheets[id]?.result?.log);
  const save = useApp((state) => state.saves[id]);
  const openCharacter = useApp((state) => state.openCharacter);
  const navigate = useApp((state) => state.navigate);
  const undo = useApp((state) => state.undo);
  const redo = useApp((state) => state.redo);
  const setStartCharacter = useApp((state) => state.setStartCharacter);
  const [error, setError] = useState<string>();
  const [dialog, setDialog] = useState<'rename' | 'move' | 'history'>();

  if (character === undefined) {
    return null;
  }

  const { summary, fileName } = character;
  const profile = profiles.find((each) => each.id === summary.profile);
  const rules = profile === undefined ? [] : OPTIONAL_RULES.filter((rule) => profile.rules[rule.id]);
  const opensAtStart = startCharacter === fileName;
  const current = VIEWS.find((each) => each.value === view) ?? PLAY;
  const identity = [summary.ancestry, summary.className].filter((part) => part !== undefined).join(' ') || 'No ancestry or class yet';

  const run = (task: () => Promise<unknown>): void => {
    setError(undefined);
    void task().catch((caught: unknown) => setError(describe(caught)));
  };

  return (
    <Paper withBorder px="sm" py={8} mb="sm" className="character-header" data-view={view} style={{ borderTop: `4px solid var(--mantine-color-${current.color}-filled)` }}>
      <Group justify="space-between" wrap="nowrap" align="center" gap="sm">
        <Group gap="xs" wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
          <Button variant="subtle" size="compact-sm" px={6} onClick={() => navigate({ name: 'characters' })}>
            ← Characters
          </Button>
          <Stack gap={0} style={{ minWidth: 0 }}>
            <Title order={2} lineClamp={1} data-testid="character-name" lh={1.15}>
              {summary.name}
            </Title>
            <Text c="dimmed" size="sm" truncate data-testid="character-level">
              Level {summary.level} · {identity}
            </Text>
          </Stack>
        </Group>
        <SegmentedControl
          size="md"
          value={view}
          color={current.color}
          onChange={(value) => openCharacter(id, VIEWS.find((each) => each.value === value)?.value ?? 'play')}
          data={VIEWS.map((each) => ({ value: each.value, label: each.label }))}
          aria-label="Build, sheet, play or notes"
          data-testid="sheet-mode"
          className="mode-control"
        />
        <Group gap="xs" wrap="nowrap" justify="flex-end" style={{ flex: 1 }}>
          <Group gap={4} wrap="nowrap">
            <Button
              size="compact-sm"
              variant="default"
              disabled={log?.canUndo !== true}
              onClick={() => run(() => undo(id))}
              title={log?.undo === undefined ? HELP.undo.line : `Undo: ${log.undo}`}
            >
              Undo
            </Button>
            <Button
              size="compact-sm"
              variant="default"
              disabled={log?.canRedo !== true}
              onClick={() => run(() => redo(id))}
              title={log?.redo === undefined ? HELP.undo.line : `Redo: ${log.redo}`}
            >
              Redo
            </Button>
          </Group>
          <SaveStatus state={save} />
          <Menu position="bottom-end" withinPortal>
            <Menu.Target>
              <ActionIcon variant="subtle" size="lg" aria-label={`More for ${summary.name}`}>
                ⋯
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item onClick={() => run(() => setStartCharacter(id, !opensAtStart))} leftSection={opensAtStart ? '✓' : ' '} data-testid="toggle-start-character">
                Open this character when the app starts
              </Menu.Item>
              <Menu.Divider />
              <Menu.Item onClick={() => setDialog('rename')}>Rename…</Menu.Item>
              <Menu.Item onClick={() => setDialog('move')} disabled={creating}>
                Move to another campaign profile…
              </Menu.Item>
              <Menu.Item onClick={() => setDialog('history')}>History…</Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
      </Group>
      <Group justify="space-between" wrap="nowrap" mt={4} gap="sm">
        <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
          <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
            Campaign profile
          </Text>
          <Anchor
            size="xs"
            fw={600}
            onClick={() => navigate({ name: 'profiles', id: summary.profile })}
            {...(profile === undefined ? { c: 'red' } : {})}
            data-testid="header-profile"
            title="Books, homebrew and optional rules this character is built with: open the campaign profile"
            style={{ whiteSpace: 'nowrap' }}
          >
            {profile?.name ?? `not found: ${summary.profile}`}
          </Anchor>
          {rules.map((rule) => (
            <Tooltip key={rule.id} label={rule.summary} multiline w={280}>
              <Badge size="xs" variant="light" color="grape">
                {rule.name}
              </Badge>
            </Tooltip>
          ))}
          {opensAtStart && (
            <Tooltip label={HELP.startCharacter.line} multiline w={280}>
              <Badge size="xs" variant="outline" color="gray" data-testid="opens-at-start">
                Opens at start-up
              </Badge>
            </Tooltip>
          )}
        </Group>
        <Text size="xs" c="dimmed" ta="right" truncate data-testid="mode-help">
          {HELP[current.help].line}
        </Text>
      </Group>
      {error !== undefined && (
        <Alert color="red" p="xs" mt={6} withCloseButton onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      {dialog === 'rename' && <RenameModal summary={summary} onClose={() => setDialog(undefined)} />}
      {dialog === 'move' && <MoveModal summary={summary} onClose={() => setDialog(undefined)} />}
      {dialog === 'history' && <HistoryModal summary={summary} fileName={fileName} onClose={() => setDialog(undefined)} />}
    </Paper>
  );
}
