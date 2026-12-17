import { Alert, Badge, Button, Card, FileButton, Group, List, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useState } from 'react';

import { useApp } from '../state/app-store';
import { IssuesAlert } from './IssuesAlert';
import { NewCharacterModal } from './NewCharacterModal';

export function CharactersPage() {
  const characters = useApp((state) => state.characters);
  const openSheet = useApp((state) => state.openSheet);
  const importCharacter = useApp((state) => state.importCharacter);
  const busy = useApp((state) => state.busy);
  const [creating, setCreating] = useState(false);
  const [importResult, setImportResult] = useState<{ ok: boolean; text: string; warnings: ReadonlyArray<string> }>();

  const onImport = async (file: File | null): Promise<void> => {
    if (file === null) {
      return;
    }

    try {
      const { warnings } = await importCharacter(await file.text());
      setImportResult({ ok: true, text: `Imported ${file.name} into the library.`, warnings });
    } catch (error) {
      setImportResult({ ok: false, text: `${file.name}: ${error instanceof Error ? error.message : String(error)}`, warnings: [] });
    }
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
          <Button onClick={() => setCreating(true)}>New character</Button>
        </Group>
      </Group>
      <IssuesAlert />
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
        </Alert>
      )}
      {characters.length === 0 ? (
        <Card withBorder p="xl">
          <Stack align="center">
            <Text>No characters in this library yet.</Text>
            <Text size="sm" c="dimmed">
              Create one, or import a character file (the Pioneer character format).
            </Text>
          </Stack>
        </Card>
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
          {characters.map(({ fileName, summary }) => (
            <Card key={summary.id} withBorder shadow="xs" padding="md">
              <Stack gap={6}>
                <Group justify="space-between" wrap="nowrap">
                  <Title order={4} lineClamp={1}>
                    {summary.name}
                  </Title>
                  <Badge variant="light">Level {summary.level}</Badge>
                </Group>
                <Text size="sm">
                  {[summary.ancestry, summary.className].filter((part) => part !== undefined).join(' ') || 'No ancestry or class yet'}
                </Text>
                <Text size="xs" c="dimmed">
                  {[summary.heritage, summary.background].filter((part) => part !== undefined).join(' · ')}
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
      <NewCharacterModal opened={creating} onClose={() => setCreating(false)} />
    </Stack>
  );
}
