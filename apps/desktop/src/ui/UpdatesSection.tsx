import { Alert, Button, Card, Group, Progress, SegmentedControl, Stack, Switch, Text } from '@mantine/core';

import { useUpdater } from '../updates/updater';
import type { UpdateChannel } from '../updates/update-settings';

const RELEASES_PAGE = 'github.com/jwgrawe/pf2e-character-manager/releases';

function megabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function UpdateStatusView() {
  const status = useUpdater((state) => state.status);
  const install = useUpdater((state) => state.install);
  const restart = useUpdater((state) => state.restart);

  switch (status.kind) {
    case 'idle':
    case 'checking':
      return null;
    case 'up-to-date':
      return (
        <Text size="sm" c="teal">
          You have the latest version.
        </Text>
      );
    case 'error':
      return (
        <Alert color="red" title="Update problem">
          {status.message}
        </Alert>
      );
    case 'available':
      return (
        <Alert color="teal" title={`Version ${status.update.version} is available`}>
          <Stack gap="xs">
            {status.update.notes !== null && status.update.notes.trim() !== '' && (
              <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                {status.update.notes}
              </Text>
            )}
            <Text size="sm">
              The download is checked against this app's signing key before it is installed. Your characters are not
              touched: they are files in your library folder.
            </Text>
            <Group>
              <Button onClick={() => void install()}>Download and install</Button>
            </Group>
          </Stack>
        </Alert>
      );
    case 'downloading':
      return (
        <Stack gap={4}>
          <Text size="sm">
            Downloading version {status.update.version}… {megabytes(status.received)}
            {status.total !== null && ` of ${megabytes(status.total)}`}
          </Text>
          <Progress value={status.total !== null && status.total > 0 ? (100 * status.received) / status.total : 100} animated={status.total === null} />
        </Stack>
      );
    case 'installed':
      return (
        <Alert color="teal" title={`Version ${status.update.version} is installed`}>
          <Group>
            <Text size="sm">Restart to start using it.</Text>
            <Button onClick={() => void restart()}>Restart now</Button>
          </Group>
        </Alert>
      );
  }
}

/** Settings → Updates (ADR 0009). */
export function UpdatesSection() {
  const supported = useUpdater((state) => state.supported);
  const currentVersion = useUpdater((state) => state.currentVersion);
  const settings = useUpdater((state) => state.settings);
  const status = useUpdater((state) => state.status);
  const setChannel = useUpdater((state) => state.setChannel);
  const setCheckOnStart = useUpdater((state) => state.setCheckOnStart);
  const check = useUpdater((state) => state.check);

  return (
    <Card withBorder>
      <Stack gap="sm">
        <Group justify="space-between">
          <Text fw={600}>Updates</Text>
          {currentVersion !== undefined && (
            <Text size="sm" c="dimmed">
              Installed version {currentVersion}
            </Text>
          )}
        </Group>
        {!supported ? (
          <Text size="sm" c="dimmed">
            Updates are checked and installed in the desktop app. Downloads are on {RELEASES_PAGE}.
          </Text>
        ) : (
          <>
            <Group gap="lg" align="center">
              <SegmentedControl
                value={settings.channel}
                onChange={(value) => setChannel(value as UpdateChannel)}
                disabled={status.kind === 'checking' || status.kind === 'downloading'}
                data={[
                  { value: 'stable', label: 'Stable releases' },
                  { value: 'nightly', label: 'Nightly builds' },
                ]}
              />
              <Switch label="Check once a day at start-up" checked={settings.checkOnStart} onChange={(event) => setCheckOnStart(event.currentTarget.checked)} />
            </Group>
            <Text size="xs" c="dimmed">
              {settings.channel === 'nightly'
                ? 'Nightly builds come from every change to the code: newest features, least tested.'
                : 'Stable releases are versions the project marks as ready.'}{' '}
              Releases: {RELEASES_PAGE}
            </Text>
            <Group gap="sm">
              <Button variant="default" onClick={() => void check()} loading={status.kind === 'checking'} disabled={status.kind === 'downloading'}>
                Check for updates
              </Button>
              {settings.lastCheck !== undefined && (
                <Text size="xs" c="dimmed">
                  Last checked {new Date(settings.lastCheck).toLocaleString()}
                </Text>
              )}
            </Group>
            <UpdateStatusView />
          </>
        )}
      </Stack>
    </Card>
  );
}
