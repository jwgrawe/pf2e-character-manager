/**
 * The sheet's header numbers, by weight: Hit Points and Armor Class largest, then the saves and Perception as a group,
 * then the secondary numbers (DCs, Speed) and, smallest, the attribute modifiers. Shared by the sheet and play mode.
 * Every number opens its breakdown.
 */
import { Box, Group, Stack, Text } from '@mantine/core';

import type { SheetView, StatView } from '../../engine/sheet-view';
import { StatNumber } from '../StatNumber';

export interface VitalsHitPoints {
  readonly current: number | undefined;
  readonly temp: number;
}

function Labelled({ stat, caption, size, title }: { readonly stat: StatView; readonly caption: string; readonly size: string; readonly title?: string }) {
  return (
    <Stack gap={0} align="center" title={title}>
      <StatNumber stat={stat} size={size} />
      <Text size="xs" c="dimmed" lh={1.2}>
        {caption}
      </Text>
    </Stack>
  );
}

const SAVE_CAPTIONS: Readonly<Record<string, string>> = { 'save:fortitude': 'Fort', 'save:reflex': 'Ref', 'save:will': 'Will' };

export function Vitals({ view, hitPoints }: { readonly view: SheetView; readonly hitPoints: VitalsHitPoints | undefined }) {
  const current = hitPoints?.current;
  const max = view.hp.total;
  const low = current !== undefined && max !== undefined && current <= max / 4;
  const secondary: Array<[StatView, string]> = [
    ...(view.classDc === undefined ? [] : [[view.classDc, 'Class DC'] as [StatView, string]]),
    ...view.spellcasting.map((entry): [StatView, string] => [entry.dc, `${entry.label} DC`]),
    ...view.spellcasting.slice(0, 1).map((entry): [StatView, string] => [entry.attack, 'Spell attack']),
    ...(view.speed === undefined ? [] : [[view.speed, 'Speed'] as [StatView, string]]),
  ];

  return (
    <Group className="vitals" gap="sm" wrap="wrap" align="stretch" data-testid="vitals">
      <Box className="vital vital-hp" data-low={low} data-testid="hit-points">
        <Group gap={4} align="baseline" wrap="nowrap" justify="center">
          {current === undefined ? (
            <StatNumber stat={view.hp} size="2rem" />
          ) : (
            <>
              <Text fz="2rem" fw={800} lh={1} c={low ? 'red' : 'inherit'}>
                {current}
              </Text>
              <Text c="dimmed">/</Text>
              <StatNumber stat={view.hp} size="1.1rem" />
            </>
          )}
        </Group>
        <Text size="xs" c="dimmed" ta="center">
          Hit Points
          {hitPoints !== undefined && hitPoints.temp > 0 && (
            <Text span size="xs" c="blue" fw={700}>
              {' '}
              +{hitPoints.temp} temp
            </Text>
          )}
        </Text>
      </Box>
      <Box className="vital vital-ac">
        <Labelled stat={view.ac} caption="Armor Class" size="2rem" />
      </Box>
      <Group className="vital vital-group" gap="md" wrap="nowrap">
        {view.saves.map((save) => (
          <Labelled key={save.key} stat={save} caption={SAVE_CAPTIONS[save.key] ?? save.label} title={save.label} size="1.45rem" />
        ))}
        <span className="vital-divider" />
        <Labelled stat={view.perception} caption="Perception" size="1.45rem" />
      </Group>
      <Group className="vital vital-secondary" gap="md" wrap="wrap" style={{ flex: 1 }} justify="space-around">
        {secondary.map(([stat, caption]) => (
          <Labelled key={`${stat.key}-${caption}`} stat={stat} caption={caption} size="1.05rem" />
        ))}
      </Group>
      <Group className="vital vital-attributes" gap={10} wrap="nowrap" title="Attribute modifiers">
        {view.attributes.map((attribute) => (
          <Stack key={attribute.key} gap={0} align="center">
            <StatNumber stat={attribute} size="0.95rem" />
            <Text size="10px" c="dimmed" tt="uppercase" lh={1.2} title={attribute.label}>
              {attribute.key.replace('attribute:', '')}
            </Text>
          </Stack>
        ))}
      </Group>
    </Group>
  );
}
