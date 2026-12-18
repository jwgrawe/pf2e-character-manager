import { ActionIcon, Alert, Anchor, Badge, Button, Card, FileButton, Group, List, Menu, Modal, Select, SimpleGrid, Stack, Text, TextInput, Title, Tooltip } from '@mantine/core';
import { useMemo, useState } from 'react';

import type { CharacterSummary, EmbeddedPackOffer, ProfileImpact } from '../engine/desktop-engine';
import { OPTIONAL_RULES } from '../engine/profile';
import type { CampaignProfile } from '../engine/profile';
import { useApp } from '../state/app-store';
import { HELP } from './help';
import { HistoryModal } from './HistoryModal';
import { IssuesAlert } from './IssuesAlert';
import { NewCharacterModal } from './NewCharacterModal';
import { ImpactModal } from './profiles/ImpactReport';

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

export function RenameModal({ summary, onClose }: { readonly summary: CharacterSummary; readonly onClose: () => void }) {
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

/** Moving a character to another campaign profile: what changes for it is shown first, then it moves and is saved. */
export function MoveModal({ summary, onClose }: { readonly summary: CharacterSummary; readonly onClose: () => void }) {
  const profiles = useApp((state) => state.settings.profiles);
  const moveImpact = useApp((state) => state.moveImpact);
  const moveCharacter = useApp((state) => state.moveCharacter);
  const others = profiles.filter((profile) => profile.id !== summary.profile);
  const [target, setTarget] = useState<string | null>(others[0]?.id ?? null);
  const [impact, setImpact] = useState<ProfileImpact>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const targetName = profiles.find((profile) => profile.id === target)?.name ?? target ?? '';

  const check = async (): Promise<void> => {
    if (target === null) {
      return;
    }

    setWorking(true);
    setError(undefined);

    try {
      setImpact(await moveImpact(summary.id, target));
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setWorking(false);
    }
  };

  const move = async (): Promise<void> => {
    if (target === null) {
      return;
    }

    setWorking(true);

    try {
      await moveCharacter(summary.id, target);
      onClose();
    } catch (caught) {
      setImpact(undefined);
      setError(describe(caught));
      setWorking(false);
    }
  };

  if (impact !== undefined) {
    return (
      <ImpactModal
        title={`Moving ${summary.name} to "${targetName}"`}
        impact={impact}
        confirmLabel="Move and save"
        working={working}
        onConfirm={() => void move()}
        onCancel={onClose}
      />
    );
  }

  return (
    <Modal opened onClose={onClose} title={`Move ${summary.name} to another campaign profile`} centered size="sm">
      <Stack>
        {others.length === 0 ? (
          <Text size="sm">This library has one campaign profile. Create another on the Campaign profiles page first.</Text>
        ) : (
          <Select label="Campaign profile" data={others.map((profile) => ({ value: profile.id, label: profile.name }))} value={target} onChange={setTarget} allowDeselect={false} data-testid="move-target" />
        )}
        <Text size="xs" c="dimmed">
          The character is worked out under the other campaign profile first, so you can see what would change before it moves.
        </Text>
        {error !== undefined && <Alert color="red">{error}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void check()} loading={working} disabled={target === null}>
            Check…
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function ProfileHeading({ id, profile, count }: { readonly id: string; readonly profile: CampaignProfile | undefined; readonly count: number }) {
  const navigate = useApp((state) => state.navigate);

  return (
    <Group gap="xs" mt="sm" data-profile-group={id}>
      <Text size="sm" c="dimmed">
        Campaign profile
      </Text>
      <Title order={4}>{profile === undefined ? `not found: ${id}` : profile.name}</Title>
      <Text size="sm" c="dimmed">
        {count} character{count === 1 ? '' : 's'}
      </Text>
      {profile?.locked === true && (
        <Badge size="xs" color="gray">
          locked
        </Badge>
      )}
      {profile !== undefined &&
        OPTIONAL_RULES.filter((rule) => profile.rules[rule.id]).map((rule) => (
          <Tooltip key={rule.id} label={rule.summary} multiline w={280}>
            <Badge size="xs" variant="light" color="grape">
              {rule.name}
            </Badge>
          </Tooltip>
        ))}
      {profile !== undefined && (
        <Anchor size="sm" onClick={() => navigate({ name: 'profiles', id })}>
          Edit campaign profile
        </Anchor>
      )}
    </Group>
  );
}

export function CharactersPage() {
  const characters = useApp((state) => state.characters);
  const creating = useApp((state) => state.creating);
  const openCharacter = useApp((state) => state.openCharacter);
  const setStartCharacter = useApp((state) => state.setStartCharacter);
  const startWizard = useApp((state) => state.startWizard);
  const importCharacter = useApp((state) => state.importCharacter);
  const duplicateCharacter = useApp((state) => state.duplicateCharacter);
  const busy = useApp((state) => state.busy);
  const settings = useApp((state) => state.settings);
  const [filter, setFilter] = useState<string>('all');
  const [moving, setMoving] = useState<CharacterSummary>();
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
      const { warnings, embedded } = await importCharacter(await file.text(), chosen);
      setImportResult({ ok: true, text: `Imported ${file.name} into the library.`, warnings, embedded });
    } catch (caught) {
      setImportResult({ ok: false, text: `${file.name}: ${describe(caught)}`, warnings: [], embedded: [] });
    }
  };

  /** New and imported characters go to the profile shown, or to the default one. */
  const chosen = filter === 'all' ? undefined : filter;
  const profileName = (id: string): string => settings.profiles.find((profile) => profile.id === id)?.name ?? id;
  const groups = useMemo(() => {
    const ids = [...settings.profiles.map((profile) => profile.id), ...characters.map((character) => character.summary.profile)];

    return [...new Set(ids)]
      .filter((id) => filter === 'all' || id === filter)
      .map((id) => ({
        id,
        profile: settings.profiles.find((profile) => profile.id === id),
        characters: characters.filter((character) => character.summary.profile === id),
      }))
      .filter((group) => group.characters.length > 0 || filter !== 'all');
  }, [characters, filter, settings.profiles]);
  const grouped = settings.profiles.length > 1 || groups.some((group) => group.profile === undefined);

  const run = (task: () => Promise<unknown>): void => {
    setError(undefined);
    void task().catch((caught: unknown) => setError(describe(caught)));
  };

  return (
    <Stack>
      <Group justify="space-between">
        <Group gap="sm">
          <Title order={2}>Characters</Title>
          <Select
            size="xs"
            aria-label="Show profile"
            data-testid="profile-filter"
            data={[{ value: 'all', label: 'All profiles' }, ...settings.profiles.map((profile) => ({ value: profile.id, label: profile.name }))]}
            value={filter}
            onChange={(value) => setFilter(value ?? 'all')}
            allowDeselect={false}
            w={200}
          />
        </Group>
        <Group>
          <FileButton onChange={(file) => void onImport(file)} accept="application/json,.json">
            {(props) => (
              <Button variant="default" {...props} loading={busy === 'Importing character…'}>
                Import character file…
              </Button>
            )}
          </FileButton>
          <Button onClick={() => run(() => startWizard(chosen))} loading={busy === 'Starting a new character…'}>
            {creating === undefined ? 'New character' : 'Continue new character'}
          </Button>
          <Menu position="bottom-end" withinPortal>
            <Menu.Target>
              <ActionIcon variant="default" size="lg" aria-label="More actions">
                ⋯
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item onClick={() => setRandom(true)}>
                <Text size="sm">Random character…</Text>
                <Text size="xs" c="dimmed" maw={260}>
                  {HELP.randomCharacter.line}
                </Text>
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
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
              Create one with New character, or import a character file (the Pioneer character format).
            </Text>
          </Stack>
        </Card>
      ) : (
        groups.map((group) => (
          <Stack key={group.id} gap="xs">
            {grouped && <ProfileHeading id={group.id} profile={group.profile} count={group.characters.length} />}
            {group.characters.length === 0 && (
              <Text size="sm" c="dimmed">
                No characters in this profile yet.
              </Text>
            )}
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
              {group.characters.map(({ fileName, summary }) => (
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
                            <Menu.Item
                              leftSection={settings.startCharacter === fileName ? '✓' : ' '}
                              onClick={() => run(() => setStartCharacter(summary.id, settings.startCharacter !== fileName))}
                            >
                              Open this character when the app starts
                            </Menu.Item>
                            <Menu.Divider />
                            <Menu.Item onClick={() => setRenaming(summary)}>Rename…</Menu.Item>
                            <Menu.Item onClick={() => run(() => duplicateCharacter(summary.id))}>Duplicate</Menu.Item>
                            <Menu.Item onClick={() => setMoving(summary)}>Move to campaign profile…</Menu.Item>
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
                    <Text size="xs" c="dimmed" mih={18}>
                      {[summary.heritage, summary.background].filter((part) => part !== undefined).join(' · ')}
                    </Text>
                    <dl className="facts">
                      <dt>Campaign</dt>
                      <dd>
                        <Text span size="xs" c={settings.profiles.some((profile) => profile.id === summary.profile) ? 'var(--mantine-color-text)' : 'red'} data-testid="character-profile">
                          {profileName(summary.profile)}
                        </Text>
                      </dd>
                      {summary.homebrew.length > 0 && (
                        <>
                          <dt>Homebrew</dt>
                          <dd>
                            <Text span size="xs">
                              {summary.homebrew.join(', ')}
                            </Text>
                          </dd>
                        </>
                      )}
                      <dt>File</dt>
                      <dd>
                        <Text span size="xs" ff="monospace" c="dimmed">
                          characters/{fileName}
                        </Text>
                      </dd>
                      {settings.startCharacter === fileName && (
                        <>
                          <dt>Start-up</dt>
                          <dd>
                            <Text span size="xs" data-testid="opens-at-start">
                              Opens when the app starts
                            </Text>
                          </dd>
                        </>
                      )}
                    </dl>
                    <Group grow gap="xs" mt="xs">
                      <Button variant="default" onClick={() => openCharacter(summary.id, 'build')} title={HELP.buildMode.line}>
                        Build
                      </Button>
                      <Button variant="light" onClick={() => openCharacter(summary.id, 'play')} title={HELP.playMode.line}>
                        Play
                      </Button>
                    </Group>
                  </Stack>
                </Card>
              ))}
            </SimpleGrid>
          </Stack>
        ))
      )}
      {moving !== undefined && <MoveModal summary={moving} onClose={() => setMoving(undefined)} />}
      <NewCharacterModal profile={chosen} opened={random} onClose={() => setRandom(false)} />
      {renaming !== undefined && <RenameModal summary={renaming} onClose={() => setRenaming(undefined)} />}
      {deleting !== undefined && <DeleteModal summary={deleting.summary} fileName={deleting.fileName} onClose={() => setDeleting(undefined)} />}
      {history !== undefined && <HistoryModal summary={history.summary} fileName={history.fileName} onClose={() => setHistory(undefined)} />}
    </Stack>
  );
}
