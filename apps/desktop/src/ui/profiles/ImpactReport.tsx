import { Alert, Badge, Button, Card, Group, List, Modal, ScrollArea, Stack, Table, Text } from '@mantine/core';

import type { CharacterImpact, NumberChange, ProfileImpact } from '../../engine/desktop-engine';

function value(change: NumberChange, side: 'before' | 'after'): string {
  const number = change[side];

  return number === undefined ? '—' : String(number);
}

function CharacterReport({ impact }: { readonly impact: CharacterImpact }) {
  return (
    <Card withBorder p="xs" data-impact={impact.name}>
      <Group justify="space-between" mb={4}>
        <Text fw={600}>
          {impact.name} <Text span c="dimmed" size="sm">level {impact.level}</Text>
        </Text>
        {impact.unchanged ? (
          <Badge color="gray" variant="light">
            No changes
          </Badge>
        ) : impact.broken.length > 0 ? (
          <Badge color="red" variant="light">
            {impact.broken.length} pick{impact.broken.length === 1 ? '' : 's'} to re-select
          </Badge>
        ) : (
          <Badge color="teal" variant="light">
            Changes
          </Badge>
        )}
      </Group>
      {impact.broken.length > 0 && (
        <>
          <Text size="xs" fw={600} c="red">
            Needs re-selection
          </Text>
          <List size="xs" mb={4}>
            {impact.broken.map((line) => (
              <List.Item key={line}>{line}</List.Item>
            ))}
          </List>
        </>
      )}
      {impact.numbers.length > 0 && (
        <Table withRowBorders={false} verticalSpacing={0} horizontalSpacing="xs" fz="xs" mb={4}>
          <Table.Tbody>
            {impact.numbers.map((change) => (
              <Table.Tr key={change.key}>
                <Table.Td>{change.label}</Table.Td>
                <Table.Td ta="right" c="dimmed">
                  {value(change, 'before')}
                </Table.Td>
                <Table.Td ta="center">→</Table.Td>
                <Table.Td fw={600}>{value(change, 'after')}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      {impact.gained.length > 0 && (
        <>
          <Text size="xs" fw={600} c="teal">
            New choices
          </Text>
          <List size="xs" mb={4}>
            {impact.gained.map((line) => (
              <List.Item key={line}>{line}</List.Item>
            ))}
          </List>
        </>
      )}
      {impact.lost.length > 0 && (
        <>
          <Text size="xs" fw={600} c="orange">
            Choices that go away (their picks are kept for if they come back)
          </Text>
          <List size="xs" mb={4}>
            {impact.lost.map((line) => (
              <List.Item key={line}>{line}</List.Item>
            ))}
          </List>
        </>
      )}
      {impact.issues.length > 0 && (
        <>
          <Text size="xs" fw={600} c="orange">
            New problems
          </Text>
          <List size="xs">
            {impact.issues.map((line) => (
              <List.Item key={line}>{line}</List.Item>
            ))}
          </List>
        </>
      )}
    </Card>
  );
}

/**
 * The impact check before a profile change is saved: what it does to each character, worked out in full under the
 * proposed profile in the engine worker. The user confirms or cancels.
 */
export function ImpactModal({
  title,
  impact,
  confirmLabel,
  working,
  onConfirm,
  onCancel,
}: {
  readonly title: string;
  readonly impact: ProfileImpact;
  readonly confirmLabel: string;
  readonly working: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  const broken = impact.characters.filter((character) => character.broken.length > 0).length;
  const changed = impact.characters.filter((character) => !character.unchanged).length;

  return (
    <Modal opened onClose={onCancel} title={title} size="lg" centered data-testid="impact-modal">
      <Stack gap="sm">
        <Text size="sm">
          Checked {impact.characters.length} character{impact.characters.length === 1 ? '' : 's'} in {Math.round(impact.ms)} ms:{' '}
          {changed === 0
            ? 'nothing changes for any of them.'
            : `${changed === impact.characters.length ? (changed === 1 ? 'it changes' : 'all of them change') : `${changed} of them change`}${broken > 0 ? `; ${broken} ${broken === 1 ? 'has' : 'have'} picks that need re-selection` : ''}.`}
        </Text>
        {broken > 0 && (
          <Alert color="red" p="xs">
            Picks that need re-selection stay in the character files and are flagged on their build pages. Nothing is
            deleted.
          </Alert>
        )}
        <ScrollArea.Autosize mah={460}>
          <Stack gap="xs">
            {impact.characters.map((character) => (
              <CharacterReport key={character.id} impact={character} />
            ))}
          </Stack>
        </ScrollArea.Autosize>
        <Group justify="flex-end">
          <Button variant="default" onClick={onCancel}>
            Cancel
          </Button>
          <Button color={broken > 0 ? 'orange' : 'teal'} loading={working} onClick={onConfirm} data-testid="impact-confirm">
            {confirmLabel}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
