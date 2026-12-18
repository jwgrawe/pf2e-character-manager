import { Alert, Badge, Button, Card, Center, Group, List, Loader, Modal, Select, Stack, Table, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import type { BuildView } from '../../engine/desktop-engine';
import type { InventoryView } from '../../engine/inventory-view';
import { useApp } from '../../state/app-store';
import { coinsText } from '../sheet/InventoryCard';
import { ShopPanel } from '../sheet/ShopPanel';
import { AttributeBoostTable } from './AttributeBoostTable';
import { creationChecklist, needsReselection, PickerContext } from './build-ui';
import type { CheckItem, PickerRequest } from './build-ui';
import { BuildSummaryStrip } from './BuildSummaryStrip';
import { LevelSection } from './LevelSection';
import { OriginsBlock } from './OriginsBlock';
import { Picker } from './Picker';

/** Starting wealth at 1st level (Player Core): 15 gp. */
export const STARTING_GOLD_CP = 1500;

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function coinsFrom(copper: number): { pp: number; gp: number; sp: number; cp: number } {
  return { pp: 0, gp: Math.floor(copper / 100), sp: Math.floor((copper % 100) / 10), cp: copper % 10 };
}

/**
 * The campaign profile the new character belongs to, picked first: its books, homebrew and optional rules decide what
 * every later step offers.
 */
function ProfileChoice({ id, build }: { readonly id: string; readonly build: BuildView }) {
  const profiles = useApp((state) => state.settings.profiles);
  const moveCharacter = useApp((state) => state.moveCharacter);
  const [error, setError] = useState<string>();
  const current = profiles.find((profile) => profile.id === build.profile.id);

  return (
    <Card withBorder p="xs" data-testid="wizard-profile">
      <Group gap="sm" wrap="nowrap" align="center">
        <Text size="sm" fw={600} style={{ whiteSpace: 'nowrap' }}>
          Campaign profile
        </Text>
        <Select
          size="xs"
          aria-label="Campaign profile"
          data={profiles.map((profile) => ({ value: profile.id, label: profile.name }))}
          value={build.profile.id}
          allowDeselect={false}
          onChange={(value) => {
            if (value !== null && value !== build.profile.id) {
              setError(undefined);
              void moveCharacter(id, value).catch((caught: unknown) => setError(describe(caught)));
            }
          }}
          w={220}
        />
        <Group gap={4}>
          {build.profile.rules.map((rule) => (
            <Badge key={rule} size="sm" variant="light" color="grape">
              {rule}
            </Badge>
          ))}
          {build.homebrew.enabled.map((pack) => (
            <Badge key={pack} size="sm" variant="light" color="orange">
              homebrew: {build.homebrew.available.find((each) => each.id === pack)?.title ?? pack}
            </Badge>
          ))}
          {current !== undefined && (
            <Text size="xs" c="dimmed">
              {current.books.length} book{current.books.length === 1 ? '' : 's'}
              {current.legacyContent ? ', legacy content allowed' : ''}
            </Text>
          )}
        </Group>
      </Group>
      {error !== undefined && (
        <Text size="xs" c="red">
          {error}
        </Text>
      )}
    </Card>
  );
}

/** Starting equipment: 15 gp to spend, or items added free; removing a bought item gives its price back. */
function Equipment({ id, inventory, level }: { readonly id: string; readonly inventory: InventoryView; readonly level: number }) {
  const edit = useApp((state) => state.edit);
  const build = useApp((state) => state.builds[id]?.view);
  const [error, setError] = useState<string>();
  const [granted, setGranted] = useState(false);

  // The starting purse, once: a new draft has no coins and nothing carried.
  useEffect(() => {
    if (!granted && inventory.coins.value === 0 && inventory.items.length === 0) {
      setGranted(true);
      void edit(id, { field: 'setCoins', coins: coinsFrom(STARTING_GOLD_CP) } as never).catch((caught: unknown) => setError(describe(caught)));
    }
  }, [granted, inventory, edit, id]);

  const remove = async (line: InventoryView['items'][number], refund: boolean): Promise<void> => {
    setError(undefined);

    try {
      await edit(id, { field: 'removeItem', id: line.id } as never);

      if (refund && line.price > 0) {
        await edit(id, { field: 'setCoins', coins: coinsFrom(inventory.coins.value + line.price * line.quantity) } as never);
      }
    } catch (caught) {
      setError(describe(caught));
    }
  };

  const spent = STARTING_GOLD_CP - inventory.coins.value;

  return (
    <Stack gap="xs">
      <Group gap="xs">
        <Badge variant="light" color={inventory.coins.value > 0 ? 'teal' : 'gray'} data-testid="purse">
          Purse: {coinsText(inventory)}
        </Badge>
        <Text size="xs" c="dimmed">
          Starting wealth 15 gp{spent > 0 ? ` · spent ${(spent / 100).toFixed(2)} gp` : ''}. Bulk {inventory.bulk.carried} / {inventory.bulk.encumberedAfter}.
        </Text>
        <Button size="compact-xs" variant="subtle" onClick={() => void edit(id, { field: 'setCoins', coins: coinsFrom(STARTING_GOLD_CP) } as never)}>
          Reset purse to 15 gp
        </Button>
      </Group>
      {error !== undefined && (
        <Alert color="red" p="xs" withCloseButton onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      <Group align="flex-start" grow>
        <ShopPanel characterId={id} coinValue={inventory.coins.value} level={level} save={false} revision={build} height={320} />
        <Card withBorder p="xs" maw={360}>
          <Text fw={600} size="sm" mb={4}>
            Carried
          </Text>
          {inventory.items.length === 0 ? (
            <Text size="sm" c="dimmed">
              Nothing yet.
            </Text>
          ) : (
            <Table verticalSpacing={1} fz="sm">
              <Table.Tbody>
                {inventory.items.map((line) => (
                  <Table.Tr key={line.id}>
                    <Table.Td>
                      {line.quantity > 1 ? `${line.quantity} × ` : ''}
                      {line.name}
                    </Table.Td>
                    <Table.Td w={50}>{line.bulk}</Table.Td>
                    <Table.Td w={70}>
                      <Button size="compact-xs" variant="subtle" color="red" onClick={() => void remove(line, true)} title="Remove and give its price back" aria-label={`Return ${line.name}`}>
                        Return
                      </Button>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </Card>
      </Group>
    </Stack>
  );
}

function Details({ id, build, onFinish }: { readonly id: string; readonly build: BuildView; readonly onFinish: () => void }) {
  const renameCharacter = useApp((state) => state.renameCharacter);
  const current = useApp((state) => state.characters.find((character) => character.summary.id === id)?.summary.name);
  const [name, setName] = useState(current === undefined || current === 'New character' ? '' : current);
  const [error, setError] = useState<string>();
  const firstLevel = build.slots.filter((slot) => slot.level <= 1);
  const open = firstLevel.filter((slot) => slot.required && slot.status === 'open');
  const invalid = firstLevel.filter(needsReselection);
  const missingRoots = ['ancestry', 'background', 'class'].filter((key) => !firstLevel.some((slot) => slot.key === key && slot.selection !== undefined));

  const saveName = async (): Promise<boolean> => {
    if (name.trim() === '') {
      setError('Give the character a name.');

      return false;
    }

    try {
      setError(undefined);

      // Renamed at once, with its file (characters/<name>.json).
      if (name.trim() !== current) {
        await renameCharacter(id, name.trim());
      }

      return true;
    } catch (caught) {
      setError(describe(caught));

      return false;
    }
  };

  return (
    <Stack gap="sm" maw={640}>
      <TextInput
        label="Name"
        required
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
        onBlur={() => name.trim() !== '' && void saveName()}
      />
      {error !== undefined && <Alert color="red">{error}</Alert>}
      {missingRoots.length > 0 && (
        <Alert color="red" title="Not finished">
          Choose {missingRoots.join(', ')} first.
        </Alert>
      )}
      {invalid.length > 0 && (
        <Alert color="red" title="Picks that need re-selection">
          <List size="sm">
            {invalid.map((slot) => (
              <List.Item key={slot.key}>
                {slot.label}: {slot.selectionName ?? slot.selection} — {slot.reason}
              </List.Item>
            ))}
          </List>
        </Alert>
      )}
      {open.length > 0 && (
        <Alert color="orange" title={`${open.length} choice${open.length === 1 ? '' : 's'} still open`}>
          Everything is saved already: you can finish now and make these later in Build mode.
          <List size="sm">
            {open.slice(0, 12).map((slot) => (
              <List.Item key={slot.key}>{slot.label}</List.Item>
            ))}
          </List>
        </Alert>
      )}
      {open.length === 0 && invalid.length === 0 && missingRoots.length === 0 && (
        <Alert color="teal">Every 1st-level choice is made and legal.</Alert>
      )}
      <Group>
        <Button onClick={() => void saveName().then((ok) => ok && onFinish())} title="The character is saved as you build it; this opens its sheet">
          Finish
        </Button>
      </Group>
    </Stack>
  );
}

const CHECK_MARKS: Readonly<Record<CheckItem['state'], string>> = { done: '✓', open: '○', invalid: '⚠', optional: '·' };

/** The sections the checklist's items scroll to. */
const ANCHORS: Readonly<Record<string, string>> = {
  ancestry: 'origins',
  heritage: 'origins',
  background: 'origins',
  class: 'origins',
  deity: 'origins',
  attributes: 'attributes',
  skills: 'level-1',
  feats: 'level-1',
  spells: 'level-1',
  equipment: 'equipment',
  details: 'details',
};

/**
 * A compact sticky checklist of character creation (ADR 0018, after the design brief's R4): each item one click to its
 * section, marked done, open (with how many) or needing re-selection. It replaces the ten-step stepper: every section
 * is on one page.
 */
function CreationChecklist({ items }: { readonly items: ReadonlyArray<CheckItem> }) {
  const go = (key: string): void => {
    const anchor = ANCHORS[key] ?? key;
    const target = document.querySelector(key === anchor ? `[data-section="${anchor}"]` : `[data-origin="${key}"]`) ?? document.querySelector(`[data-section="${anchor}"]`);
    target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  return (
    <nav className="creation-checklist" aria-label="Creation checklist" data-testid="creation-checklist">
      {items.map((item) => (
        <UnstyledButton key={item.key} className="check-item" data-check={item.key} data-state={item.state} onClick={() => go(item.key)} aria-label={`${item.label}: ${item.state === 'open' ? `${item.open} to choose` : item.state}`}>
          <span className="check-mark" aria-hidden="true">
            {CHECK_MARKS[item.state]}
          </span>
          {item.label}
          {item.state === 'open' && item.open > 1 ? <span className="check-count">{item.open}</span> : null}
        </UnstyledButton>
      ))}
    </nav>
  );
}

function Section({ name, title, hint, children }: { readonly name: string; readonly title: string; readonly hint?: string; readonly children: ReactNode }) {
  return (
    <section className="create-section" data-section={name} data-testid={`step-${name}`}>
      <Group gap="sm" align="baseline" mb={6}>
        <Text fw={700}>{title}</Text>
        {hint !== undefined && (
          <Text size="xs" c="dimmed">
            {hint}
          </Text>
        )}
      </Group>
      {children}
    </section>
  );
}

/**
 * Character creation on one page (ADR 0018): the campaign profile, the origin cards (ancestry, heritage, background,
 * class, deity) with what each grants, one table of every attribute boost, the rest of 1st level's choices in the
 * Build timeline's rows, starting equipment and the name. A sticky checklist says what is left and jumps to it; every
 * choice opens the shared picker. The character is in the library from the start and every choice is saved as it is
 * made (ADR 0017); Finish opens its sheet, and Delete removes it.
 */
export function CreatePage({ id }: { readonly id: string }) {
  const build = useApp((state) => state.builds[id]);
  const sheet = useApp((state) => state.sheets[id]);
  const name = useApp((state) => state.characters.find((character) => character.summary.id === id)?.summary.name);
  const loadBuild = useApp((state) => state.loadBuild);
  const finishWizard = useApp((state) => state.finishWizard);
  const cancelWizard = useApp((state) => state.cancelWizard);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState<string>();
  const [picker, setPicker] = useState<PickerRequest>();
  const openPicker = useCallback((request: PickerRequest) => setPicker(request), []);

  useEffect(() => {
    if (build === undefined) {
      void loadBuild(id);
    }
  }, [build, id, loadBuild]);

  const view = build?.view;

  if (view === undefined) {
    return (
      <Center mih={200}>
        {build?.status === 'failed' ? (
          <Alert color="red" title="The builder could not start">
            {build.error}
          </Alert>
        ) : (
          <Loader />
        )}
      </Center>
    );
  }

  const finish = async (): Promise<void> => {
    try {
      await finishWizard();
    } catch (caught) {
      setError(describe(caught));
    }
  };

  const first = view.slots.filter((slot) => slot.level === 1);
  const summary = view.timeline[0];
  const items = creationChecklist(view.slots, name !== undefined && name !== 'New character', (sheet?.result?.inventory.items.length ?? 0) > 0);
  const ancestryChosen = first.some((slot) => slot.key === 'ancestry' && slot.selection !== undefined);

  return (
    <PickerContext.Provider value={openPicker}>
      <Stack gap="sm" data-testid="create-page">
        <Group justify="space-between">
          <Text size="sm" c="dimmed">
            A new character. Every choice is saved as you make it; you can stop and come back in Build mode.
          </Text>
          <Button variant="subtle" color="red" size="xs" onClick={() => setConfirmCancel(true)}>
            Delete this character…
          </Button>
        </Group>
        {/* One opaque sticky block: the checklist and the summary strip, with nothing showing between or behind them. */}
        <div className="create-sticky" data-testid="create-sticky">
          <CreationChecklist items={items} />
          <BuildSummaryStrip id={id} />
        </div>
        {error !== undefined && (
          <Alert color="red" withCloseButton onClose={() => setError(undefined)}>
            {error}
          </Alert>
        )}
        <Section name="profile" title="Campaign profile" hint="Its books, homebrew and optional rules decide what every choice offers.">
          <ProfileChoice id={id} build={view} />
        </Section>
        <Section name="origins" title="Origins" hint="Ancestry, heritage, background and class: each card says what it grants. The choices a pick asks for appear under it.">
          <OriginsBlock characterId={id} slots={first} />
        </Section>
        <Section name="attributes" title="Attributes" hint="Click a cell to place a boost. Later levels' boosts are shown muted: a plan.">
          <AttributeBoostTable id={id} table={view.boosts} full ancestryChosen={ancestryChosen} />
        </Section>
        {summary !== undefined && (
          <Section name="level-1" title="Skills, feats and spells" hint="The rest of 1st level's choices. Prerequisites are checked; ones you can't take are listed with why.">
            <LevelSection characterId={id} summary={summary} slots={first} boosts={view.boosts} current={view.level} expanded onToggle={() => undefined} without={['origins', 'boosts']} />
          </Section>
        )}
        <Section name="equipment" title="Equipment" hint="Optional: 15 gp to spend, or add items free.">
          {sheet?.result !== undefined ? <Equipment id={id} inventory={sheet.result.inventory} level={1} /> : <Loader size="sm" />}
        </Section>
        <Section name="details" title="Details">
          <Details id={id} build={view} onFinish={() => void finish()} />
        </Section>
        <Modal opened={confirmCancel} onClose={() => setConfirmCancel(false)} title="Delete this character?" centered size="sm">
          <Stack>
            <Text size="sm">The new character is removed from the library. A last copy is kept in characters/.history/.</Text>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setConfirmCancel(false)}>
                Keep building
              </Button>
              <Button color="red" onClick={() => void cancelWizard().catch((caught: unknown) => setError(describe(caught)))}>
                Delete
              </Button>
            </Group>
          </Stack>
        </Modal>
      </Stack>
      {picker !== undefined && <Picker key={picker.slotKey} characterId={id} slotKey={picker.slotKey} {...(picker.queue === undefined ? {} : { queue: picker.queue })} onClose={() => setPicker(undefined)} />}
    </PickerContext.Provider>
  );
}
