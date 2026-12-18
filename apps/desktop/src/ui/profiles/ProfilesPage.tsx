import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Code,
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
  Tooltip,
  UnstyledButton,
} from '@mantine/core';
import { useEffect, useMemo, useRef, useState } from 'react';

import { CORE_RULES_PACK } from '../../engine/content-index';
import type { PackBundleInfo } from '../../engine/content-index';
import type { ProfileImpact } from '../../engine/desktop-engine';
import { OPTIONAL_RULES, sameRules } from '../../engine/profile';
import type { CampaignProfile, OptionalRuleId } from '../../engine/profile';
import type { HomebrewProblemView } from '../../engine/homebrew-sources';
import { useApp } from '../../state/app-store';
import { HELP, HelpLine, SectionTitle } from '../help';
import { SaveStatus } from '../SaveStatus';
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
      <SectionTitle title="Books" help="books" />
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
          <HelpLine help="legacy" />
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

/** A homebrew problem as file › entry › path: message. */
function Problem({ problem }: { readonly problem: HomebrewProblemView }) {
  const where = [problem.file, problem.entry, problem.path].filter((part) => part !== undefined && part !== '');

  return (
    <List.Item>
      <Text span size="xs" ff="monospace" fw={600}>
        {where.join(' › ')}
      </Text>
      <Text span size="xs">
        : {problem.message}
      </Text>
    </List.Item>
  );
}

/**
 * The library's homebrew packs (its `homebrew/` folder) and which of them this profile allows: the one place for
 * homebrew. Each pack shows its entries and problems by file › entry › path; Reload reads the folder again.
 */
