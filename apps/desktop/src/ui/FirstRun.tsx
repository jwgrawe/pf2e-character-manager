import { Alert, Button, Center, Paper, Stack, Text, Title } from '@mantine/core';

import { useApp } from '../state/app-store';
import { CommunityUseNotice } from './CommunityUseNotice';

/** First start (or the remembered library is gone): ask for the library folder. */
export function FirstRun() {
  const chooseLibrary = useApp((state) => state.chooseLibrary);
  const problem = useApp((state) => state.libraryProblem);
  const storageKind = useApp((state) => state.storageKind);
  const inMemory = storageKind === 'memory';

  return (
    <Center mih="100vh" p="md">
      <Paper withBorder shadow="sm" p="xl" maw={560}>
        <Stack>
          <Title order={2}>Welcome to PF2e Character Manager</Title>
          <Text>
            Your characters are stored as plain files in a <b>library folder</b> you choose: one JSON file per character
            in <code>characters/</code>, and homebrew content packs in <code>homebrew/</code>. Back the folder up, sync
            it or put it under version control as you like.
          </Text>
          <Text size="sm" c="dimmed">
            The app can only read and write inside the folder you pick. It remembers the choice between restarts.
          </Text>
          {problem !== undefined && (
            <Alert color="orange" title="Library not available">
              {problem}
            </Alert>
          )}
          {inMemory && (
            <Alert color="blue" title="Browser preview">
              Running outside the desktop shell: the library is kept in memory and lost on reload (add <code>?persist</code>{' '}
              to the address to keep it in this browser's storage).
            </Alert>
          )}
          <Button size="md" onClick={() => void chooseLibrary()}>
            {inMemory ? 'Use an in-memory library' : 'Choose library folder…'}
          </Button>
          <CommunityUseNotice />
        </Stack>
      </Paper>
    </Center>
  );
}
