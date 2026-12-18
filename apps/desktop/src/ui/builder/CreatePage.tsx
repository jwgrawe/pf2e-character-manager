import { Alert, Badge, Button, Card, Center, Checkbox, Chip, Group, List, Loader, Modal, Select, Stack, Stepper, Table, Text, TextInput } from '@mantine/core';
import { useEffect, useMemo, useState } from 'react';

import type { BuildView } from '../../engine/desktop-engine';
import type { SlotGroup, SlotView } from '../../engine/build-view';
import type { InventoryView } from '../../engine/inventory-view';
import { useApp } from '../../state/app-store';
import { coinsText } from '../sheet/InventoryCard';
import { ShopPanel } from '../sheet/ShopPanel';
import { LiveStrip } from './LiveStrip';
import { SlotPicker } from './SlotPicker';

/** Starting wealth at 1st level (Player Core): 15 gp. */
export const STARTING_GOLD_CP = 1500;

interface Step {
  readonly key: string;
  readonly label: string;
  readonly groups: ReadonlyArray<SlotGroup>;
  readonly hint: string;
}

const SLOT_STEPS: ReadonlyArray<Step> = [
  { key: 'ancestry', label: 'Ancestry', groups: ['ancestry'], hint: 'Your ancestry sets your Hit Points, size, Speed, languages and attribute boosts.' },
  { key: 'heritage', label: 'Heritage', groups: ['heritage'], hint: 'A heritage, and any choices your ancestry asks for.' },
  { key: 'background', label: 'Background', groups: ['background'], hint: 'Two attribute boosts, a trained skill and a skill feat.' },
  { key: 'class', label: 'Class', groups: ['class'], hint: 'Your class, and the choices it asks for at 1st level (a school, a deity, an instinct…).' },
  { key: 'attributes', label: 'Attributes', groups: ['attributes'], hint: '' },
  { key: 'skills', label: 'Skills', groups: ['skills'], hint: 'Trained skills from your class and Intelligence, and languages.' },
  { key: 'feats', label: 'Feats', groups: ['feats'], hint: 'Ancestry, class, skill and general feats. Prerequisites are checked; unmet ones are listed but not offered.' },
  { key: 'spells', label: 'Spells', groups: ['spells'], hint: 'Cantrips and spells to prepare (you can change them every day).' },
];

const ATTRIBUTES: ReadonlyArray<{ readonly value: string; readonly label: string }> = [
  { value: 'str', label: 'Strength' },
  { value: 'dex', label: 'Dexterity' },
  { value: 'con', label: 'Constitution' },
  { value: 'int', label: 'Intelligence' },
  { value: 'wis', label: 'Wisdom' },
  { value: 'cha', label: 'Charisma' },
];

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function needsWork(slots: ReadonlyArray<SlotView>): number {
  return slots.filter((slot) => slot.status === 'open' || slot.status === 'invalid').length;
}

