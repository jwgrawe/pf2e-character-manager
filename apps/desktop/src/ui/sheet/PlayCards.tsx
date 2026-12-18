import { Alert, Badge, Card, Group, SegmentedControl, Stack, Switch, Table, Text, Title, UnstyledButton } from '@mantine/core';
import { useState } from 'react';

import type { SpellListView, ToggleView } from '../../engine/inventory-view';
import { useApp } from '../../state/app-store';
import { EntryDetailModal } from '../EntryDetail';

/**
 * Modes and options the character's build and gear offer (a feat's stance, an item's daily mode): each toggle is play
 * state, saved at once, and the sheet's numbers follow it. The switch turns it on and off; its name opens the rules
 * text of the entry that has it, like every other content name.
 */
export function ModesCard({ id, toggles }: { readonly id: string; readonly toggles: ReadonlyArray<ToggleView> }) {
  const playEdit = useApp((state) => state.playEdit);
  const [error, setError] = useState<string>();
  const [shown, setShown] = useState<ToggleView>();

  if (toggles.length === 0) {
    return null;
  }

  const set = async (toggle: ToggleView, on: boolean, suboption: string | undefined): Promise<void> => {
    setError(undefined);

    try {
      await playEdit(id, {
        field: 'setToggle',
        toggle: toggle.key,
        state: suboption === undefined ? { on } : { on, suboption },
      } as never);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <Card withBorder p="sm" data-testid="modes">
      <Text className="card-title" mb={6}>
        Modes &amp; options
      </Text>
      {error !== undefined && (
        <Alert color="red" p="xs" mb="xs" withCloseButton onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      <Stack gap="xs">
        {toggles.map((toggle) => (
          <Stack key={toggle.key} gap={4} data-toggle={toggle.label}>
            <Group justify="space-between" wrap="nowrap">
              <Group gap={8} wrap="nowrap">
                <Switch
                  size="xs"
                  checked={toggle.on}
                  aria-label={toggle.label}
                  onChange={(event) => void set(toggle, event.currentTarget.checked, toggle.suboption)}
                />
                <UnstyledButton className="entry-name toggle-name" onClick={() => setShown(toggle)} aria-label={`${toggle.label}: rules text of ${toggle.entryName}`} title={`Rules text: ${toggle.entryName}`}>
                  <Text size="sm" span>
                    {toggle.label}
                  </Text>
                </UnstyledButton>
              </Group>
              {toggle.fromItem && (
                <Badge size="xs" variant="outline" color="gray">
                  item
                </Badge>
              )}
            </Group>
            {toggle.suboptions.length > 0 && (
              <SegmentedControl
                size="xs"
                fullWidth
                value={toggle.suboption ?? ''}
                data={toggle.suboptions.map((option) => ({ value: option.value, label: option.label }))}
                onChange={(value) => void set(toggle, true, value)}
                aria-label={`${toggle.label} option`}
              />
            )}
          </Stack>
        ))}
      </Stack>
      {shown !== undefined && <EntryDetailModal characterId={id} contentId={shown.entry} name={shown.entryName} onClose={() => setShown(undefined)} />}
    </Card>
  );
}

/** The character's spells: what each prepared slot holds, and innate spells. Preparing is done on the build page. */
export function SpellsCard({ spells, onPrepare }: { readonly spells: ReadonlyArray<SpellListView>; readonly onPrepare?: () => void }) {
  if (spells.length === 0) {
    return null;
  }

  return (
    <Card withBorder data-testid="spells">
      <Group justify="space-between" mb="xs">
        <Title order={5}>Spells</Title>
        {onPrepare !== undefined && (
          <Text size="xs" c="blue" style={{ cursor: 'pointer' }} onClick={onPrepare} role="button" tabIndex={0} onKeyDown={(event) => event.key === 'Enter' && onPrepare()}>
            Prepare…
          </Text>
        )}
      </Group>
      <Stack gap="sm">
        {spells.map((list) => (
          <div key={`${list.kind}:${list.entry}`}>
            <Text size="xs" c="dimmed" tt="capitalize">
              {list.entry} · {list.tradition} · {list.kind}
            </Text>
            <Table verticalSpacing={1} fz="sm">
              <Table.Tbody>
                {list.spells.map((spell) => (
                  <Table.Tr key={spell.slot}>
                    <Table.Td w={70}>
                      <Text size="xs" c="dimmed">
                        {spell.rank}
                      </Text>
                    </Table.Td>
                    <Table.Td>{spell.name ?? <Text size="sm" c="dimmed">— empty —</Text>}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </div>
        ))}
      </Stack>
    </Card>
  );
}
