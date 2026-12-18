import { Badge, Button, Card, Group, SegmentedControl, Stack, Table, Text, Title, useMantineColorScheme } from '@mantine/core';
import type { MantineColorScheme } from '@mantine/core';

import { useApp } from '../state/app-store';
import { HelpLine } from './help';
import { IssuesAlert } from './IssuesAlert';
import { UpdatesSection } from './UpdatesSection';

function ms(value: number | undefined): string {
  return value === undefined ? '—' : `${Math.round(value)} ms`;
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
            Colour scheme for this app on this computer (applied and kept at once).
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

/** Books, homebrew and optional rules are per campaign profile now (ADR 0012); this card points there. */
function Profiles() {
  const settings = useApp((state) => state.settings);
  const navigate = useApp((state) => state.navigate);
  const fallback = settings.profiles.find((profile) => profile.id === settings.defaultProfile);

  return (
    <Card withBorder>
      <Group justify="space-between">
        <div>
          <Text fw={600}>Books, homebrew and optional rules</Text>
          <Text size="sm" c="dimmed">
            These are chosen per campaign profile. This library has {settings.profiles.length} campaign profile
            {settings.profiles.length === 1 ? '' : 's'}; new characters go to{' '}
            <Badge size="sm" variant="light">
              {fallback?.name ?? settings.defaultProfile}
            </Badge>
            . Saved in the library&apos;s <code>library.json</code>.
          </Text>
        </div>
        <Button variant="default" onClick={() => navigate({ name: 'profiles' })}>
          Campaign profiles…
        </Button>
      </Group>
    </Card>
  );
}

export function SettingsPage() {
  const library = useApp((state) => state.library);
  const chooseLibrary = useApp((state) => state.chooseLibrary);

  return (
    <Stack>
      <Title order={2}>Settings</Title>
      <Appearance />
      <UpdatesSection />
      <Card withBorder>
        <Group justify="space-between">
          <div>
            <Text fw={600}>Library</Text>
            <Text size="sm" ff="monospace">
              {library?.location}
            </Text>
            <HelpLine help="storage" />
            <Text size="xs" c="dimmed">
              Every change is saved as you make it; there is no Save button anywhere.
            </Text>
          </div>
          <Button variant="default" onClick={() => void chooseLibrary()}>
            Choose another library…
          </Button>
        </Group>
      </Card>
      <Profiles />
      <IssuesAlert />
      <Diagnostics />
    </Stack>
  );
}
