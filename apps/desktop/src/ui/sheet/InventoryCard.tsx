import { ActionIcon, Alert, Badge, Button, Card, Checkbox, Group, Modal, NumberInput, Select, Stack, Table, Text, Title } from '@mantine/core';
import { useState } from 'react';

import type { InventoryView, ItemLineView } from '../../engine/inventory-view';
import { useApp } from '../../state/app-store';
import { EntryNoteButton } from '../notes/EntryNote';
import { ShopPanel } from './ShopPanel';

const CARRY_OPTIONS = [
  { value: 'worn', label: 'Worn' },
  { value: 'held-1', label: 'Held (1 hand)' },
  { value: 'held-2', label: 'Held (2 hands)' },
  { value: 'stowed', label: 'Stowed' },
  { value: 'dropped', label: 'Dropped' },
];

function carryValue(item: ItemLineView): string {
  return item.carry === 'held' ? `held-${item.hands ?? 1}` : item.carry;
}

function carryPatch(value: string): { state: string; hands?: number } {
  return value.startsWith('held-') ? { state: 'held', hands: Number(value.slice(5)) } : { state: value };
}

export function coinsText(inventory: InventoryView): string {
  const { pp, gp, sp, cp } = inventory.coins;
  const parts = [pp > 0 ? `${pp} pp` : '', gp > 0 ? `${gp} gp` : '', sp > 0 ? `${sp} sp` : '', cp > 0 ? `${cp} cp` : ''].filter((part) => part !== '');

  return parts.length === 0 ? 'no coins' : parts.join(' ');
}

