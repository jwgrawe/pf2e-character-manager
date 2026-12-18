import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Grid,
  Group,
  Modal,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  TagsInput,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { AdjustmentTarget, AdjustmentType, AdjustmentView } from '../../engine/adjustments';
import { ACTION_COSTS, CUSTOM_ENTRY_KINDS, sectionIdFor } from '../../engine/character-extras';
import type { CharacterExtras, CustomEntry, CustomEntryKind, NoteSection } from '../../engine/character-extras';
import type { SheetResult } from '../../engine/desktop-engine';
import { useApp } from '../../state/app-store';
import { SectionTitle } from '../help';

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The engine's `ADJUSTMENT_TYPES`, repeated here so the UI bundle doesn't pull in the engine modules that file imports.
 */
const ADJUSTMENT_TYPES = ['circumstance', 'status', 'item', 'untyped'] as const satisfies ReadonlyArray<AdjustmentType>;

const KIND_LABELS: Readonly<Record<CustomEntryKind, string>> = {
  ability: 'Ability',
  action: 'Action',
  item: 'Item',
  feature: 'Feature',
  note: 'Note',
  companion: 'Companion',
  familiar: 'Familiar',
};

const ACTION_LABELS: Readonly<Record<(typeof ACTION_COSTS)[number], string>> = {
  '1': '◆ one action',
  '2': '◆◆ two actions',
  '3': '◆◆◆ three actions',
  reaction: '⟲ reaction',
  free: '◇ free action',
};

/** How long after the last keystroke a note section is written. */
const NOTE_SAVE_DELAY_MS = 800;