function HomebrewTab({ draft, locked, onChange }: { readonly draft: CampaignProfile; readonly locked: boolean; readonly onChange: (next: CampaignProfile) => void }) {
  const homebrew = useApp((state) => state.homebrew);
  const library = useApp((state) => state.library);
  const busy = useApp((state) => state.busy);
  const reloadHomebrew = useApp((state) => state.reloadHomebrew);
  const importSampleHomebrew = useApp((state) => state.importSampleHomebrew);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();
  const selected = new Set(draft.homebrew);
  const loadedIds = new Set(homebrew.flatMap((status) => (status.ok && status.id !== undefined ? [status.id] : [])));
  const missing = draft.homebrew.filter((id) => !loadedIds.has(id));
  const hasSample = homebrew.some((status) => status.location.includes('our-campaign'));
  const folder = library === undefined ? 'homebrew/' : `${library.location}/homebrew/`;

  const act = async (task: () => Promise<void>, done: string): Promise<void> => {
    setMessage(undefined);

    try {
      await task();
      setMessage({ ok: true, text: done });
    } catch (error) {
      setMessage({ ok: false, text: describe(error) });
    }
  };

  return (
    <Stack gap="sm">
      <SectionTitle
        title="Homebrew packs"
        help="homebrew"
        right={
          <Group gap="xs" wrap="nowrap">
            <Button
              size="xs"
              variant="default"
              disabled={hasSample}
              title={hasSample ? 'The sample is already in homebrew/' : 'Copies the sample sources (the HB-1 to HB-5 test cases) into homebrew/our-campaign/'}
              onClick={() => void act(() => importSampleHomebrew(), 'The sample homebrew was saved into homebrew/our-campaign/ and loaded.')}
            >
              Import sample (Our Campaign Homebrew)
            </Button>
            <Button size="xs" loading={busy === 'Reloading homebrew…'} onClick={() => void act(() => reloadHomebrew(), 'Homebrew reloaded.')}>
              Reload homebrew
            </Button>
          </Group>
        }
      />
      <Text size="xs" c="dimmed">
        Folder: <Code>{folder}</Code>. Add a compiled pack (<Code>*.json</Code>) or a folder of sources with a <Code>pack.yaml</Code>{' '}
        there, then Reload. Packs are shared by the whole library; each campaign profile chooses which it allows.
      </Text>
      {message !== undefined && (
        <Alert color={message.ok ? 'teal' : 'red'} p="xs" withCloseButton onClose={() => setMessage(undefined)}>
          {message.text}
        </Alert>
      )}
      {homebrew.length === 0 && (
        <Card withBorder p="md">
          <Text size="sm" c="dimmed">
            No homebrew in this library yet.
          </Text>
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
      {homebrew.map((status) => {
        const kinds = Object.entries(status.kinds)
          .map(([kind, count]) => `${count} ${kind}`)
          .join(', ');

        return (
          <Card key={status.location} withBorder p="xs" data-homebrew={status.id ?? status.location} data-pack={status.id ?? status.location}>
            <Checkbox
              checked={status.id !== undefined && selected.has(status.id)}
              disabled={locked || !status.ok || status.id === undefined}
              onChange={() => {
                const id = status.id;

                if (id !== undefined) {
                  onChange({ ...draft, homebrew: selected.has(id) ? draft.homebrew.filter((pack) => pack !== id) : [...draft.homebrew, id] });
                }
              }}
              styles={{ body: { alignItems: 'flex-start' } }}
              label={
                <Stack gap={0}>
                  <Group gap={6}>
                    <Text size="sm" fw={500}>
                      {status.title ?? status.id ?? status.location}
                    </Text>
                    <Badge size="xs" color={status.ok ? 'teal' : 'red'} variant="light">
                      {status.ok ? 'loaded' : 'not loaded'}
                    </Badge>
                  </Group>
                  <Text size="xs" c="dimmed" ff="monospace">
                    {status.location} · {status.form === 'source' ? 'YAML/JSON sources, compiled on load' : 'compiled pack'}
                    {status.id === undefined ? '' : ` · id ${status.id}`}
                  </Text>
                  {status.entries > 0 && (
                    <Text size="xs" c="dimmed">
                      {status.entries} entries{kinds === '' ? '' : `: ${kinds}`}
                    </Text>
                  )}
                </Stack>
              }
            />
            {status.problems.length > 0 && (
              <Alert color={status.ok ? 'orange' : 'red'} p="xs" mt="xs" ml="lg" title={`${status.problems.length} problem${status.problems.length === 1 ? '' : 's'}`}>
                <List size="xs" spacing={2}>
                  {status.problems.map((problem, index) => (
                    <Problem key={`${index}:${problem.message}`} problem={problem} />
                  ))}
                </List>
              </Alert>
            )}
          </Card>
        );
      })}
    </Stack>
  );
}

function RulesTab({ draft, locked, onChange }: { readonly draft: CampaignProfile; readonly locked: boolean; readonly onChange: (next: CampaignProfile) => void }) {
  return (
    <Stack gap="xs">
      <SectionTitle title="Optional rules" help="optionalRules" />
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
    <Modal opened onClose={onClose} title={`Delete the campaign profile "${profile.name}"?`} centered size="md">
      <Stack>
        {others.length === 0 ? (
          <Text size="sm">A library keeps at least one campaign profile. Create another one first.</Text>
        ) : characters.length === 0 ? (
          <Text size="sm">No character uses it.</Text>
        ) : (
          <>
            <Text size="sm">
              {characters.length} character{characters.length === 1 ? ' uses' : 's use'} it ({characters.map((character) => character.summary.name).join(', ')}). They move to
              another campaign profile first; their files are saved with it.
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

/** The fields a change to which is checked against the profile's characters first. */
type ContentFields = Pick<CampaignProfile, 'books' | 'homebrew' | 'legacyContent' | 'rules'>;

function contentOf(profile: CampaignProfile): ContentFields {
  return { books: profile.books, homebrew: profile.homebrew, legacyContent: profile.legacyContent, rules: profile.rules };
}

/** How long after the last keystroke a profile's name or notes are written. */
const TEXT_SAVE_DELAY_MS = 600;

/**
 * Campaign profiles (ADR 0012): each one's books (Remaster and legacy), homebrew packs and optional rules, and
 * house-rule notes. Every change is written at once (ADR 0017), except a change to the books, homebrew or rules of a
 * profile with characters: those wait for the impact check, which works out every character under the proposed
 * profile and shows what would change, then applies or cancels. A locked profile can't be changed until it is unlocked.
 */
export function ProfilesPage({ selected }: { readonly selected?: string | undefined }) {
  const settings = useApp((state) => state.settings);
  const characters = useApp((state) => state.characters);
  const librarySave = useApp((state) => state.librarySave);
  const navigate = useApp((state) => state.navigate);
  const saveProfile = useApp((state) => state.saveProfile);
  const setProfileLocked = useApp((state) => state.setProfileLocked);
  const setDefaultProfile = useApp((state) => state.setDefaultProfile);
  const profileImpact = useApp((state) => state.profileImpact);
  const current = settings.profiles.find((profile) => profile.id === selected) ?? settings.profiles.find((profile) => profile.id === settings.defaultProfile) ?? settings.profiles[0];
  const [name, setName] = useState(current?.name ?? '');
  const [notes, setNotes] = useState(current?.notes ?? '');
  /** Content changes waiting for the impact check (only for a profile with characters). */
  const [pending, setPending] = useState<ContentFields>();
  const [tab, setTab] = useState<string | null>('books');
  const [impact, setImpact] = useState<ProfileImpact>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const [creating, setCreating] = useState<{ from?: CampaignProfile } | undefined>();
  const [deleting, setDeleting] = useState<CampaignProfile>();
  const textTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Another profile opened: start from what it has.
  useEffect(() => {
    setName(current?.name ?? '');
    setNotes(current?.notes ?? '');
    setPending(undefined);
    setImpact(undefined);
    setError(undefined);
    // Only a different profile resets the editor: a save of this one must not drop what is being typed.
  }, [current?.id]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();

    for (const character of characters) {
      map.set(character.summary.profile, (map.get(character.summary.profile) ?? 0) + 1);
    }

    return map;
  }, [characters]);

  if (current === undefined) {
    return null;
  }

  const locked = current.locked;
  const using = counts.get(current.id) ?? 0;
  const shown: CampaignProfile = { ...current, ...(pending ?? {}), name, notes };

  const write = async (next: CampaignProfile): Promise<void> => {
    setError(undefined);

    try {
      await saveProfile(next);
    } catch (caught) {
      setError(describe(caught));
    }
  };

  /** The name or notes: written shortly after the last keystroke (they change no character, so no check). */
  const editText = (field: 'name' | 'notes', value: string): void => {
    if (field === 'name') {
      setName(value);
    } else {
      setNotes(value);
    }

    clearTimeout(textTimer.current);
    const next = { ...current, name: field === 'name' ? value : name, notes: field === 'notes' ? value : notes };

    if (next.name.trim() === '') {
      setError('A profile needs a name.');

      return;
    }

    textTimer.current = setTimeout(() => void write({ ...next, name: next.name.trim() }), TEXT_SAVE_DELAY_MS);
  };

  /** Books, homebrew, legacy content or rules: at once without characters; otherwise held for the impact check. */
  const editContent = (next: CampaignProfile): void => {
    const content = contentOf(next);

    if (using === 0) {
      void write({ ...current, ...content });

      return;
    }

    setPending(sameRules({ ...current, ...content }, current) ? undefined : content);
  };

  const check = async (): Promise<void> => {
    if (pending === undefined) {
      return;
    }

    setWorking(true);
    setError(undefined);

    try {
      setImpact(await profileImpact({ ...current, ...pending }));
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setWorking(false);
    }
  };

  const apply = async (): Promise<void> => {
    if (pending === undefined) {
      return;
    }

    setWorking(true);
    await write({ ...current, ...pending });
    setPending(undefined);
    setImpact(undefined);
    setWorking(false);
  };

  const changes = pending === undefined ? 0 : changeCount(contentOf(current), pending);

  return (
    <Stack gap="sm">
      <Group justify="space-between" align="flex-start">
        <div style={{ flex: 1 }}>
          <SectionTitle title="Campaign profiles" help="campaignProfiles" order={2} />
        </div>
        <Group gap="sm">
          <SaveStatus state={librarySave} testId="profile-save-status" />
          <Button onClick={() => setCreating({})}>New campaign profile</Button>
        </Group>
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
                  <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                    {counts.get(profile.id) ?? 0} character{(counts.get(profile.id) ?? 0) === 1 ? '' : 's'}
                  </Text>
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
                  <TextInput label="Name" value={name} disabled={locked} onChange={(event) => editText('name', event.currentTarget.value)} w={280} />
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
                  <Tooltip label={HELP.locked.line} multiline w={260}>
                    <Switch
                      label="Locked"
                      checked={locked}
                      onChange={(event) => void setProfileLocked(current.id, event.currentTarget.checked).catch((caught: unknown) => setError(describe(caught)))}
                      data-testid="lock-profile"
                    />
                  </Tooltip>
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
                {using === 0
                  ? 'No character uses this profile: changes apply at once.'
                  : `${using} character${using === 1 ? ' uses' : 's use'} this profile: name and house rules apply at once; changes to books, homebrew or rules are checked against ${using === 1 ? 'it' : 'them'} first.`}
              </Text>
              {pending !== undefined && (
                <Alert color="blue" p="xs" data-testid="pending-profile-changes">
                  <Group justify="space-between" wrap="nowrap">
                    <Text size="sm">
                      {changes} change{changes === 1 ? '' : 's'} to books, homebrew or rules, not applied yet: see what {changes === 1 ? 'it does' : 'they do'} to the {using} character
                      {using === 1 ? '' : 's'} in this profile first.
                    </Text>
                    <Group gap="xs" wrap="nowrap">
                      <Button size="xs" variant="default" onClick={() => setPending(undefined)} data-testid="undo-profile-changes">
                        Undo changes
                      </Button>
                      <Button size="xs" loading={working} onClick={() => void check()} data-testid="save-profile">
                        Check and apply…
                      </Button>
                    </Group>
                  </Group>
                </Alert>
              )}
              <Tabs value={tab} onChange={setTab} keepMounted={false}>
                <Tabs.List>
                  <Tabs.Tab value="books">Books ({shown.books.length})</Tabs.Tab>
                  <Tabs.Tab value="homebrew">Homebrew packs ({shown.homebrew.length})</Tabs.Tab>
                  <Tabs.Tab value="rules">Optional rules ({OPTIONAL_RULES.filter((rule) => shown.rules[rule.id]).length})</Tabs.Tab>
                  <Tabs.Tab value="notes">House rules</Tabs.Tab>
                </Tabs.List>
                <ScrollArea.Autosize mah="calc(100vh - 440px)" mt="sm" type="auto">
                  <Tabs.Panel value="books">
                    <BooksTab draft={shown} locked={locked} onChange={editContent} />
                  </Tabs.Panel>
                  <Tabs.Panel value="homebrew">
                    <HomebrewTab draft={shown} locked={locked} onChange={editContent} />
                  </Tabs.Panel>
                  <Tabs.Panel value="rules">
                    <RulesTab draft={shown} locked={locked} onChange={editContent} />
                  </Tabs.Panel>
                  <Tabs.Panel value="notes">
                    <Stack gap="xs">
                      <SectionTitle title="House rules and notes" help="houseRules" />
                      <Textarea
                        aria-label="House rules and notes"
                        autosize
                        minRows={6}
                        maxRows={20}
                        disabled={locked}
                        value={notes}
                        onChange={(event) => editText('notes', event.currentTarget.value)}
                      />
                    </Stack>
                  </Tabs.Panel>
                </ScrollArea.Autosize>
              </Tabs>
              {error !== undefined && (
                <Alert color="red" withCloseButton onClose={() => setError(undefined)}>
                  {error}
                </Alert>
              )}
            </Stack>
          </Card>
        </Grid.Col>
      </Grid>
      {impact !== undefined && (
        <ImpactModal
          title={`Changing "${current.name}"`}
          impact={impact}
          confirmLabel="Apply to the profile"
          working={working}
          onConfirm={() => void apply()}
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

/** How many books, packs and rules differ between two versions of a profile's content. */
function changeCount(before: ContentFields, after: ContentFields): number {
  const differ = (left: ReadonlyArray<string>, right: ReadonlyArray<string>): number =>
    left.filter((each) => !right.includes(each)).length + right.filter((each) => !left.includes(each)).length;

  return (
    differ(before.books, after.books) +
    differ(before.homebrew, after.homebrew) +
    (before.legacyContent === after.legacyContent ? 0 : 1) +
    OPTIONAL_RULES.filter((rule) => before.rules[rule.id] !== after.rules[rule.id]).length
  );
}
