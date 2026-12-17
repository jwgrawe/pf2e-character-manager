import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Grid,
  Group,
  List,
  Menu,
  Modal,
  ScrollArea,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { useEffect, useMemo, useState } from 'react';

import { CORE_RULES_PACK } from '../../engine/content-index';
import type { PackBundleInfo } from '../../engine/content-index';
import type { ProfileImpact } from '../../engine/desktop-engine';
import { OPTIONAL_RULES, sameRules } from '../../engine/profile';
import type { CampaignProfile, OptionalRuleId } from '../../engine/profile';
import { useApp } from '../../state/app-store';
import { bookCounts, bookDescription } from './book-info';
import { ImpactModal } from './ImpactReport';

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function BookRow({
  book,
  checked,
  disabled,
  onToggle,
}: {
  readonly book: PackBundleInfo;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onToggle: () => void;
}) {
  const description = bookDescription(book.id);
  const counts = bookCounts(book);

  return (
    <Checkbox
      checked={checked}
      disabled={disabled}
      onChange={onToggle}
      data-book={book.id}
      styles={{ body: { alignItems: 'flex-start' } }}
      label={
        <Stack gap={0}>
          <Group gap={6}>
            <Text size="sm" fw={500}>
              {book.title}
            </Text>
            {book.remaster === true && (
              <Badge size="xs" color="teal" variant="light">
                Remaster
              </Badge>
            )}
            {book.remaster === false && (
              <Badge size="xs" color="yellow" variant="light">
                Legacy
              </Badge>
            )}
            <Badge size="xs" variant="outline" color="gray">
              {book.license}
            </Badge>
          </Group>
          {description !== undefined && (
            <Text size="xs" c="dimmed">
              {description}
            </Text>
          )}
          {counts !== '' && (
            <Text size="xs" c="dimmed">
              {counts}
            </Text>
          )}
        </Stack>
      }
    />
  );
}

function BooksTab({ draft, locked, onChange }: { readonly draft: CampaignProfile; readonly locked: boolean; readonly onChange: (next: CampaignProfile) => void }) {
  const index = useApp((state) => state.index);
  const [filter, setFilter] = useState('');
  const books = (index?.packs ?? []).filter((pack) => pack.id !== CORE_RULES_PACK && pack.title.toLowerCase().includes(filter.toLowerCase()));
  const remaster = books.filter((book) => book.remaster === true);
  const legacy = books.filter((book) => book.remaster === false);
  const other = books.filter((book) => book.remaster === undefined);
  const selected = new Set(draft.books);

  const toggle = (id: string): void => {
    onChange({ ...draft, books: selected.has(id) ? draft.books.filter((book) => book !== id) : [...draft.books, id] });
  };

  const setLegacy = (on: boolean): void => {
    const legacyIds = new Set((index?.packs ?? []).filter((pack) => pack.remaster === false).map((pack) => pack.id));
    // Turning legacy content off also takes the legacy books away, so what the profile shows is what it allows.
    onChange({ ...draft, legacyContent: on, books: on ? draft.books : draft.books.filter((book) => !legacyIds.has(book)) });
  };

  return (
    <Stack gap="sm">
      <TextInput size="xs" placeholder="Filter books by name" value={filter} onChange={(event) => setFilter(event.currentTarget.value)} maw={320} />
      <SimpleGrid cols={{ base: 1, lg: 2 }}>
        <Card withBorder>
          <Title order={6} mb="xs">
            Remaster books ({remaster.filter((book) => selected.has(book.id)).length} of {remaster.length} allowed)
          </Title>
          <Stack gap={6}>
            {remaster.map((book) => (
              <BookRow key={book.id} book={book} checked={selected.has(book.id)} disabled={locked} onToggle={() => toggle(book.id)} />
            ))}
            {other.map((book) => (
              <BookRow key={book.id} book={book} checked={selected.has(book.id)} disabled={locked} onToggle={() => toggle(book.id)} />
            ))}
          </Stack>
        </Card>
        <Card withBorder>
          <Group justify="space-between" mb="xs">
            <Title order={6}>Legacy books (pre-Remaster, OGL)</Title>
            <Switch
              size="xs"
              label="Allow legacy content"
              checked={draft.legacyContent}
              disabled={locked}
              onChange={(event) => setLegacy(event.currentTarget.checked)}
              data-testid="legacy-switch"
            />
          </Group>
          <Text size="xs" c="dimmed" mb="xs">
            Off by default. Legacy entries that a Remaster entry replaces are offered only while this is on.
          </Text>
          <Stack gap={6}>
            {legacy.map((book) => (
              <BookRow key={book.id} book={book} checked={selected.has(book.id)} disabled={locked || !draft.legacyContent} onToggle={() => toggle(book.id)} />
            ))}
          </Stack>
        </Card>
      </SimpleGrid>
    </Stack>
  );
}

