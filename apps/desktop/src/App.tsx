import { Alert, AppShell, Button, Center, Group, Loader, Stack, Text, Title } from '@mantine/core';

import { useApp } from './state/app-store';
import type { Route } from './state/app-store';
import { AboutPage } from './ui/AboutPage';
import { BuildPage } from './ui/builder/BuildPage';
import { CreatePage } from './ui/builder/CreatePage';
import { CharactersPage } from './ui/CharactersPage';
import { CommunityUseNotice } from './ui/CommunityUseNotice';
import { FirstRun } from './ui/FirstRun';
import { CharacterHeader } from './ui/character/CharacterHeader';
import { ProfilesPage } from './ui/profiles/ProfilesPage';
import { SettingsPage } from './ui/SettingsPage';
import { UpdateBanner } from './ui/UpdateBanner';
import { SheetPage } from './ui/SheetPage';

function Page({ route }: { readonly route: Route }) {
  switch (route.name) {
    case 'characters':
      return <CharactersPage />;
    case 'sheet':
      return <SheetPage id={route.id} />;
    case 'create':
      return <CreatePage id={route.id} />;
    case 'build':
      return <BuildPage id={route.id} />;
    case 'profiles':
      return <ProfilesPage selected={route.id} />;
    case 'settings':
      return <SettingsPage />;
    case 'about':
      return <AboutPage />;
  }
}

/** The open character's header (Build | Sheet | Play | Notes, its name and campaign profile), on every view of it. */
function CharacterBar({ route }: { readonly route: Route }) {
  const sheetMode = useApp((state) => state.sheetMode);

  switch (route.name) {
    case 'sheet':
      return <CharacterHeader id={route.id} view={sheetMode} />;
    case 'build':
    case 'create':
      return <CharacterHeader id={route.id} view="build" />;
    default:
      return null;
  }
}

function NavButton({ route, label }: { readonly route: Route; readonly label: string }) {
  const current = useApp((state) => state.route);
  const navigate = useApp((state) => state.navigate);
  const active = current.name === route.name || (route.name === 'characters' && (current.name === 'sheet' || current.name === 'create' || current.name === 'build'));

  return (
    <Button variant={active ? 'light' : 'subtle'} size="sm" onClick={() => navigate(route)}>
      {label}
    </Button>
  );
}

export function App() {
  const phase = useApp((state) => state.phase);
  const route = useApp((state) => state.route);
  const fatal = useApp((state) => state.fatal);
  const library = useApp((state) => state.library);

  if (phase === 'starting') {
    return (
      <Center h="100vh">
        <Loader />
      </Center>
    );
  }

  if (phase === 'no-library') {
    return <FirstRun />;
  }

  return (
    <AppShell header={{ height: 56 }} footer={{ height: 34 }} padding="md">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="xs" wrap="nowrap">
            <Title order={4} style={{ whiteSpace: 'nowrap' }}>
              PF2e Character Manager
            </Title>
            <Text size="xs" c="dimmed" truncate maw={360} title={library?.location}>
              {library?.location}
            </Text>
          </Group>
          <Group gap={4} wrap="nowrap">
            <NavButton route={{ name: 'characters' }} label="Characters" />
            <NavButton route={{ name: 'profiles' }} label="Campaign profiles" />
            <NavButton route={{ name: 'settings' }} label="Settings" />
            <NavButton route={{ name: 'about' }} label="About & licences" />
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Main>
        <UpdateBanner />
        {phase === 'opening' && (
          <Center mih={300}>
            <Stack align="center">
              <Loader />
              <Text c="dimmed">Opening library and loading content…</Text>
            </Stack>
          </Center>
        )}
        {phase === 'failed' && (
          <Alert color="red" title="The library could not be opened">
            {fatal}
          </Alert>
        )}
        {phase === 'ready' && <CharacterBar route={route} />}
        {phase === 'ready' && <Page route={route} />}
      </AppShell.Main>
      <AppShell.Footer px="md">
        <CommunityUseNotice compact />
      </AppShell.Footer>
    </AppShell>
  );
}
