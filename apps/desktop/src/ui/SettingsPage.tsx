import { Alert, Badge, Button, Card, Checkbox, Group, SegmentedControl, SimpleGrid, Stack, Table, Text, Title, useMantineColorScheme } from '@mantine/core';
import type { MantineColorScheme } from '@mantine/core';
import { useEffect, useState } from 'react';

import { CORE_RULES_PACK } from '../engine/content-index';
import type { PackBundleInfo } from '../engine/content-index';
import { useApp } from '../state/app-store';
import { IssuesAlert } from './IssuesAlert';

function ms(value: number | undefined): string {
  return value === undefined ? '—' : `${Math.round(value)} ms`;
}

function BookGroup({
  title,
  books,
  selected,
  onToggle,
}: {
  readonly title: string;
  readonly books: ReadonlyArray<PackBundleInfo>;
  readonly selected: ReadonlySet<string>;
  readonly onToggle: (id: string) => void;
}) {
  return (
    <Card withBorder>
      <Title order={5} mb="xs">
        {title}
      </Title>
      <Stack gap={4}>
        {books.map((book) => (
          <Checkbox
            key={book.id}
            checked={selected.has(book.id)}
            onChange={() => onToggle(book.id)}
            label={
              <Group gap={6}>
                <span>{book.title}</span>
                <Badge size="xs" variant="light" color={book.license === 'ORC' ? 'teal' : 'gray'}>
                  {book.license}
                </Badge>
                <Text span size="xs" c="dimmed">
                  {(book.bytes / 1e6).toFixed(1)} MB
                </Text>
              </Group>
            }
          />
        ))}
      </Stack>
    </Card>
  );
}

function Diagnostics() {
  const metrics = useApp((state) => state.metrics);
  const storageKind = useApp((state) => state.storageKind);

  return (
    <Card withBorder>
      <Title order={5} mb="xs">
        Diagnostics
      </Title>
      <Table withRowBorders={false} verticalSpacing={2}>
        <Table.Tbody>
          <Table.Tr>
            <Table.Td>Storage</Table.Td>
            <Table.Td>{storageKind}</Table.Td>
          </Table.Tr>
          <Table.Tr>
            <Table.Td>Library ready (content loaded)</Table.Td>
            <Table.Td>{ms(metrics.libraryReadyAt)} after start</Table.Td>
          </Table.Tr>
          <Table.Tr>
            <Table.Td>First sheet painted</Table.Td>
            <Table.Td data-testid="ttfs">{ms(metrics.firstSheetAt)} after start</Table.Td>
          </Table.Tr>
          <Table.Tr>
            <Table.Td>First sheet: request → paint</Table.Td>
            <Table.Td>{ms(metrics.firstSheetRequestMs)}</Table.Td>
          </Table.Tr>
          <Table.Tr>
            <Table.Td>First sheet: derive in worker</Table.Td>
            <Table.Td>{ms(metrics.firstSheet?.deriveMs)}</Table.Td>
          </Table.Tr>
          <Table.Tr>
            <Table.Td>Content at library open: fetch + decode / register</Table.Td>
            <Table.Td>
              {ms(metrics.libraryContent?.fetchMs)} / {ms(metrics.libraryContent?.registerMs)} (
              {metrics.libraryContent?.packs.join(', ') ?? '—'})
            </Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </Table>
    </Card>
  );
}

/** Dark, light or the system's; an app setting kept in this app's storage (not in the library or a character). */
function Appearance() {
  const { colorScheme, setColorScheme } = useMantineColorScheme();

  return (
    <Card withBorder>
      <Group justify="space-between">
        <div>
          <Text fw={600}>Appearance</Text>
          <Text size="sm" c="dimmed">
            Colour scheme for this app on this computer.
          </Text>
        </div>
        <SegmentedControl
          aria-label="Colour scheme"
          data-testid="color-scheme"
          value={colorScheme}
          onChange={(value) => setColorScheme(value as MantineColorScheme)}
          data={[
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
            { value: 'auto', label: 'Follow system' },
          ]}
        />
      </Group>
    </Card>
  );
}

export function SettingsPage() {
  const index = useApp((state) => state.index);
  const settings = useApp((state) => state.settings);
  const library = useApp((state) => state.library);
  const saveBooks = useApp((state) => state.saveBooks);
  const chooseLibrary = useApp((state) => state.chooseLibrary);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(settings.books));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => setSelected(new Set(settings.books)), [settings.books]);

  const books = (index?.packs ?? []).filter((pack) => pack.id !== CORE_RULES_PACK);
  const remaster = books.filter((book) => book.remaster === true);
  const legacy = books.filter((book) => book.remaster === false);
  const other = books.filter((book) => book.remaster === undefined);
  const changed =
    selected.size !== settings.books.length || settings.books.some((book) => !selected.has(book));

  const toggle = (id: string): void => {
    const next = new Set(selected);

    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }

    setSelected(next);
  };

  const save = async (): Promise<void> => {
    setSaving(true);
    setError(undefined);

    try {
      await saveBooks(books.map((book) => book.id).filter((id) => selected.has(id)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack>
      <Title order={2}>Settings</Title>
      <Appearance />
      <Card withBorder>
        <Group justify="space-between">
          <div>
            <Text fw={600}>Library</Text>
            <Text size="sm" ff="monospace">
              {library?.location}
            </Text>
          </div>
          <Button variant="default" onClick={() => void chooseLibrary()}>
            Choose another library…
          </Button>
        </Group>
      </Card>
      <IssuesAlert />
      <Diagnostics />
      <Group justify="space-between">
        <div>
          <Title order={4}>Books</Title>
          <Text size="sm" c="dimmed">
            Enabled books are offered when creating characters. A character that uses content from another book loads
            that book automatically. Books load on demand, so enabling more only costs time when used. Settings are
            saved in the library&apos;s <code>library.json</code>.
          </Text>
        </div>
        <Button onClick={() => void save()} disabled={!changed} loading={saving}>
          Save books
        </Button>
      </Group>
      {error !== undefined && <Alert color="red">{error}</Alert>}
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <BookGroup title={`Remaster (${remaster.length})`} books={remaster} selected={selected} onToggle={toggle} />
        <Stack>
          <BookGroup title={`Legacy, pre-Remaster (${legacy.length})`} books={legacy} selected={selected} onToggle={toggle} />
          {other.length > 0 && <BookGroup title="Other packs" books={other} selected={selected} onToggle={toggle} />}
        </Stack>
      </SimpleGrid>
    </Stack>
  );
}