function HomebrewTab({ draft, locked, onChange }: { readonly draft: CampaignProfile; readonly locked: boolean; readonly onChange: (next: CampaignProfile) => void }) {
  const homebrew = useApp((state) => state.homebrew);
  const navigate = useApp((state) => state.navigate);
  const selected = new Set(draft.homebrew);
  const loadedIds = new Set(homebrew.flatMap((status) => (status.ok && status.id !== undefined ? [status.id] : [])));
  const missing = draft.homebrew.filter((id) => !loadedIds.has(id));

  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        Homebrew packs from the library&apos;s <code>homebrew/</code> folder. A pack that failed to compile can&apos;t be
        allowed until its problems are fixed (then <b>Reload homebrew</b> on the Homebrew page).
      </Text>
      {homebrew.length === 0 && (
        <Card withBorder p="md">
          <Group justify="space-between">
            <Text size="sm" c="dimmed">
              No homebrew in this library yet.
            </Text>
            <Button size="xs" variant="default" onClick={() => navigate({ name: 'homebrew' })}>
              Homebrew page
            </Button>
          </Group>
        </Card>
      )}
      {missing.map((id) => (
        <Alert key={id} color="orange" p="xs">
          The profile allows <b>{id}</b>, which is not loaded (missing or failed). Characters keep their picks from it, flagged.
          <Button size="compact-xs" variant="subtle" ml="xs" disabled={locked} onClick={() => onChange({ ...draft, homebrew: draft.homebrew.filter((pack) => pack !== id) })}>
            Remove it from the profile
          </Button>
        </Alert>
      ))}
      {homebrew.map((status) => (
        <Card key={status.location} withBorder p="xs" data-homebrew={status.id ?? status.location}>
          <Checkbox
            checked={status.id !== undefined && selected.has(status.id)}
            disabled={locked || !status.ok || status.id === undefined}
            onChange={() => {
              const id = status.id;

              if (id !== undefined) {
                onChange({ ...draft, homebrew: selected.has(id) ? draft.homebrew.filter((pack) => pack !== id) : [...draft.homebrew, id] });
              }
            }}
            label={
              <Group gap={6}>
                <Text size="sm" fw={500}>
                  {status.title ?? status.id ?? status.location}
                </Text>
                <Badge size="xs" color="orange" variant="light">
                  Homebrew
                </Badge>
                <Badge size="xs" color={status.ok ? 'teal' : 'red'} variant="light">
                  {status.ok ? `${status.entries} entries` : 'failed to compile'}
                </Badge>
                <Text size="xs" c="dimmed" ff="monospace">
                  {status.location}
                </Text>
              </Group>
            }
          />
          {status.problems.length > 0 && (
            <List size="xs" c="red" mt={4} ml="lg">
              {status.problems.slice(0, 8).map((problem) => (
                <List.Item key={`${problem.file}|${problem.entry ?? ''}|${problem.path ?? ''}|${problem.message}`}>
                  {[problem.file, problem.entry, problem.path].filter((part) => part !== undefined && part !== '').join(' › ')}: {problem.message}
                </List.Item>
              ))}
              {status.problems.length > 8 && <List.Item>… and {status.problems.length - 8} more (see the Homebrew page)</List.Item>}
            </List>
          )}
        </Card>
      ))}
    </Stack>
  );
}

