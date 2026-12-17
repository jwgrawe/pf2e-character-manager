import { Alert, Anchor, Badge, Button, Card, Code, Group, List, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useState } from 'react';

import type { HomebrewPackStatus, HomebrewProblemView } from '../engine/homebrew-sources';
import { useApp } from '../state/app-store';

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** A problem as file › entry › path: message. */
function Problem({ problem }: { readonly problem: HomebrewProblemView }) {
  const where = [problem.file, problem.entry, problem.path].filter((part) => part !== undefined && part !== '');

  return (
    <List.Item>
      <Text span size="sm" ff="monospace" fw={600}>
        {where.join(' › ')}
      </Text>
      <Text span size="sm">
        : {problem.message}
      </Text>
    </List.Item>
  );
}

function PackCard({ status }: { readonly status: HomebrewPackStatus }) {
  const kinds = Object.entries(status.kinds)
    .map(([kind, count]) => `${count} ${kind}`)
    .join(', ');

  return (
    <Card withBorder data-pack={status.id ?? status.location}>
      <Group justify="space-between" wrap="nowrap" mb={4}>
        <Title order={5} lineClamp={1}>
          {status.title ?? status.id ?? status.location}
        </Title>
        <Badge color={status.ok ? 'teal' : 'red'} variant="light">
          {status.ok ? 'loaded' : 'not loaded'}
        </Badge>
      </Group>
      <Text size="xs" c="dimmed" ff="monospace">
        {status.location} · {status.form === 'source' ? 'YAML/JSON source, compiled on load' : 'compiled pack'}
        {status.id === undefined ? '' : ` · id ${status.id}`}
      </Text>
      {status.entries > 0 && (
        <Text size="sm" mt={4}>
          {status.entries} entries{kinds === '' ? '' : `: ${kinds}`}
        </Text>
      )}
      {status.problems.length > 0 && (
        <Alert color={status.ok ? 'orange' : 'red'} p="xs" mt="xs" title={`${status.problems.length} problem${status.problems.length === 1 ? '' : 's'}`}>
          <List size="sm" spacing={2}>
            {status.problems.map((problem, index) => (
              <Problem key={`${index}:${problem.message}`} problem={problem} />
            ))}
          </List>
        </Alert>
      )}
    </Card>
  );
}

/**
 * The library's `homebrew/` folder: compiled packs (`*.json`) and source folders (YAML/JSON, compiled with the
 * homebrew compiler when the library loads). Each pack shows its problems by file › entry › path. Packs are allowed
 * per campaign profile, on the Profiles page.
 */
export function HomebrewPage() {
  const homebrew = useApp((state) => state.homebrew);
  const navigate = useApp((state) => state.navigate);
  const library = useApp((state) => state.library);
  const busy = useApp((state) => state.busy);
  const reloadHomebrew = useApp((state) => state.reloadHomebrew);
  const importSampleHomebrew = useApp((state) => state.importSampleHomebrew);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  const act = async (task: () => Promise<void>, done: string): Promise<void> => {
    setMessage(undefined);

    try {
      await task();
      setMessage({ ok: true, text: done });
    } catch (error) {
      setMessage({ ok: false, text: describe(error) });
    }
  };

  const hasSample = homebrew.some((status) => status.location.includes('our-campaign'));

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Homebrew</Title>
        <Group>
          <Button
            variant="default"
            disabled={hasSample}
            title={hasSample ? 'The sample is already in homebrew/' : 'Copies the sample sources into homebrew/our-campaign/'}
            onClick={() => void act(() => importSampleHomebrew(), 'The sample homebrew was saved into homebrew/our-campaign/ and loaded.')}
          >
            Import sample (Our Campaign Homebrew)
          </Button>
          <Button loading={busy === 'Reloading homebrew…'} onClick={() => void act(() => reloadHomebrew(), 'Homebrew reloaded.')}>
            Reload homebrew
          </Button>
        </Group>
      </Group>
      <Text size="sm" c="dimmed">
        Put compiled packs (<Code>*.json</Code>) or source folders (<Code>pack.yaml</Code> and entry files, see the homebrew
        format guide) in <Code>{library === undefined ? 'homebrew/' : `${library.location}/homebrew/`}</Code>, then
        Reload. Allow a pack in a campaign profile on the{' '}
        <Anchor size="sm" onClick={() => navigate({ name: 'profiles' })}>
          Profiles
        </Anchor>{' '}
        page; every character in that profile can then use it.
      </Text>
      {message !== undefined && (
        <Alert color={message.ok ? 'teal' : 'red'} withCloseButton onClose={() => setMessage(undefined)}>
          {message.text}
        </Alert>
      )}
      {homebrew.length === 0 ? (
        <Card withBorder p="xl">
          <Text c="dimmed" ta="center">
            No homebrew in this library.
          </Text>
        </Card>
      ) : (
        <SimpleGrid cols={{ base: 1, md: 2 }}>
          {homebrew.map((status) => (
            <PackCard key={status.location} status={status} />
          ))}
        </SimpleGrid>
      )}
    </Stack>
  );
}
