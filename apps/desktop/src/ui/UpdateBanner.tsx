import { Alert, Button, Group, Text } from '@mantine/core';

import { useApp } from '../state/app-store';
import { useUpdater } from '../updates/updater';

/** Shown when the start-up check found a newer version. Nothing is downloaded until the user asks in Settings. */
export function UpdateBanner() {
  const status = useUpdater((state) => state.status);
  const dismissed = useUpdater((state) => state.bannerDismissed);
  const dismiss = useUpdater((state) => state.dismissBanner);
  const navigate = useApp((state) => state.navigate);
  const onSettings = useApp((state) => state.route.name === 'settings');

  if (status.kind !== 'available' || dismissed || onSettings) {
    return null;
  }
  return (
    <Alert color="teal" mb="md" py="xs">
      <Group justify="space-between" wrap="nowrap">
        <Text size="sm">Version {status.update.version} of PF2e Character Manager is available.</Text>
        <Group gap="xs" wrap="nowrap">
          <Button size="xs" onClick={() => navigate({ name: 'settings' })}>
            View update
          </Button>
          <Button size="xs" variant="subtle" onClick={dismiss}>
            Later
          </Button>
        </Group>
      </Group>
    </Alert>
  );
}
