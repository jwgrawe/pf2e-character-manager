import { ActionIcon, Alert, Badge, Button, Card, FileButton, Group, List, Menu, Modal, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { useState } from 'react';

import type { CharacterSummary, EmbeddedPackOffer } from '../engine/desktop-engine';
import { useApp } from '../state/app-store';
import { HistoryModal } from './HistoryModal';
import { IssuesAlert } from './IssuesAlert';
import { NewCharacterModal } from './NewCharacterModal';

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface ImportResult {
  readonly ok: boolean;
  readonly text: string;
  readonly warnings: ReadonlyArray<string>;
  readonly embedded: ReadonlyArray<EmbeddedPackOffer>;
}

/** Homebrew an imported file carries that the library lacks: each can be saved into `homebrew/`. */
function EmbeddedOffers({ offers }: { readonly offers: ReadonlyArray<EmbeddedPackOffer> }) {
  const saveEmbeddedHomebrew = useApp((state) => state.saveEmbeddedHomebrew);
  const [state, setState] = useState<Readonly<Record<string, string>>>({});

  return (
    <Stack gap={4} mt="xs">
      {offers.map((offer) => (
        <Group key={offer.id} gap="xs">
          <Text size="sm">
            The file carries the homebrew pack <b>{offer.title}</b> ({offer.entries} entries).
          </Text>
          {state[offer.id] === undefined ? (
            <Button
              size="compact-xs"
              onClick={() =>
                void saveEmbeddedHomebrew(offer).then(
                  () => setState((current) => ({ ...current, [offer.id]: `Saved as homebrew/${offer.fileName}` })),
                  (error: unknown) => setState((current) => ({ ...current, [offer.id]: `Not saved: ${describe(error)}` })),
                )
              }
            >
              Save to homebrew/{offer.fileName}
            </Button>
          ) : (
            <Text size="xs" c="dimmed">
              {state[offer.id]}
            </Text>
          )}
        </Group>
      ))}
    </Stack>
  );
}

function RenameModal({ summary, onClose }: { readonly summary: CharacterSummary; readonly onClose: () => void }) {
  const renameCharacter = useApp((state) => state.renameCharacter);
  const [name, setName] = useState(summary.name);
  const [error, setError] = useState<string>();

  const submit = async (): Promise<void> => {
    if (name.trim() === '') {
      setError('A name is required.');

      return;
    }

    try {
      await renameCharacter(summary.id, name);
      onClose();
    } catch (caught) {
      setError(describe(caught));
    }
  };

  return (
    <Modal opened onClose={onClose} title={`Rename ${summary.name}`} centered size="sm">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Stack>
          <TextInput label="Name" value={name} onChange={(event) => setName(event.currentTarget.value)} data-autofocus />
          <Text size="xs" c="dimmed">
            The file is renamed to match; its saved versions move with it.
          </Text>
          {error !== undefined && <Alert color="red">{error}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Rename</Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

function DeleteModal({ summary, fileName, onClose }: { readonly summary: CharacterSummary; readonly fileName: string; readonly onClose: () => void }) {
  const deleteCharacter = useApp((state) => state.deleteCharacter);
  const [error, setError] = useState<string>();

  return (
    <Modal opened onClose={onClose} title={`Delete ${summary.name}?`} centered size="sm">
      <Stack>
        <Text size="sm">
          <Text span ff="monospace" size="sm">
            characters/{fileName}
          </Text>{' '}
          is removed from the library. A last copy is kept in <Text span ff="monospace" size="sm">characters/.history/</Text>.
        </Text>
        {error !== undefined && <Alert color="red">{error}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose} data-autofocus>
            Cancel
          </Button>
          <Button
            color="red"
            onClick={() =>
              void deleteCharacter(summary.id).then(onClose, (caught: unknown) => setError(describe(caught)))
            }
          >
            Delete
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

export function CharactersPage() {
  const characters = useApp((state) => state.characters);
  const draft = useApp((state) => state.draft);
  const openSheet = useApp((state) => state.openSheet);
  const openBuild = useApp((state) => state.openBuild);
  const startWizard = useApp((state) => state.startWizard);
  const importCharacter = useApp((state) => state.importCharacter);
  const duplicateCharacter = useApp((state) => state.duplicateCharacter);
  const busy = useApp((state) => state.busy);
  const [random, setRandom] = useState(false);
  const [renaming, setRenaming] = useState<CharacterSummary>();
  const [deleting, setDeleting] = useState<{ summary: CharacterSummary; fileName: string }>();
  const [history, setHistory] = useState<{ summary: CharacterSummary; fileName: string }>();
  const [importResult, setImportResult] = useState<ImportResult>();
  const [error, setError] = useState<string>();

  const onImport = async (file: File | null): Promise<void> => {
    if (file === null) {
      return;
    }

    try {
      const { warnings, embedded } = await importCharacter(await file.text());
      setImportResult({ ok: true, text: `Imported ${file.name} into the library.`, warnings, embedded });
    } catch (caught) {
      setImportResult({ ok: false, text: `${file.name}: ${describe(caught)}`, warnings: [], embedded: [] });
    }
  };

  const run = (task: () => Promise<unknown>): void => {
    setError(undefined);
    void task().catch((caught: unknown) => setError(describe(caught)));
  };

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Characters</Title>
        <Group>
          <FileButton onChange={(file) => void onImport(file)} accept="application/json,.json">
            {(props) => (
              <Button variant="default" {...props} loading={busy === 'Importing character…'}>
                Import character file…
              </Button>
            )}
          </FileButton>
          <Button variant="default" onClick={() => setRandom(true)}>
            Random character…
          </Button>
          <Button onClick={() => run(() => startWizard())} loading={busy === 'Starting a new character…'}>
            {draft === undefined ? 'New character' : 'Continue new character'}
          </Button>
        </Group>
      </Group>
      <IssuesAlert />
      {error !== undefined && (
        <Alert color="red" withCloseButton onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      {importResult !== undefined && (
        <Alert
          color={importResult.ok ? (importResult.warnings.length > 0 ? 'orange' : 'teal') : 'red'}
          withCloseButton
          onClose={() => setImportResult(undefined)}
          title={importResult.ok ? 'Import complete' : 'Import failed'}
        >
          {importResult.text}
          {importResult.warnings.length > 0 && (
            <List size="sm" mt="xs">
              {importResult.warnings.map((warning) => (
                <List.Item key={warning}>{warning}</List.Item>
              ))}
            </List>
          )}
          {importResult.embedded.length > 0 && <EmbeddedOffers offers={importResult.embedded} />}
        </Alert>
      )}
      {characters.length === 0 ? (
        <Card withBorder p="xl">
          <Stack align="center">
            <Text>No characters in this library yet.</Text>
            <Text size="sm" c="dimmed">
              Create one step by step, roll a random one, or import a character file (the Pioneer character format).
            </Text>
          </Stack>
        </Card>
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
          {characters.map(({ fileName, summary }) => (
            <Card key={summary.id} withBorder shadow="xs" padding="md" data-character={summary.name}>
              <Stack gap={6}>
                <Group justify="space-between" wrap="nowrap">
                  <Title order={4} lineClamp={1}>
                    {summary.name}
                  </Title>
                  <Group gap={4} wrap="nowrap">
                    <Badge variant="light">Level {summary.level}</Badge>
                    <Menu position="bottom-end" withinPortal>
                      <Menu.Target>
                        <ActionIcon variant="subtle" aria-label={`Actions for ${summary.name}`}>
                          ⋯
                        </ActionIcon>
                      </Menu.Target>
                      <Menu.Dropdown>
                        <Menu.Item onClick={() => openBuild(summary.id)}>Level up / edit build</Menu.Item>
                        <Menu.Item onClick={() => setRenaming(summary)}>Rename…</Menu.Item>
                        <Menu.Item onClick={() => run(() => duplicateCharacter(summary.id))}>Duplicate</Menu.Item>
                        <Menu.Item onClick={() => setHistory({ summary, fileName })}>History…</Menu.Item>
                        <Menu.Divider />
                        <Menu.Item color="red" onClick={() => setDeleting({ summary, fileName })}>
                          Delete…
                        </Menu.Item>
                      </Menu.Dropdown>
                    </Menu>
                  </Group>
                </Group>
                <Text size="sm">
                  {[summary.ancestry, summary.className].filter((part) => part !== undefined).join(' ') || 'No ancestry or class yet'}
                </Text>
                <Text size="xs" c="dimmed">
                  {[summary.heritage, summary.background].filter((part) => part !== undefined).join(' · ')}
                  {summary.homebrew.length > 0 ? ` · homebrew: ${summary.homebrew.join(', ')}` : ''}
                </Text>
                <Text size="xs" c="dimmed" ff="monospace">
                  characters/{fileName}
                </Text>
                <Button variant="light" mt="xs" onClick={() => openSheet(summary.id)}>
                  Open sheet
                </Button>
              </Stack>
            </Card>
          ))}
        </SimpleGrid>
      )}
      <NewCharacterModal opened={random} onClose={() => setRandom(false)} />
      {renaming !== undefined && <RenameModal summary={renaming} onClose={() => setRenaming(undefined)} />}
      {deleting !== undefined && <DeleteModal summary={deleting.summary} fileName={deleting.fileName} onClose={() => setDeleting(undefined)} />}
      {history !== undefined && <HistoryModal summary={history.summary} fileName={history.fileName} onClose={() => setHistory(undefined)} />}
    </Stack>
  );
}
