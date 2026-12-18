import { Alert, Badge, Button, Group, NumberInput, ScrollArea, Switch, Table, Text, TextInput } from '@mantine/core';
import { useEffect, useState } from 'react';

import type { ShopItemView } from '../../engine/inventory-view';
import { engineClient, useApp } from '../../state/app-store';
import { EntryName } from '../EntryDetail';

/**
 * Items (and kits) from the character's books and homebrew, to buy (paid from the purse, change made) or add free.
 * `save`: write the file at once (the sheet) or leave it to the page (the wizard saves at the end).
 */
export function ShopPanel({
  characterId,
  coinValue,
  level,
  save,
  revision,
  height = 360,
}: {
  readonly characterId: string;
  readonly coinValue: number;
  readonly level: number;
  readonly save: boolean;
  readonly revision: unknown;
  readonly height?: number;
}) {
  const edit = useApp((state) => state.edit);
  const [query, setQuery] = useState('');
  const [upToLevel, setUpToLevel] = useState(true);
  const [items, setItems] = useState<ReadonlyArray<ShopItemView>>([]);
  const [total, setTotal] = useState(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [error, setError] = useState<string>();
  const [added, setAdded] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      engineClient()
        .call('shop', characterId, query, upToLevel ? level : undefined)
        .then(
          (found) => {
            if (!cancelled) {
              setItems(found.items);
              setTotal(found.total);
            }
          },
          (caught: unknown) => !cancelled && setError(caught instanceof Error ? caught.message : String(caught)),
        );
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [characterId, query, upToLevel, level, revision]);

  const add = async (item: ShopItemView, buy: boolean): Promise<void> => {
    setError(undefined);
    const kit = item.kind === 'kit';
    const patch = kit
      ? { field: buy ? 'buyKit' : 'giftKit', kit: item.id }
      : { field: buy ? 'buyItem' : 'giftItem', item: item.id, quantity: Math.max(1, quantity) };

    try {
      await edit(characterId, patch as never, { save });
      setAdded(`${buy ? 'Bought' : 'Added'} ${kit ? '' : `${Math.max(1, quantity)} × `}${item.name}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <div>
      <Group gap="xs" mb={6} wrap="nowrap">
        <TextInput size="xs" placeholder="Search items…" value={query} onChange={(event) => setQuery(event.currentTarget.value)} aria-label="Search items" style={{ flex: 1 }} />
        <NumberInput size="xs" w={80} min={1} max={999} value={quantity} onChange={(value) => setQuantity(typeof value === 'number' ? value : 1)} aria-label="Quantity" />
        <Switch size="xs" label={`Level ≤ ${level}`} checked={upToLevel} onChange={(event) => setUpToLevel(event.currentTarget.checked)} />
      </Group>
      {error !== undefined && (
        <Alert color="red" p="xs" mb={6} withCloseButton onClose={() => setError(undefined)} title="Not allowed">
          {error}
        </Alert>
      )}
      {added !== undefined && (
        <Text size="xs" c="teal" mb={4}>
          {added}
        </Text>
      )}
      <ScrollArea h={height}>
        <Table striped highlightOnHover verticalSpacing={2} fz="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Item</Table.Th>
              <Table.Th>Lvl</Table.Th>
              <Table.Th>Price</Table.Th>
              <Table.Th>Bulk</Table.Th>
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.map((item) => (
              <Table.Tr key={item.id} data-item={item.name}>
                <Table.Td>
                  <Group gap={4} wrap="nowrap">
                    <EntryName characterId={characterId} contentId={item.id} name={item.name} />
                    {item.kind === 'kit' && <Badge size="xs">kit</Badge>}
                    {item.homebrew && (
                      <Badge size="xs" color="grape" variant="light">
                        Homebrew
                      </Badge>
                    )}
                    {item.rarity !== 'common' && (
                      <Badge size="xs" color="orange" variant="light">
                        {item.rarity}
                      </Badge>
                    )}
                  </Group>
                </Table.Td>
                <Table.Td>{item.level}</Table.Td>
                <Table.Td>{item.priceText}</Table.Td>
                <Table.Td>{item.bulk}</Table.Td>
                <Table.Td>
                  <Group gap={4} wrap="nowrap" justify="flex-end">
                    <Button
                      size="compact-xs"
                      variant="light"
                      disabled={item.price * (item.kind === 'kit' ? 1 : Math.max(1, quantity)) > coinValue}
                      onClick={() => void add(item, true)}
                      aria-label={`Buy ${item.name}`}
                    >
                      Buy
                    </Button>
                    <Button size="compact-xs" variant="subtle" onClick={() => void add(item, false)} aria-label={`Add ${item.name}`} title="Add without paying (loot, a gift)">
                      Add
                    </Button>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea>
      <Text size="xs" c="dimmed" mt={4}>
        {total > items.length ? `Showing ${items.length} of ${total}; search to narrow.` : `${total} items.`}
      </Text>
    </div>
  );
}
