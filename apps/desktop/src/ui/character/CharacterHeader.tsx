/**
 * The bar above an open character: its two modes, **Build | Play**, as one large switch (ADR 0017, the owner's
 * decision), with Play's tabs (Play, Sheet, Notes) under it in Play mode; the character's name and campaign profile;
 * a Notes button that opens Notes from either mode; Undo / Redo for the session's changes; whether everything is
 * saved; and the character's menu (open at start-up, rename, move, history).
 */
import { ActionIcon, Alert, Anchor, Badge, Button, Group, Menu, Paper, SegmentedControl, Stack, Tabs, Text, Title, Tooltip } from '@mantine/core';
import { useEffect, useState } from 'react';

import { OPTIONAL_RULES } from '../../engine/profile';
import { useApp } from '../../state/app-store';
import type { CharacterMode, CharacterView, SheetMode } from '../../state/app-store';
import { MoveModal, RenameModal } from '../CharactersPage';
import { HELP } from '../help';
import { HistoryModal } from '../HistoryModal';
import { SaveStatus } from '../SaveStatus';

/** Each mode's label and colour: the colour marks the header and the switch, so it alone says which mode is on. */
const MODES: ReadonlyArray<{ readonly value: CharacterMode; readonly label: string; readonly color: 'grape' | 'teal' }> = [
  { value: 'build', label: 'Build', color: 'grape' },
  { value: 'play', label: 'Play', color: 'teal' },
];

/** Play's tabs, with the help line each shows. */
const TABS: ReadonlyArray<{ readonly value: SheetMode; readonly label: string; readonly help: 'playMode' | 'sheetMode' | 'notesMode' }> = [
  { value: 'play', label: 'Play', help: 'playMode' },
  { value: 'sheet', label: 'Sheet', help: 'sheetMode' },
  { value: 'notes', label: 'Notes', help: 'notesMode' },
];

function isTab(value: string | null): value is SheetMode {
  return TABS.some((tab) => tab.value === value);
}

/** A notebook, for the Notes button. */
function NotesIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z" />
      <path d="M6 3v18M4 7h4M4 12h4M4 17h4M10 8h6M10 12h6" />
    </svg>
  );
}


function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function CharacterHeader({ id, view }: { readonly id: string; readonly view: CharacterView }) {
  const character = useApp((state) => state.characters.find((each) => each.summary.id === id));
  const profiles = useApp((state) => state.settings.profiles);
  const startCharacter = useApp((state) => state.settings.startCharacter);
  const creating = useApp((state) => state.creating === id);
  const log = useApp((state) => state.sheets[id]?.result?.log);
  const required = useApp((state) => state.builds[id]?.view?.required);
  const buildLoaded = useApp((state) => state.builds[id] !== undefined);
  const loadBuild = useApp((state) => state.loadBuild);
  const save = useApp((state) => state.saves[id]);
  const openCharacter = useApp((state) => state.openCharacter);
  const openMode = useApp((state) => state.openMode);
  const navigate = useApp((state) => state.navigate);
  const undo = useApp((state) => state.undo);
  const redo = useApp((state) => state.redo);
  const setStartCharacter = useApp((state) => state.setStartCharacter);
  const [error, setError] = useState<string>();
  const [dialog, setDialog] = useState<'rename' | 'move' | 'history'>();

  // The Build button counts the required choices left (ADR 0018), so Play reads the build too.
  useEffect(() => {
    if (!buildLoaded) {
      void loadBuild(id);
    }
  }, [buildLoaded, id, loadBuild]);

  if (character === undefined) {
    return null;
  }

  const { summary, fileName } = character;
  const profile = profiles.find((each) => each.id === summary.profile);
  const rules = profile === undefined ? [] : OPTIONAL_RULES.filter((rule) => profile.rules[rule.id]);
  const opensAtStart = startCharacter === fileName;
  const mode: CharacterMode = view === 'build' ? 'build' : 'play';
  const current = MODES.find((each) => each.value === mode) ?? MODES[1];
  const help = view === 'build' ? HELP.buildMode : HELP[TABS.find((tab) => tab.value === view)?.help ?? 'playMode'];
  const identity = [summary.ancestry, summary.className].filter((part) => part !== undefined).join(' ') || 'No ancestry or class yet';

  const run = (task: () => Promise<unknown>): void => {
    setError(undefined);
    void task().catch((caught: unknown) => setError(describe(caught)));
  };

  return (
    <Paper
      withBorder
      px="sm"
      pt={8}
      pb={mode === 'play' ? 0 : 8}
      mb="sm"
      className="character-header"
      data-view={view}
      data-mode={mode}
      style={{ borderTop: `4px solid var(--mantine-color-${current?.color ?? 'teal'}-filled)` }}
    >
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
        <Tooltip label="Build: the choices at every level. Play: the character at the table, with its full Sheet and Notes as tabs." multiline w={320} openDelay={600}>
          <SegmentedControl
            size="lg"
            value={mode}
            color={current?.color ?? 'teal'}
            onChange={(value) => openMode(id, value === 'build' ? 'build' : 'play')}
            data={MODES.map((each) => ({
              value: each.value,
              label:
                each.value === 'build' && mode === 'play' && required !== undefined && required > 0 ? (
                  <span data-testid="build-count" data-count={required} title={`${required} required choice${required === 1 ? '' : 's'} left`}>
                    <span>{each.label}</span>
                    <Badge size="sm" circle={required < 10} color="orange" variant="filled" className="mode-count">
                      {required}
                    </Badge>
                  </span>
                ) : (
                  each.label
                ),
            }))}
            aria-label="Build or Play"
            data-testid="character-mode"
            className="mode-control"
          />
        </Tooltip>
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
          <Tooltip label={view === 'notes' ? 'Notes are open' : 'Notes: backstory, session notes, custom entries and manual adjustments'}>
            <ActionIcon
              variant={view === 'notes' ? 'filled' : 'default'}
              color="teal"
              size="lg"
              aria-label="Notes"
              data-testid="open-notes"
              onClick={() => openCharacter(id, 'notes')}
            >
              <NotesIcon />
            </ActionIcon>
          </Tooltip>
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
          {help.line}
        </Text>
      </Group>
      {mode === 'play' && (
        <Tabs value={view} onChange={(value) => isTab(value) && openCharacter(id, value)} color="teal" mt={4} data-testid="play-tabs" className="play-tabs">
          <Tabs.List>
            {TABS.map((tab) => (
              <Tabs.Tab key={tab.value} value={tab.value} fw={600}>
                {tab.label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>
      )}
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