function RulesTab({ draft, locked, onChange }: { readonly draft: CampaignProfile; readonly locked: boolean; readonly onChange: (next: CampaignProfile) => void }) {
  return (
    <Stack gap="xs">
      <Text size="sm" c="dimmed">
        General optional rules from GM Core. All are off by default. A change to them is checked against every character in
        the profile before it is saved.
      </Text>
      {OPTIONAL_RULES.map((rule) => (
        <Card key={rule.id} withBorder p="xs">
          <Switch
            checked={draft.rules[rule.id]}
            disabled={locked || !rule.supported}
            onChange={(event) => onChange({ ...draft, rules: { ...draft.rules, [rule.id as OptionalRuleId]: event.currentTarget.checked } })}
            data-rule={rule.id}
            label={
              <Group gap={6}>
                <Text size="sm" fw={500}>
                  {rule.name}
                </Text>
                {!rule.supported && (
                  <Badge size="xs" color="gray">
                    Not supported yet
                  </Badge>
                )}
              </Group>
            }
            description={rule.supported ? rule.summary : `${rule.summary} ${rule.unsupported ?? ''}`}
          />
        </Card>
      ))}
    </Stack>
  );
}

/** Deleting a profile: refused while it has characters, unless they move to another profile first. */
function DeleteProfileModal({ profile, onClose }: { readonly profile: CampaignProfile; readonly onClose: () => void }) {
  const profiles = useApp((state) => state.settings.profiles);
  const all = useApp((state) => state.characters);
  const characters = all.filter((character) => character.summary.profile === profile.id);
  const deleteProfile = useApp((state) => state.deleteProfile);
  const others = profiles.filter((each) => each.id !== profile.id);
  const [target, setTarget] = useState<string | null>(others[0]?.id ?? null);
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);

  return (
    <Modal opened onClose={onClose} title={`Delete the profile "${profile.name}"?`} centered size="md">
      <Stack>
        {others.length === 0 ? (
          <Text size="sm">A library keeps at least one profile. Create another one first.</Text>
        ) : characters.length === 0 ? (
          <Text size="sm">No character uses it.</Text>
        ) : (
          <>
            <Text size="sm">
              {characters.length} character{characters.length === 1 ? ' uses' : 's use'} it ({characters.map((character) => character.summary.name).join(', ')}). They move to
              another profile first; their files are saved with it.
            </Text>
            <Select label="Move them to" data={others.map((each) => ({ value: each.id, label: each.name }))} value={target} onChange={setTarget} allowDeselect={false} />
          </>
        )}
        {error !== undefined && <Alert color="red">{error}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button
            color="red"
            loading={working}
            disabled={others.length === 0 || (characters.length > 0 && target === null)}
            onClick={() => {
              setWorking(true);
              void deleteProfile(profile.id, characters.length > 0 ? (target ?? undefined) : undefined).then(onClose, (caught: unknown) => {
                setWorking(false);
                setError(describe(caught));
              });
            }}
          >
            {characters.length > 0 ? 'Move and delete' : 'Delete'}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function NewProfileModal({ from, onClose }: { readonly from: CampaignProfile | undefined; readonly onClose: (id?: string) => void }) {
  const createProfile = useApp((state) => state.createProfile);
  const [name, setName] = useState(from === undefined ? '' : `${from.name} (copy)`);
  const [error, setError] = useState<string>();

  return (
    <Modal opened onClose={() => onClose()} title={from === undefined ? 'New campaign profile' : `Duplicate "${from.name}"`} centered size="sm">
      <form
        onSubmit={(event) => {
          event.preventDefault();

          if (name.trim() === '') {
            setError('A profile needs a name.');

            return;
          }

          void createProfile(name.trim(), from?.id).then(onClose, (caught: unknown) => setError(describe(caught)));
        }}
      >
        <Stack>
          <TextInput label="Name" value={name} onChange={(event) => setName(event.currentTarget.value)} data-autofocus placeholder="e.g. Thursday group" />
          <Text size="xs" c="dimmed">
            {from === undefined
              ? 'It starts with the default profile’s books and every optional rule off.'
              : 'A copy of its books, homebrew, optional rules and notes, unlocked, with no characters yet.'}
          </Text>
          {error !== undefined && <Alert color="red">{error}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => onClose()}>
              Cancel
            </Button>
            <Button type="submit">{from === undefined ? 'Create' : 'Duplicate'}</Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

/**
 * Campaign profiles (ADR 0012): each one's books (Remaster and legacy), homebrew and optional rules, and house-rule
 * notes. A change to a profile with characters is checked first: every character is worked out under the proposed
 * profile and the report shows what would change. A locked profile can't be changed until it is unlocked.
 */
export function ProfilesPage({ selected }: { readonly selected?: string | undefined }) {
  const settings = useApp((state) => state.settings);
  const characters = useApp((state) => state.characters);
  const navigate = useApp((state) => state.navigate);
  const saveProfile = useApp((state) => state.saveProfile);
  const setProfileLocked = useApp((state) => state.setProfileLocked);
  const setDefaultProfile = useApp((state) => state.setDefaultProfile);
  const profileImpact = useApp((state) => state.profileImpact);
  const current = settings.profiles.find((profile) => profile.id === selected) ?? settings.profiles.find((profile) => profile.id === settings.defaultProfile) ?? settings.profiles[0];
  const [draft, setDraft] = useState<CampaignProfile | undefined>(current);
  const [tab, setTab] = useState<string | null>('books');
  const [impact, setImpact] = useState<ProfileImpact>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const [creating, setCreating] = useState<{ from?: CampaignProfile } | undefined>();
  const [deleting, setDeleting] = useState<CampaignProfile>();

  useEffect(() => {
    setDraft(current);
    setImpact(undefined);
    setError(undefined);
  }, [current]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();

    for (const character of characters) {
      map.set(character.summary.profile, (map.get(character.summary.profile) ?? 0) + 1);
    }

    return map;
  }, [characters]);

  if (current === undefined || draft === undefined) {
    return null;
  }

  const locked = current.locked;
  const dirty = JSON.stringify(draft) !== JSON.stringify(current);
  const using = counts.get(current.id) ?? 0;

  const commit = async (): Promise<void> => {
    setWorking(true);
    setError(undefined);

    try {
      await saveProfile(draft);
      setImpact(undefined);
      setSaved(`Saved "${draft.name}".`);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setWorking(false);
    }
  };

  const save = async (): Promise<void> => {
    setSaved(undefined);

    if (draft.name.trim() === '') {
      setError('A profile needs a name.');

      return;
    }

    if (using === 0 || sameRules(draft, current)) {
      await commit();

      return;
    }

    setWorking(true);
    setError(undefined);

    try {
      setImpact(await profileImpact(draft));
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setWorking(false);
    }
  };

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <div>
          <Title order={2}>Campaign profiles</Title>
          <Text size="sm" c="dimmed">
            A profile is the books, homebrew and optional rules a group of characters is built with. Every character belongs to one.
          </Text>
        </div>
        <Button onClick={() => setCreating({})}>New profile</Button>
      </Group>
      <Grid gap="sm">
        <Grid.Col span={{ base: 12, md: 3 }}>
          <Stack gap={6}>
            {settings.profiles.map((profile) => (
              <UnstyledButton
                key={profile.id}
                className={`slot-row${profile.id === current.id ? ' active' : ''}`}
                onClick={() => navigate({ name: 'profiles', id: profile.id })}
                data-profile={profile.id}
                aria-current={profile.id === current.id ? 'true' : undefined}
              >
                <Group justify="space-between" wrap="nowrap" gap={4}>
                  <Text size="sm" fw={600} truncate>
                    {profile.locked ? '🔒 ' : ''}
                    {profile.name}
                  </Text>
                  <Badge size="xs" variant="light" color="gray">
                    {counts.get(profile.id) ?? 0} PC{(counts.get(profile.id) ?? 0) === 1 ? '' : 's'}
                  </Badge>
                </Group>
                <Text size="xs" c="dimmed" truncate>
                  {profile.id === settings.defaultProfile ? 'Default · ' : ''}
                  {profile.books.length} books
                  {profile.homebrew.length > 0 ? ` · ${profile.homebrew.length} homebrew` : ''}
                  {OPTIONAL_RULES.filter((rule) => profile.rules[rule.id]).map((rule) => ` · ${rule.name}`).join('')}
                </Text>
              </UnstyledButton>
            ))}
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 9 }}>
          <Card withBorder p="sm">
            <Stack gap="sm">
              <Group justify="space-between" align="flex-end">
                <Group align="flex-end" gap="sm">
                  <TextInput label="Name" value={draft.name} disabled={locked} onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })} w={280} />
                  {current.id === settings.defaultProfile ? (
                    <Badge variant="light" mb={6}>
                      New characters go here
                    </Badge>
                  ) : (
                    <Button size="xs" variant="subtle" mb={4} onClick={() => void setDefaultProfile(current.id).catch((caught: unknown) => setError(describe(caught)))}>
                      Make default for new characters
                    </Button>
                  )}
                </Group>
                <Group gap="xs">
                  <Switch
                    label="Locked"
                    checked={locked}
                    onChange={(event) => void setProfileLocked(current.id, event.currentTarget.checked).catch((caught: unknown) => setError(describe(caught)))}
                    data-testid="lock-profile"
                  />
                  <Menu position="bottom-end" withinPortal>
                    <Menu.Target>
                      <Button size="xs" variant="default">
                        More ▾
                      </Button>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Item onClick={() => setCreating({ from: current })}>Duplicate…</Menu.Item>
                      <Menu.Item color="red" onClick={() => setDeleting(current)}>
                        Delete…
                      </Menu.Item>
                    </Menu.Dropdown>
                  </Menu>
                </Group>
              </Group>
              {locked && (
                <Alert color="gray" p="xs" title="Locked">
                  This profile can&apos;t be changed until it is unlocked. Duplicate it to try changes on a copy.
                </Alert>
              )}
              <Text size="xs" c="dimmed">
                {using === 0 ? 'No character uses this profile.' : `${using} character${using === 1 ? ' uses' : 's use'} this profile: changes to its books, homebrew or rules are checked against ${using === 1 ? 'it' : 'them'} before saving.`}
              </Text>
              <Tabs value={tab} onChange={setTab} keepMounted={false}>
                <Tabs.List>
                  <Tabs.Tab value="books">Books ({draft.books.length})</Tabs.Tab>
                  <Tabs.Tab value="homebrew">Homebrew ({draft.homebrew.length})</Tabs.Tab>
                  <Tabs.Tab value="rules">Optional rules ({OPTIONAL_RULES.filter((rule) => draft.rules[rule.id]).length})</Tabs.Tab>
                  <Tabs.Tab value="notes">House rules</Tabs.Tab>
                </Tabs.List>
                <ScrollArea.Autosize mah="calc(100vh - 420px)" mt="sm" type="auto">
                  <Tabs.Panel value="books">
                    <BooksTab draft={draft} locked={locked} onChange={setDraft} />
                  </Tabs.Panel>
                  <Tabs.Panel value="homebrew">
                    <HomebrewTab draft={draft} locked={locked} onChange={setDraft} />
                  </Tabs.Panel>
                  <Tabs.Panel value="rules">
                    <RulesTab draft={draft} locked={locked} onChange={setDraft} />
                  </Tabs.Panel>
                  <Tabs.Panel value="notes">
                    <Textarea
                      label="House rules and notes"
                      description="Free text, for the table. It doesn't change any number."
                      autosize
                      minRows={6}
                      maxRows={20}
                      disabled={locked}
                      value={draft.notes}
                      onChange={(event) => setDraft({ ...draft, notes: event.currentTarget.value })}
                    />
                  </Tabs.Panel>
                </ScrollArea.Autosize>
              </Tabs>
              {error !== undefined && (
                <Alert color="red" withCloseButton onClose={() => setError(undefined)}>
                  {error}
                </Alert>
              )}
              {saved !== undefined && !dirty && (
                <Alert color="teal" p="xs" withCloseButton onClose={() => setSaved(undefined)}>
                  {saved}
                </Alert>
              )}
              <Group justify="flex-end">
                <Button variant="default" disabled={!dirty} onClick={() => setDraft(current)}>
                  Discard changes
                </Button>
                <Button color="teal" disabled={!dirty || locked} loading={working} onClick={() => void save()} data-testid="save-profile">
                  {using > 0 && !sameRules(draft, current) ? 'Check and save…' : 'Save profile'}
                </Button>
              </Group>
            </Stack>
          </Card>
        </Grid.Col>
      </Grid>
      {impact !== undefined && (
        <ImpactModal
          title={`Changing "${current.name}"`}
          impact={impact}
          confirmLabel="Save the profile"
          working={working}
          onConfirm={() => void commit()}
          onCancel={() => setImpact(undefined)}
        />
      )}
      {creating !== undefined && (
        <NewProfileModal
          from={creating.from}
          onClose={(id) => {
            setCreating(undefined);

            if (id !== undefined) {
              navigate({ name: 'profiles', id });
            }
          }}
        />
      )}
      {deleting !== undefined && <DeleteProfileModal profile={deleting} onClose={() => setDeleting(undefined)} />}
    </Stack>
  );
}
