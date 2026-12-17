/**
 * Where items are kept (ADR 0013): on the character (worn, held, stowed, in containers) or in named storage locations
 * that are not carried (a house, a ship, the party wagon). Moving an item between places (all of a stack or part of it),
 * into or out of a container, and coins between places. Bulk counts only what is carried; a location shows what it
 * holds and what it is worth. Every change is a character edit, saved at once, refused with a reason when not allowed.
 */
import { Button, Group, Modal, NumberInput, Select, Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';

import type { CoinsView, InventoryView, ItemLineView } from '../../engine/inventory-view';
import { priceText } from '../../engine/inventory-view';

/** Where something is: undefined is on the character, otherwise a storage location's id. */
export type Place = string | undefined;

export const ON_PERSON = 'person';

export function placeName(inventory: InventoryView, place: Place): string {
  return place === undefined ? 'On person' : (inventory.locations.find((location) => location.id === place)?.name ?? 'Unknown location');
}

export function coinsLabel(coins: CoinsView): string {
  const parts = [coins.pp > 0 ? `${coins.pp} pp` : '', coins.gp > 0 ? `${coins.gp} gp` : '', coins.sp > 0 ? `${coins.sp} sp` : '', coins.cp > 0 ? `${coins.cp} cp` : ''].filter((part) => part !== '');

  return parts.length === 0 ? 'no coins' : parts.join(' ');
}

export function worthText(copper: number): string {
  return priceText(copper) === '—' ? '0 gp' : priceText(copper);
}

/** Moves one line: to another place (all or part of the stack), or into or out of a container on the person. */
export function MoveItemModal({
  inventory,
  item,
  from,
  run,
  onClose,
}: {
  readonly inventory: InventoryView;
  readonly item: ItemLineView;
  readonly from: Place;
  readonly run: (patch: object) => Promise<boolean>;
  readonly onClose: () => void;
}) {
  const containers = from === undefined ? inventory.items.filter((line) => line.isContainer && line.id !== item.id && line.containerId !== item.id) : [];
  const targets = [
    ...(from === undefined ? [] : [{ value: `place:${ON_PERSON}`, label: 'On person (stowed)' }]),
    ...inventory.locations.filter((location) => location.id !== from).map((location) => ({ value: `place:${location.id}`, label: location.name })),
    ...(from === undefined && item.containerId !== undefined ? [{ value: 'out', label: `Out of ${item.container ?? 'its container'}` }] : []),
    ...containers.filter((line) => line.id !== item.containerId).map((line) => ({ value: `into:${line.id}`, label: `Into ${line.name}` })),
  ];
  const [target, setTarget] = useState<string | null>(targets[0]?.value ?? null);
  const [quantity, setQuantity] = useState(item.quantity);
  const toPlace = target?.startsWith('place:') === true;

  const move = async (): Promise<void> => {
    if (target === null) {
      return;
    }

    let patch: object;

    if (target === 'out') {
      patch = { field: 'moveItem', id: item.id };
    } else if (target.startsWith('into:')) {
      patch = { field: 'moveItem', id: item.id, container: target.slice('into:'.length) };
    } else {
      const to = target.slice('place:'.length);
      const part = quantity < item.quantity;

      patch = {
        field: 'relocateItem',
        id: item.id,
        ...(from === undefined ? {} : { from }),
        ...(to === ON_PERSON ? {} : { to }),
        ...(part ? { quantity, splitId: crypto.randomUUID() } : {}),
      };
    }

    if (await run(patch)) {
      onClose();
    }
  };

  return (
    <Modal opened onClose={onClose} title={`Move ${item.name}`} centered size="sm">
      <Stack gap="sm">
        {targets.length === 0 ? (
          <Text size="sm" c="dimmed">
            There is nowhere else to put it. Add a storage location, or a container, first.
          </Text>
        ) : (
          <Select label="To" data={targets} value={target} onChange={setTarget} allowDeselect={false} data-testid="move-target" />
        )}
        {toPlace && item.quantity > 1 && (
          <NumberInput label={`How many (of ${item.quantity})`} min={1} max={item.quantity} value={quantity} onChange={(value) => setQuantity(typeof value === 'number' ? value : item.quantity)} data-testid="move-quantity" />
        )}
        {item.isContainer && toPlace && (
          <Text size="xs" c="dimmed">
            What it holds moves with it.
          </Text>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={target === null} onClick={() => void move()} data-testid="move-confirm">
            Move
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

/** Moves coins from one place to another. */
export function MoveCoinsModal({ inventory, from, run, onClose }: { readonly inventory: InventoryView; readonly from: Place; readonly run: (patch: object) => Promise<boolean>; readonly onClose: () => void }) {
  const targets = [
    ...(from === undefined ? [] : [{ value: ON_PERSON, label: 'On person' }]),
    ...inventory.locations.filter((location) => location.id !== from).map((location) => ({ value: location.id, label: location.name })),
  ];
  const [target, setTarget] = useState<string | null>(targets[0]?.value ?? null);
  const [coins, setCoins] = useState({ pp: 0, gp: 0, sp: 0, cp: 0 });
  const held = from === undefined ? inventory.coins : inventory.locations.find((location) => location.id === from)?.coins;

  const move = async (): Promise<void> => {
    if (target === null) {
      return;
    }

    const done = await run({ field: 'relocateCoins', ...(from === undefined ? {} : { from }), ...(target === ON_PERSON ? {} : { to: target }), coins });

    if (done) {
      onClose();
    }
  };

  return (
    <Modal opened onClose={onClose} title={`Move coins from ${placeName(inventory, from)}`} centered size="sm">
      <Stack gap="sm">
        {targets.length === 0 ? (
          <Text size="sm" c="dimmed">
            Add a storage location first.
          </Text>
        ) : (
          <Select label="To" data={targets} value={target} onChange={setTarget} allowDeselect={false} />
        )}
        <Group grow>
          {(['pp', 'gp', 'sp', 'cp'] as const).map((coin) => (
            <NumberInput key={coin} label={`${coin} (of ${held?.[coin] ?? 0})`} min={0} max={held?.[coin] ?? 0} value={coins[coin]} onChange={(value) => setCoins({ ...coins, [coin]: typeof value === 'number' ? value : 0 })} />
          ))}
        </Group>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={target === null} onClick={() => void move()}>
            Move coins
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

/** Adds a storage location, or renames or removes one (removing needs it empty). */
export function LocationModal({
  inventory,
  location,
  run,
  onClose,
  onAdded,
}: {
  readonly inventory: InventoryView;
  /** The location to rename or remove; undefined to add one. */
  readonly location?: string;
  readonly run: (patch: object) => Promise<boolean>;
  readonly onClose: () => void;
  readonly onAdded?: (id: string) => void;
}) {
  const [name, setName] = useState(location === undefined ? '' : placeName(inventory, location));

  const save = async (): Promise<void> => {
    if (location === undefined) {
      const id = crypto.randomUUID();

      if (await run({ field: 'addStorageLocation', id, name: name.trim() })) {
        onAdded?.(id);
        onClose();
      }
    } else if (await run({ field: 'renameStorageLocation', id: location, name: name.trim() })) {
      onClose();
    }
  };

  return (
    <Modal opened onClose={onClose} title={location === undefined ? 'New storage location' : 'Storage location'} centered size="sm">
      <Stack gap="sm">
        <TextInput label="Name" placeholder="House in Absalom, the party wagon…" value={name} maxLength={60} onChange={(event) => setName(event.currentTarget.value)} data-testid="location-name" data-autofocus />
        <Text size="xs" c="dimmed">
          Items kept here are not carried: they count for no Bulk and can&apos;t be invested or used until moved back.
        </Text>
        <Group justify="space-between">
          {location === undefined ? (
            <span />
          ) : (
            <Button
              variant="subtle"
              color="red"
              onClick={() =>
                void run({ field: 'removeStorageLocation', id: location }).then((done) => {
                  if (done) onClose();
                })
              }
            >
              Remove location
            </Button>
          )}
          <Group gap="xs">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={name.trim() === ''} onClick={() => void save()} data-testid="location-save">
              {location === undefined ? 'Add' : 'Rename'}
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}