function CoinsModal({ id, inventory, onClose }: { readonly id: string; readonly inventory: InventoryView; readonly onClose: () => void }) {
  const edit = useApp((state) => state.edit);
  const [coins, setCoins] = useState({ ...inventory.coins });
  const [error, setError] = useState<string>();

  const save = async (): Promise<void> => {
    try {
      await edit(id, { field: 'setCoins', coins: { pp: coins.pp, gp: coins.gp, sp: coins.sp, cp: coins.cp } } as never, { save: true });
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <Modal opened onClose={onClose} title="Coins" centered size="sm">
      <Stack>
        <Group grow>
          {(['pp', 'gp', 'sp', 'cp'] as const).map((coin) => (
            <NumberInput key={coin} label={coin} min={0} value={coins[coin]} onChange={(value) => setCoins({ ...coins, [coin]: typeof value === 'number' ? value : 0 })} />
          ))}
        </Group>
        {error !== undefined && <Alert color="red">{error}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()}>Save coins</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

/**
 * The inventory on the sheet: carry state (worn, held, stowed), investing (against the limit of 10), removing, Bulk
 * against the Strength-based limits, and coins. Each change is saved at once.
 */
export function InventoryCard({
  id,
  inventory,
  level,
  revision,
  notes,
}: {
  readonly id: string;
  readonly inventory: InventoryView;
  readonly level: number;
  readonly revision: unknown;
  /** Notes on inventory lines, by `item:<line id>`. */
  readonly notes?: Readonly<Record<string, string>> | undefined;
}) {
  const edit = useApp((state) => state.edit);
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [editingCoins, setEditingCoins] = useState(false);
  const atLimit = inventory.invested.count >= inventory.invested.max;

  const run = async (patch: object): Promise<void> => {
    setError(undefined);

    try {
      await edit(id, patch as never, { save: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const encumbranceColor = inventory.bulk.encumbrance === 'unencumbered' ? 'teal' : inventory.bulk.encumbrance === 'encumbered' ? 'orange' : 'red';

  return (
    <Card withBorder data-testid="inventory">
      <Group justify="space-between" mb="xs">
        <Title order={5}>Inventory</Title>
        <Button size="compact-xs" variant="light" onClick={() => setAdding(true)}>
          Add item…
        </Button>
      </Group>
      <Group gap="xs" mb="xs">
        <Badge variant="light" color={encumbranceColor} title="Bulk carried / encumbered after / maximum (from Strength)">
          Bulk {inventory.bulk.carried} / {inventory.bulk.encumberedAfter} (max {inventory.bulk.maximum})
          {inventory.bulk.encumbrance === 'unencumbered' ? '' : inventory.bulk.encumbrance === 'encumbered' ? ' · encumbered' : ' · over maximum'}
        </Badge>
        <Badge variant="light" color={atLimit ? 'orange' : 'gray'} data-testid="invested">
          Invested {inventory.invested.count}/{inventory.invested.max}
        </Badge>
        <Button size="compact-xs" variant="subtle" onClick={() => setEditingCoins(true)} title="Edit coins">
          {coinsText(inventory)}
        </Button>
      </Group>
      {error !== undefined && (
        <Alert color="red" p="xs" mb="xs" withCloseButton onClose={() => setError(undefined)} title="Not allowed">
          {error}
        </Alert>
      )}
      {inventory.items.length === 0 && inventory.customItems.length === 0 ? (
        <Text size="sm" c="dimmed">
          Nothing carried.
        </Text>
      ) : (
        <Table verticalSpacing={2} fz="sm">
          <Table.Tbody>
            {inventory.items.map((item) => (
              <Table.Tr key={item.id} data-item={item.name}>
                <Table.Td>
                  <Group gap={4} wrap="nowrap">
                    <Text size="sm" fw={500}>
                      {item.quantity > 1 ? `${item.quantity} × ` : ''}
                      {item.name}
                    </Text>
                    {item.homebrew && (
                      <Badge size="xs" color="grape" variant="light">
                        HB
                      </Badge>
                    )}
                    {notes !== undefined && <EntryNoteButton characterId={id} noteKey={`item:${item.id}`} note={notes[`item:${item.id}`]} subject={item.name} />}
                  </Group>
                  {notes?.[`item:${item.id}`] !== undefined && (
                    <Text size="xs" c="yellow.7" lineClamp={2}>
                      {notes[`item:${item.id}`]}
                    </Text>
                  )}
                  {item.container !== undefined && (
                    <Text size="xs" c="dimmed">
                      in {item.container}
                    </Text>
                  )}
                </Table.Td>
                <Table.Td w={34} title="Bulk">
                  {item.bulk}
                </Table.Td>
                <Table.Td w={140}>
                  {item.container === undefined && (
                    <Select
                      size="xs"
                      data={CARRY_OPTIONS}
                      value={carryValue(item)}
                      allowDeselect={false}
                      aria-label={`How ${item.name} is carried`}
                      onChange={(value) => value !== null && void run({ field: 'carryItem', id: item.id, carry: carryPatch(value) })}
                    />
                  )}
                </Table.Td>
                <Table.Td w={84}>
                  {item.investable && (
                    <Checkbox
                      size="xs"
                      label="Invested"
                      checked={item.invested}
                      disabled={!item.invested && atLimit}
                      title={!item.invested && atLimit ? 'At the investiture limit' : undefined}
                      aria-label={`Invest ${item.name}`}
                      onChange={(event) => void run({ field: 'investItem', id: item.id, invested: event.currentTarget.checked })}
                    />
                  )}
                </Table.Td>
                <Table.Td w={28}>
                  <ActionIcon size="sm" variant="subtle" color="red" aria-label={`Remove ${item.name}`} onClick={() => void run({ field: 'removeItem', id: item.id })}>
                    ×
                  </ActionIcon>
                </Table.Td>
              </Table.Tr>
            ))}
            {inventory.customItems.map((item) => (
              <Table.Tr key={item.id}>
                <Table.Td colSpan={5}>
                  <Text size="sm" c="dimmed">
                    {item.quantity > 1 ? `${item.quantity} × ` : ''}
                    {item.name} (imported, no content matched)
                  </Text>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      <Modal opened={adding} onClose={() => setAdding(false)} title="Add an item" size="xl">
        <ShopPanel characterId={id} coinValue={inventory.coins.value} level={level} save revision={revision} />
      </Modal>
      {editingCoins && <CoinsModal id={id} inventory={inventory} onClose={() => setEditingCoins(false)} />}
    </Card>
  );
}