/** One note section: its title and text, saved as you type (shortly after the last keystroke) and when you click away. */
function SectionCard({
  section,
  onSave,
  onRename,
  onDelete,
}: {
  readonly section: NoteSection;
  readonly onSave: (text: string) => Promise<void>;
  readonly onRename: () => void;
  readonly onDelete: () => void;
}) {
  const [text, setText] = useState(section.text);
  const [state, setState] = useState<'idle' | 'pending' | 'saving' | 'saved'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(text);

  useEffect(() => {
    // The saved text came back: keep what is being typed if it is newer.
    if (state !== 'pending') {
      setText(section.text);
    }
    // Only the saved text from the file resets the box.
  }, [section.text]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const save = async (): Promise<void> => {
    clearTimeout(timer.current);

    if (latest.current === section.text) {
      setState((current) => (current === 'pending' ? 'idle' : current));

      return;
    }

    setState('saving');
    await onSave(latest.current);
    setState('saved');
  };

  return (
    <Card withBorder p="xs" data-note-section={section.id}>
      <Group justify="space-between" mb={4} wrap="nowrap">
        <Text fw={600} size="sm">
          {section.title}
        </Text>
        <Group gap={2} wrap="nowrap">
          <Text size="xs" c="dimmed">
            {state === 'saving' || state === 'pending' ? 'Saving…' : state === 'saved' ? 'Saved' : ''}
          </Text>
          <Button size="compact-xs" variant="subtle" onClick={onRename}>
            Rename
          </Button>
          <Button size="compact-xs" variant="subtle" color="red" onClick={onDelete}>
            Delete
          </Button>
        </Group>
      </Group>
      <Textarea
        autosize
        minRows={3}
        maxRows={16}
        value={text}
        onChange={(event) => {
          const value = event.currentTarget.value;
          setText(value);
          latest.current = value;
          setState('pending');
          clearTimeout(timer.current);
          timer.current = setTimeout(() => void save(), NOTE_SAVE_DELAY_MS);
        }}
        onBlur={() => void save()}
        aria-label={section.title}
        placeholder="Saved to the character file as you type."
      />
    </Card>
  );
}

function SectionTitleModal({ title, initial, onSubmit, onClose }: { readonly title: string; readonly initial: string; readonly onSubmit: (value: string) => Promise<void>; readonly onClose: () => void }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string>();
  const submitLabel = initial === '' ? 'Add' : 'Rename';

  return (
    <Modal opened onClose={onClose} title={title} centered size="sm">
      <form
        onSubmit={(event) => {
          event.preventDefault();

          if (value.trim() === '') {
            setError('A note section needs a title.');

            return;
          }

          void onSubmit(value.trim()).then(onClose, (caught: unknown) => setError(describe(caught)));
        }}
      >
        <Stack>
          <TextInput label="Title" value={value} onChange={(event) => setValue(event.currentTarget.value)} data-autofocus maxLength={80} />
          {error !== undefined && <Alert color="red">{error}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">{submitLabel}</Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

function NoteSections({ id, sections }: { readonly id: string; readonly sections: ReadonlyArray<NoteSection> }) {
  const setNotes = useApp((state) => state.setNotes);
  const [naming, setNaming] = useState<{ section?: NoteSection } | undefined>();
  const [deleting, setDeleting] = useState<NoteSection>();
  const [error, setError] = useState<string>();

  const write = async (next: ReadonlyArray<NoteSection>): Promise<void> => {
    setError(undefined);

    try {
      await setNotes(id, next);
    } catch (caught) {
      setError(describe(caught));
      throw caught;
    }
  };

  return (
    <Stack gap="xs">
      <SectionTitle
        title="Notes"
        help="noteSections"
        order={4}
        right={
          <Button size="xs" variant="light" onClick={() => setNaming({})}>
            Add section…
          </Button>
        }
      />
      {error !== undefined && (
        <Alert color="red" p="xs" withCloseButton onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      {sections.length === 0 && (
        <Text size="sm" c="dimmed">
          No note sections. Add one for backstory, session notes or anything else.
        </Text>
      )}
      {sections.map((section) => (
        <SectionCard
          key={section.id}
          section={section}
          onSave={(text) => write(sections.map((each) => (each.id === section.id ? { ...each, text } : each))).catch(() => undefined)}
          onRename={() => setNaming({ section })}
          onDelete={() => setDeleting(section)}
        />
      ))}
      {naming !== undefined && (
        <SectionTitleModal
          title={naming.section === undefined ? 'New note section' : `Rename "${naming.section.title}"`}
          initial={naming.section?.title ?? ''}
          onClose={() => setNaming(undefined)}
          onSubmit={(title) => {
            const renamed = naming.section;

            return write(
              renamed === undefined
                ? [...sections, { id: sectionIdFor(title, sections), title, text: '' }]
                : sections.map((each) => (each.id === renamed.id ? { ...each, title } : each)),
            );
          }}
        />
      )}
      {deleting !== undefined && (
        <Modal opened onClose={() => setDeleting(undefined)} title={`Delete "${deleting.title}"?`} centered size="sm">
          <Stack>
            <Text size="sm">{deleting.text.trim() === '' ? 'The section is empty.' : 'Its text is removed from the character file (earlier saves stay in the history).'}</Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setDeleting(undefined)}>
                Cancel
              </Button>
              <Button
                color="red"
                onClick={() => {
                  const gone = deleting;
                  setDeleting(undefined);
                  void write(sections.filter((each) => each.id !== gone.id)).catch(() => undefined);
                }}
              >
                Delete
              </Button>
            </Group>
          </Stack>
        </Modal>
      )}
    </Stack>
  );
}

function CustomEntryModal({
  entry,
  entries,
  onSubmit,
  onClose,
}: {
  readonly entry: CustomEntry | undefined;
  readonly entries: ReadonlyArray<CustomEntry>;
  readonly onSubmit: (entry: CustomEntry) => Promise<void>;
  readonly onClose: () => void;
}) {
  const [kind, setKind] = useState<CustomEntryKind>(entry?.kind ?? 'ability');
  const [name, setName] = useState(entry?.name ?? '');
  const [text, setText] = useState(entry?.text ?? '');
  const [traits, setTraits] = useState<Array<string>>([...(entry?.traits ?? [])]);
  const [actions, setActions] = useState<string | null>(entry?.actions ?? null);
  const [error, setError] = useState<string>();

  const submitLabel = entry === undefined ? 'Add' : 'Done';

  return (
    <Modal opened onClose={onClose} title={entry === undefined ? 'New custom entry' : `Edit ${entry.name}`} centered size="lg">
      <form
        onSubmit={(event) => {
          event.preventDefault();

          if (name.trim() === '') {
            setError('A custom entry needs a name.');

            return;
          }

          const action = ACTION_COSTS.find((cost) => cost === actions);
          const next: CustomEntry = {
            id: entry?.id ?? sectionIdFor(name, entries),
            kind,
            name: name.trim(),
            text,
            traits: traits.map((trait) => trait.trim()).filter((trait) => trait !== ''),
            ...(action === undefined || (kind !== 'action' && kind !== 'ability') ? {} : { actions: action }),
          };
          void onSubmit(next).then(onClose, (caught: unknown) => setError(describe(caught)));
        }}
      >
        <Stack>
          <Group grow>
            <Select
              label="Kind"
              data={CUSTOM_ENTRY_KINDS.map((value) => ({ value, label: KIND_LABELS[value] }))}
              value={kind}
              onChange={(value) => setKind(CUSTOM_ENTRY_KINDS.find((each) => each === value) ?? 'ability')}
              allowDeselect={false}
            />
            {(kind === 'action' || kind === 'ability') && (
              <Select
                label="Actions"
                placeholder="None"
                clearable
                data={ACTION_COSTS.map((value) => ({ value, label: ACTION_LABELS[value] }))}
                value={actions}
                onChange={setActions}
              />
            )}
          </Group>
          <TextInput label="Name" value={name} onChange={(event) => setName(event.currentTarget.value)} data-autofocus maxLength={120} />
          <TagsInput label="Traits" description="Optional; press Enter after each" value={traits} onChange={setTraits} maxTags={20} />
          <Textarea label="Text" autosize minRows={4} maxRows={14} value={text} onChange={(event) => setText(event.currentTarget.value)} />
          <Text size="xs" c="dimmed">
            Custom entries are text only: they change no number. Use a manual adjustment for that.
          </Text>
          {error !== undefined && <Alert color="red">{error}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">{submitLabel}</Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

function CustomEntries({ id, entries, notes }: { readonly id: string; readonly entries: ReadonlyArray<CustomEntry>; readonly notes: Readonly<Record<string, string>> }) {
  const setCustomEntries = useApp((state) => state.setCustomEntries);
  const [editing, setEditing] = useState<{ entry?: CustomEntry } | undefined>();
  const [error, setError] = useState<string>();

  return (
    <Stack gap="xs">
      <SectionTitle
        title="Custom entries"
        help="customEntries"
        order={4}
        right={
          <Button size="xs" variant="light" onClick={() => setEditing({})}>
            Add entry…
          </Button>
        }
      />
      {error !== undefined && (
        <Alert color="red" p="xs" withCloseButton onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      {entries.length === 0 && (
        <Text size="sm" c="dimmed">
          Abilities, actions, items or features that aren&apos;t in any book: a name, text and traits.
        </Text>
      )}
      {entries.map((entry) => (
        <Card key={entry.id} withBorder p="xs" data-custom-entry={entry.name}>
          <Group justify="space-between" wrap="nowrap" align="flex-start">
            <Stack gap={2}>
              <Group gap={6}>
                <Text fw={600} size="sm">
                  {entry.name}
                </Text>
                {entry.actions !== undefined && (
                  <Text size="sm" c="dimmed">
                    {ACTION_LABELS[entry.actions].split(' ')[0]}
                  </Text>
                )}
                <Badge size="xs" variant="light">
                  {KIND_LABELS[entry.kind]}
                </Badge>
                {entry.traits.map((trait) => (
                  <Badge key={trait} size="xs" variant="outline" color="gray">
                    {trait}
                  </Badge>
                ))}
              </Group>
              {entry.text !== '' && (
                <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                  {entry.text}
                </Text>
              )}
              {notes[`custom:${entry.id}`] !== undefined && (
                <Text size="xs" c="yellow.7">
                  Note: {notes[`custom:${entry.id}`]}
                </Text>
              )}
            </Stack>
            <Group gap={2} wrap="nowrap">
              <Button size="compact-xs" variant="subtle" onClick={() => setEditing({ entry })}>
                Edit
              </Button>
              <ActionIcon
                size="sm"
                variant="subtle"
                color="red"
                aria-label={`Remove ${entry.name}`}
                onClick={() => {
                  setError(undefined);
                  void setCustomEntries(
                    id,
                    entries.filter((each) => each.id !== entry.id),
                  ).catch((caught: unknown) => setError(describe(caught)));
                }}
              >
                ×
              </ActionIcon>
            </Group>
          </Group>
        </Card>
      ))}
      {editing !== undefined && (
        <CustomEntryModal
          entry={editing.entry}
          entries={entries}
          onClose={() => setEditing(undefined)}
          onSubmit={(next) =>
            setCustomEntries(id, editing.entry === undefined ? [...entries, next] : entries.map((each) => (each.id === next.id ? next : each)))
          }
        />
      )}
    </Stack>
  );
}

function signed(value: number): string {
  return value >= 0 ? `+${value}` : `−${Math.abs(value)}`;
}

function AdjustmentForm({ id, onDone }: { readonly id: string; readonly onDone: () => void }) {
  const adjustmentTargets = useApp((state) => state.adjustmentTargets);
  const addAdjustment = useApp((state) => state.addAdjustment);
  const [targets, setTargets] = useState<ReadonlyArray<AdjustmentTarget>>();
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState<string | null>(null);
  const [value, setValue] = useState<number | string>(1);
  const [type, setType] = useState<AdjustmentType>('untyped');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);

  useEffect(() => {
    void adjustmentTargets(id).then(setTargets, (caught: unknown) => setError(describe(caught)));
  }, [id, adjustmentTargets]);

  const data = useMemo(() => {
    const groups = new Map<string, Array<{ value: string; label: string }>>();

    for (const each of targets ?? []) {
      groups.set(each.group, [...(groups.get(each.group) ?? []), { value: each.key, label: each.label }]);
    }

    return [...groups].map(([group, items]) => ({ group, items }));
  }, [targets]);

  return (
    <Modal opened onClose={onDone} title="New manual adjustment" centered size="md">
      <form
        onSubmit={(event) => {
          event.preventDefault();

          if (target === null) {
            setError('Pick what it changes.');

            return;
          }

          setWorking(true);
          setError(undefined);
          void addAdjustment(id, {
            label: label.trim(),
            target,
            value: typeof value === 'number' ? value : Number.parseInt(value, 10),
            type,
            ...(note.trim() === '' ? {} : { note: note.trim() }),
          }).then(onDone, (caught: unknown) => {
            setWorking(false);
            setError(describe(caught));
          });
        }}
      >
        <Stack>
          <TextInput label="Label" description="Shown in the breakdown, e.g. “GM ruling: blessed by the river spirit”" value={label} onChange={(event) => setLabel(event.currentTarget.value)} data-autofocus required maxLength={120} />
          <Select
            label="Changes"
            placeholder={targets === undefined ? 'Loading…' : 'Pick a statistic'}
            data={data}
            value={target}
            onChange={setTarget}
            searchable
            nothingFoundMessage="No such statistic"
            data-testid="adjustment-target"
          />
          <Group grow>
            <NumberInput label="Value" value={value} onChange={setValue} allowDecimal={false} min={-1000} max={1000} data-testid="adjustment-value" />
            <Select
              label="Type"
              description="Same-type bonuses don't stack"
              data={ADJUSTMENT_TYPES.map((each) => ({ value: each, label: each }))}
              value={type}
              onChange={(next) => setType(ADJUSTMENT_TYPES.find((each) => each === next) ?? 'untyped')}
              allowDeselect={false}
            />
          </Group>
          <TextInput label="Note" description="Optional: why, or until when" value={note} onChange={(event) => setNote(event.currentTarget.value)} />
          {error !== undefined && <Alert color="red">{error}</Alert>}
          <Group justify="flex-end">
            <Button variant="default" onClick={onDone}>
              Cancel
            </Button>
            <Button type="submit" loading={working}>
              Add
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

function Adjustments({ id, adjustments }: { readonly id: string; readonly adjustments: ReadonlyArray<AdjustmentView> }) {
  const toggleAdjustment = useApp((state) => state.toggleAdjustment);
  const removeAdjustment = useApp((state) => state.removeAdjustment);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string>();

  const run = (task: Promise<unknown>): void => {
    setError(undefined);
    void task.catch((caught: unknown) => setError(describe(caught)));
  };

  return (
    <Stack gap="xs" data-testid="adjustments">
      <SectionTitle
        title="Manual adjustments"
        help="manualAdjustments"
        order={4}
        right={
          <Button size="xs" variant="light" onClick={() => setAdding(true)} data-testid="add-adjustment">
            Add adjustment…
          </Button>
        }
      />
      {error !== undefined && (
        <Alert color="red" p="xs" withCloseButton onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      {adjustments.length === 0 ? (
        <Text size="sm" c="dimmed">
          None.
        </Text>
      ) : (
        <Table verticalSpacing={4} fz="sm">
          <Table.Tbody>
            {adjustments.map((adjustment) => (
              <Table.Tr key={adjustment.id} data-adjustment={adjustment.label} style={{ opacity: adjustment.enabled ? 1 : 0.55 }}>
                <Table.Td w={46}>
                  <Switch
                    size="xs"
                    checked={adjustment.enabled}
                    aria-label={`${adjustment.enabled ? 'Switch off' : 'Switch on'} ${adjustment.label}`}
                    onChange={(event) => run(toggleAdjustment(id, adjustment.id, event.currentTarget.checked))}
                  />
                </Table.Td>
                <Table.Td>
                  <Text size="sm" fw={500}>
                    {adjustment.label}
                  </Text>
                  {adjustment.note !== '' && adjustment.note !== adjustment.label && (
                    <Text size="xs" c="dimmed">
                      {adjustment.note}
                    </Text>
                  )}
                  {adjustment.problem !== undefined && (
                    <Text size="xs" c="red">
                      {adjustment.problem}
                    </Text>
                  )}
                </Table.Td>
                <Table.Td>
                  {adjustment.lines.map((line) => (
                    <Text key={`${line.target}|${line.type}|${line.value}`} size="sm">
                      {line.targetLabel} {signed(line.value)} <Text span size="xs" c="dimmed">{line.type}</Text>
                    </Text>
                  ))}
                </Table.Td>
                <Table.Td w={28}>
                  <ActionIcon size="sm" variant="subtle" color="red" aria-label={`Remove ${adjustment.label}`} onClick={() => run(removeAdjustment(id, adjustment.id))}>
                    ×
                  </ActionIcon>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      {adding && <AdjustmentForm id={id} onDone={() => setAdding(false)} />}
    </Stack>
  );
}

/** Where an entry note is attached, in words. */
function noteTarget(key: string, extras: CharacterExtras): string {
  const [kind, ...rest] = key.split(':');
  const target = rest.join(':');

  switch (kind) {
    case 'slot':
      return `Build pick (${target})`;
    case 'item':
      return 'Inventory item';
    case 'custom':
      return extras.customEntries.find((entry) => entry.id === target)?.name ?? 'Custom entry';
    default:
      return target;
  }
}

function EntryNotes({ id, extras }: { readonly id: string; readonly extras: CharacterExtras }) {
  const setEntryNote = useApp((state) => state.setEntryNote);
  const notes = Object.entries(extras.entryNotes);

  return (
    <Stack gap="xs">
      <SectionTitle title="Notes on picks and items" help="entryNotes" order={4} />
      {notes.length === 0 ? (
        <Text size="sm" c="dimmed">
          None yet.
        </Text>
      ) : (
        notes.map(([key, text]) => (
          <Card key={key} withBorder p="xs">
            <Group justify="space-between" wrap="nowrap" align="flex-start">
              <Stack gap={0}>
                <Text size="xs" c="dimmed">
                  {noteTarget(key, extras)}
                </Text>
                <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                  {text}
                </Text>
              </Stack>
              <ActionIcon size="sm" variant="subtle" color="red" aria-label="Remove note" onClick={() => void setEntryNote(id, key, '')}>
                ×
              </ActionIcon>
            </Group>
          </Card>
        ))
      )}
    </Stack>
  );
}

/**
 * Free text for a character (ADR 0012): note sections, custom entries, notes on picks and items, and labelled manual
 * adjustments that feed the engine as typed modifiers. All of it is saved in the character file at once.
 */
export function NotesView({ id, result }: { readonly id: string; readonly result: SheetResult }) {
  return (
    <Grid gap="md" data-testid="notes-view">
      <Grid.Col span={{ base: 12, md: 7 }}>
        <NoteSections id={id} sections={result.extras.notes} />
      </Grid.Col>
      <Grid.Col span={{ base: 12, md: 5 }}>
        <Stack gap="lg">
          <Adjustments id={id} adjustments={result.adjustments} />
          <SimpleGrid cols={1}>
            <CustomEntries id={id} entries={result.extras.customEntries} notes={result.extras.entryNotes} />
            <EntryNotes id={id} extras={result.extras} />
          </SimpleGrid>
        </Stack>
      </Grid.Col>
    </Grid>
  );
}
