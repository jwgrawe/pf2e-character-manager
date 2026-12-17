/**
 * A character's saved versions (`characters/.history/<name>/`), newest first, each with when it was saved and the
 * name and level it had; Restore puts one back. The current file goes into the history first, so a restore can be
 * undone the same way. A version that can no longer be read is shown as such, never hidden.
 */
import { Alert, Badge, Button, Group, Loader, Modal, ScrollArea, Stack, Table, Text } from '@mantine/core';
import { useEffect, useState } from 'react';

import type { CharacterSummary } from '../engine/desktop-engine';
import { useApp } from '../state/app-store';
import { historyDate } from '../storage/storage-adapter';

interface VersionRow {
  readonly version: string;
  readonly saved: Date | undefined;
  readonly name: string | undefined;
  readonly level: number | undefined;
  readonly hasPlay: boolean;
  readonly problem: string | undefined;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** What a kept file says about itself; a file that is not a character file says so. */
function rowOf(version: string, text: string | undefined, error: unknown): VersionRow {
  const saved = historyDate(version);

  if (text === undefined) {
    return { version, saved, name: undefined, level: undefined, hasPlay: false, problem: describe(error) };
  }

  try {
    const file = JSON.parse(text) as { character?: { name?: unknown; level?: unknown; play?: { hp?: { damage?: unknown } } } };
    const character = file.character;

    return {
      version,
      saved,
      name: typeof character?.name === 'string' ? character.name : undefined,
      level: typeof character?.level === 'number' ? character.level : undefined,
      hasPlay: typeof character?.play?.hp?.damage === 'number' && character.play.hp.damage > 0,
      problem: character === undefined ? 'Not a character file' : undefined,
    };
  } catch (caught) {
    return { version, saved, name: undefined, level: undefined, hasPlay: false, problem: `Not JSON: ${describe(caught)}` };
  }
}

export function HistoryModal({ summary, fileName, onClose }: { readonly summary: CharacterSummary; readonly fileName: string; readonly onClose: () => void }) {
  const historyOf = useApp((state) => state.historyOf);
  const readVersion = useApp((state) => state.readVersion);
  const restoreVersion = useApp((state) => state.restoreVersion);
  const unsaved = useApp((state) => state.unsaved[summary.id] === true);
  const [rows, setRows] = useState<ReadonlyArray<VersionRow>>();
  const [error, setError] = useState<string>();
  const [restoring, setRestoring] = useState<string>();
  const [done, setDone] = useState<string>();
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    let live = true;

    void (async () => {
      try {
        const versions = (await historyOf(summary.id)).toReversed();
        const loaded = await Promise.all(
          versions.map(async (version) => {
            try {
              return rowOf(version, await readVersion(summary.id, version), undefined);
            } catch (caught) {
              return rowOf(version, undefined, caught);
            }
          }),
        );

        if (live) {
          setRows(loaded);
        }
      } catch (caught) {
        if (live) {
          setError(describe(caught));
        }
      }
    })();

    return () => {
      live = false;
    };
  }, [generation, historyOf, readVersion, summary.id]);

  const restore = async (row: VersionRow): Promise<void> => {
    setError(undefined);
    setDone(undefined);
    setRestoring(row.version);

    try {
      await restoreVersion(summary.id, row.version);
      setDone(`Restored the version saved ${row.saved?.toLocaleString() ?? row.version}. The file it replaced is now the newest version below.`);
      setGeneration((current) => current + 1);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setRestoring(undefined);
    }
  };

  return (
    <Modal opened onClose={onClose} title={`History of ${summary.name}`} size="lg" data-testid="history-modal">
      <Stack>
        <Text size="sm" c="dimmed">
          Earlier versions of{' '}
          <Text span ff="monospace" size="sm">
            characters/{fileName}
          </Text>
          , kept in{' '}
          <Text span ff="monospace" size="sm">
            characters/.history/
          </Text>{' '}
          (the last ten). Build saves keep one each; play keeps one at most every 15 minutes.
        </Text>
        {unsaved && (
          <Alert color="orange" p="xs">
            The character has build edits that are not saved. Restoring a version replaces them; save them first to keep them in the history.
          </Alert>
        )}
        {error !== undefined && <Alert color="red">{error}</Alert>}
        {done !== undefined && <Alert color="green">{done}</Alert>}
        {rows === undefined && error === undefined && <Loader size="sm" />}
        {rows !== undefined && rows.length === 0 && (
          <Text size="sm" c="dimmed">
            No earlier versions yet: one is kept each time the file is saved over.
          </Text>
        )}
        {rows !== undefined && rows.length > 0 && (
          <ScrollArea.Autosize mah={420}>
            <Table verticalSpacing={4} striped>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Saved</Table.Th>
                  <Table.Th>Character</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((row) => (
                  <Table.Tr key={row.version} data-version={row.version}>
                    <Table.Td>
                      <Text size="sm">{row.saved?.toLocaleString() ?? row.version}</Text>
                    </Table.Td>
                    <Table.Td>
                      {row.problem === undefined ? (
                        <Group gap={6}>
                          <Text size="sm">{row.name ?? 'Unnamed'}</Text>
                          {row.level !== undefined && (
                            <Badge size="xs" variant="light">
                              level {row.level}
                            </Badge>
                          )}
                          {row.hasPlay && (
                            <Badge size="xs" variant="outline" color="red" title="Saved while the character had taken damage">
                              hurt
                            </Badge>
                          )}
                        </Group>
                      ) : (
                        <Text size="sm" c="red">
                          {row.problem}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td ta="right">
                      <Button size="compact-xs" variant="light" disabled={row.problem !== undefined || restoring !== undefined} loading={restoring === row.version} onClick={() => void restore(row)}>
                        Restore
                      </Button>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea.Autosize>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Close
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
