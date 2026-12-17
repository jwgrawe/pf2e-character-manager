import { Button, Card, Drawer, Group, Stack, Text } from '@mantine/core';
import { useState } from 'react';

import type { StatView } from '../../engine/sheet-view';
import { useApp } from '../../state/app-store';
import { Sheet } from '../SheetPage';
import { StatNumber } from '../StatNumber';

function Cell({ stat, caption }: { readonly stat: StatView | undefined; readonly caption: string }) {
  return (
    <Stack gap={0} align="center" miw={44}>
      {stat === undefined ? <Text fw={700}>—</Text> : <StatNumber stat={stat} />}
      <Text size="xs" c="dimmed" tt="uppercase" title={stat?.label ?? caption}>
        {caption}
      </Text>
    </Stack>
  );
}

/**
 * The build's key numbers, worked out live as choices are made (attributes, HP, AC, saves, Perception), and a drawer
 * with the whole sheet.
 */
export function LiveStrip({ id }: { readonly id: string }) {
  const sheet = useApp((state) => state.sheets[id]);
  const [open, setOpen] = useState(false);
  const view = sheet?.result?.view;

  if (view === undefined) {
    return (
      <Card withBorder p="xs">
        <Text size="sm" c={sheet?.status === 'failed' ? 'red' : 'dimmed'}>
          {sheet?.status === 'failed' ? `The sheet could not be worked out: ${sheet.error}` : 'Working out the sheet…'}
        </Text>
      </Card>
    );
  }

  const save = (key: string): StatView | undefined => view.saves.find((each) => each.key.endsWith(key));

  return (
    <Card withBorder p="xs" data-testid="live-strip">
      <Group justify="space-between" wrap="nowrap">
        <Group gap="md" wrap="nowrap">
          {view.attributes.map((attribute) => (
            <Cell key={attribute.key} stat={attribute} caption={attribute.key.replace('attribute:', '')} />
          ))}
          <Cell stat={view.hp} caption="HP" />
          <Cell stat={view.ac} caption="AC" />
          <Cell stat={save('fortitude')} caption="Fort" />
          <Cell stat={save('reflex')} caption="Ref" />
          <Cell stat={save('will')} caption="Will" />
          <Cell stat={view.perception} caption="Per" />
        </Group>
        <Button size="compact-sm" variant="light" onClick={() => setOpen(true)}>
          Full sheet
        </Button>
      </Group>
      <Drawer opened={open} onClose={() => setOpen(false)} position="right" size="80%" title="Live sheet">
        {sheet?.result !== undefined && <Sheet view={view} result={sheet.result} />}
      </Drawer>
    </Card>
  );
}