/** First-level slots of the given groups. */
function stepSlots(build: BuildView, step: Step): ReadonlyArray<SlotView> {
  return build.slots.filter((slot) => slot.level <= 1 && step.groups.includes(slot.group) && !slot.key.startsWith('flaw:') && slot.key !== ALTERNATE_BOOSTS_SLOT);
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

/** Voluntary flaws (Player Core): optional, any attribute the ancestry doesn't flaw already. */
function VoluntaryFlaws({ id, build }: { readonly id: string; readonly build: BuildView }) {
  const edit = useApp((state) => state.edit);
  const [error, setError] = useState<string>();
  const taken = build.slots.filter((slot) => slot.key.startsWith('flaw:') && slot.selection !== undefined);
  const ancestryChosen = build.slots.some((slot) => slot.key === 'ancestry' && slot.selection !== undefined);

  const toggle = async (attribute: string, on: boolean): Promise<void> => {
    setError(undefined);

    try {
      if (on) {
        const used = new Set(taken.map((slot) => slot.key));
        let index = 0;

        while (used.has(`flaw:1:ancestry:${index}`)) {
          index += 1;
        }

        await edit(id, { field: 'selectSlot', slot: `flaw:1:ancestry:${index}`, selection: attribute } as never);
      } else {
        const slot = taken.find((each) => each.selection === attribute);

        if (slot !== undefined) {
          await edit(id, { field: 'clearSlot', slot: slot.key } as never);
        }
      }
    } catch (caught) {
      setError(describe(caught));
    }
  };

  return (
    <Card withBorder p="xs">
      <Group gap="sm">
        <Text size="sm" fw={600} title="Optional. A flaw lowers the attribute by 1; it gives nothing in return.">
          Voluntary flaws (optional):
        </Text>
        {ATTRIBUTES.map((attribute) => (
          <Chip
            key={attribute.value}
            size="xs"
            color="red"
            disabled={!ancestryChosen}
            checked={taken.some((slot) => slot.selection === attribute.value)}
            onChange={(checked) => void toggle(attribute.value, checked)}
          >
            {attribute.label}
          </Chip>
        ))}
      </Group>
      {error !== undefined && (
        <Text size="xs" c="red">
          {error}
        </Text>
      )}
    </Card>
  );
}

/** The slot that, filled, swaps the ancestry's boosts and flaws for two free boosts (Player Core). */
const ALTERNATE_BOOSTS_SLOT = 'alternate-boosts:1:ancestry';

/**
 * Alternate ancestry boosts (Player Core): two free boosts in place of the ancestry's boosts and flaws. Switching
 * clears the ancestry boosts already picked, since the slots they were in change.
 */
function AlternateBoosts({ id, build }: { readonly id: string; readonly build: BuildView }) {
  const edit = useApp((state) => state.edit);
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);
  const on = build.slots.some((slot) => slot.key === ALTERNATE_BOOSTS_SLOT && slot.selection !== undefined);
  const ancestryChosen = build.slots.some((slot) => slot.key === 'ancestry' && slot.selection !== undefined);

  const toggle = async (next: boolean): Promise<void> => {
    setError(undefined);
    setWorking(true);

    try {
      for (const slot of build.slots.filter((each) => each.key.startsWith('boost:1:ancestry:') && each.selection !== undefined)) {
        await edit(id, { field: 'clearSlot', slot: slot.key } as never);
      }

      await edit(id, next ? ({ field: 'selectSlot', slot: ALTERNATE_BOOSTS_SLOT, selection: 'alternate' } as never) : ({ field: 'clearSlot', slot: ALTERNATE_BOOSTS_SLOT } as never));
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setWorking(false);
    }
  };

  return (
    <Card withBorder p="xs">
      <Checkbox
        size="xs"
        label="Alternate ancestry boosts: two free boosts instead of the ancestry's boosts and flaw"
        checked={on}
        disabled={!ancestryChosen || working}
        onChange={(event) => void toggle(event.currentTarget.checked)}
        data-testid="alternate-boosts"
      />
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
  const open = firstLevel.filter((slot) => slot.status === 'open');
  const invalid = firstLevel.filter((slot) => slot.status === 'invalid');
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
        data-autofocus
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

/**
 * The creation wizard: ancestry → heritage → background → class → attributes → skills → feats → (spells) → equipment
 * → details. Every step offers what the engine says the slot takes, from the enabled books and the character's
 * homebrew; the live strip and drawer show the sheet as it is built. The character is in the library from the start and
 * every choice is saved as it is made (ADR 0017); Finish opens its sheet, and Delete removes it.
 */
export function CreatePage({ id }: { readonly id: string }) {
  const build = useApp((state) => state.builds[id]);
  const sheet = useApp((state) => state.sheets[id]);
  const loadBuild = useApp((state) => state.loadBuild);
  const finishWizard = useApp((state) => state.finishWizard);
  const cancelWizard = useApp((state) => state.cancelWizard);
  const [active, setActive] = useState(0);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (build === undefined) {
      void loadBuild(id);
    }
  }, [build, id, loadBuild]);

  const view = build?.view;
  const steps = useMemo(() => {
    if (view === undefined) {
      return [];
    }

    const slotSteps = SLOT_STEPS.filter((step) => step.key !== 'spells' || stepSlots(view, step).length > 0).map((step) => ({ ...step, slots: stepSlots(view, step) }));

    return [...slotSteps, { key: 'equipment', label: 'Equipment', groups: [], hint: '', slots: [] }, { key: 'details', label: 'Details', groups: [], hint: '', slots: [] }];
  }, [view]);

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

  const step = steps[Math.min(active, steps.length - 1)];
  const finish = async (): Promise<void> => {
    try {
      await finishWizard();
    } catch (caught) {
      setError(describe(caught));
    }
  };

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Text size="sm" c="dimmed">
          A new character, step by step. Every choice is saved as you make it; you can stop and come back in Build mode.
        </Text>
        <Button variant="subtle" color="red" size="xs" onClick={() => setConfirmCancel(true)}>
          Delete this character…
        </Button>
      </Group>
      <LiveStrip id={id} />
      <Stepper active={active} onStepClick={setActive} size="xs" iconSize={26} allowNextStepsSelect styles={{ separator: { marginInline: 6 } }}>
        {steps.map((each) => {
          const count = needsWork(each.slots);

          return (
            <Stepper.Step
              key={each.key}
              label={each.label}
              description={count > 0 ? `${count} to choose` : ''}
              {...(each.slots.some((slot) => slot.status === 'invalid') ? { color: 'red' } : {})}
              data-step={each.key}
            />
          );
        })}
      </Stepper>
      {error !== undefined && (
        <Alert color="red" withCloseButton onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      {step !== undefined && (
        <Stack gap="xs" data-testid={`step-${step.key}`}>
          {step.hint !== '' && (
            <Text size="sm" c="dimmed">
              {step.hint}
            </Text>
          )}
          {step.key === 'ancestry' && <ProfileChoice id={id} build={view} />}
          {step.key === 'attributes' && (
            <>
              <Text size="sm" c="dimmed">
                Boosts from your ancestry, background and class, then four free boosts. Each boost raises an attribute
                modifier by 1 (a partial boost at +4 and above: two partial boosts make +1). One set can't boost the same
                attribute twice.
              </Text>
              <AlternateBoosts id={id} build={view} />
              <VoluntaryFlaws id={id} build={view} />
            </>
          )}
          {step.key === 'equipment' && sheet?.result !== undefined && <Equipment id={id} inventory={sheet.result.inventory} level={1} />}
          {step.key === 'details' && <Details id={id} build={view} onFinish={() => void finish()} />}
          {step.groups.length > 0 && (
            <SlotPicker
              key={step.key}
              characterId={id}
              slots={step.slots}
              revision={view}
              save={false}
              emptyText={step.key === 'heritage' ? 'Choose an ancestry first.' : 'Nothing to choose here for this character.'}
              listHeight={380}
            />
          )}
        </Stack>
      )}
      <Group justify="space-between">
        <Button variant="default" disabled={active === 0} onClick={() => setActive(active - 1)}>
          Back
        </Button>
        {active < steps.length - 1 && <Button onClick={() => setActive(active + 1)}>Next: {steps[active + 1]?.label}</Button>}
      </Group>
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
  );
}
