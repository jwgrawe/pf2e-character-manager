import { ActionIcon, Alert, Button, Group, Popover, Stack, Text, Textarea } from '@mantine/core';
import { useEffect, useState } from 'react';

import { useApp } from '../../state/app-store';

/**
 * A note on one thing the character has: a build pick (`slot:<key>`), an inventory line (`item:<id>`), a spell or
 * other entry (`entry:<id>`) or a custom entry (`custom:<id>`). Saved in the character file at once; empty text
 * removes it. `disabled` says why it can't be edited right now.
 */
export function EntryNoteButton({
  characterId,
  noteKey,
  note,
  subject,
  disabled,
}: {
  readonly characterId: string;
  readonly noteKey: string;
  readonly note: string | undefined;
  readonly subject: string;
  readonly disabled?: string | undefined;
}) {
  const setEntryNote = useApp((state) => state.setEntryNote);
  const [opened, setOpened] = useState(false);
  const [text, setText] = useState(note ?? '');
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (!opened) {
      setText(note ?? '');
      setError(undefined);
    }
  }, [note, opened]);

  const save = async (value: string): Promise<void> => {
    setWorking(true);
    setError(undefined);

    try {
      await setEntryNote(characterId, noteKey, value);
      setOpened(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setWorking(false);
    }
  };

  return (
    <Popover opened={opened} onChange={setOpened} width={320} position="bottom-end" withinPortal trapFocus shadow="md">
      <Popover.Target>
        <ActionIcon
          size="sm"
          variant={note === undefined ? 'subtle' : 'light'}
          color={note === undefined ? 'gray' : 'yellow'}
          aria-label={`${note === undefined ? 'Add a note to' : 'Edit the note on'} ${subject}`}
          title={disabled ?? (note === undefined ? `Add a note to ${subject}` : note)}
          disabled={disabled !== undefined}
          onClick={() => setOpened((current) => !current)}
          data-note-key={noteKey}
        >
          ✎
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="xs">
          <Text size="sm" fw={600}>
            Note on {subject}
          </Text>
          <Textarea autosize minRows={3} maxRows={10} value={text} onChange={(event) => setText(event.currentTarget.value)} data-autofocus aria-label={`Note on ${subject}`} />
          {error !== undefined && (
            <Alert color="red" p="xs">
              {error}
            </Alert>
          )}
          <Group justify="space-between">
            {note !== undefined ? (
              <Button size="compact-xs" variant="subtle" color="red" onClick={() => void save('')} disabled={working}>
                Remove note
              </Button>
            ) : (
              <span />
            )}
            <Group gap="xs">
              <Button size="compact-xs" variant="default" onClick={() => setOpened(false)}>
                Cancel
              </Button>
              <Button size="compact-xs" onClick={() => void save(text)} loading={working} disabled={text === (note ?? '')}>
                Save note
              </Button>
            </Group>
          </Group>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
