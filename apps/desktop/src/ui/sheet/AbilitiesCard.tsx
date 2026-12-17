/**
 * Class abilities and every other action the character has (docs/ux-direction.md): actions, reactions and free actions
 * with their cost glyphs, traits, frequency and uses left, whether each can be used now and why not, and the skill it
 * rolls. All of it comes from the content through the engine's action list; nothing here knows a class. Companions and
 * familiars are listed by name with their notes (custom entries; their stat blocks are not computed yet).
 */
import { Alert, Badge, Button, Card, Checkbox, Group, Loader, Modal, SegmentedControl, Stack, Text, Title, Tooltip, UnstyledButton } from '@mantine/core';
import { useEffect, useState } from 'react';

import type { AbilityView } from '../../engine/abilities-view';
import type { EntryDetailView, SheetResult } from '../../engine/desktop-engine';
import type { StatView } from '../../engine/sheet-view';
import { engineClient } from '../../state/app-store';
import { RichText } from '../RichText';
import { StatNumber } from '../StatNumber';
import { CountPips, usePlayEdit } from './Pips';
import type { Run } from './Pips';

const GLYPHS: Readonly<Record<string, string>> = { one: '◆', two: '◆◆', three: '◆◆◆', reaction: '⟲', free: '◇' };
const COST_WORDS: Readonly<Record<string, string>> = { one: 'one action', two: 'two actions', three: 'three actions', reaction: 'reaction', free: 'free action' };

type Filter = 'encounter' | 'exploration' | 'downtime' | 'all';

function AbilityDetail({ characterId, ability, onClose }: { readonly characterId: string; readonly ability: AbilityView; readonly onClose: () => void }) {
  const [detail, setDetail] = useState<EntryDetailView | null>();

  useEffect(() => {
    let live = true;

    void engineClient()
      .call('detail', characterId, ability.id)
      .then((found) => live && setDetail(found ?? null))
      .catch(() => live && setDetail(null));

    return () => {
      live = false;
    };
  }, [characterId, ability.id]);

  return (
    <Modal opened onClose={onClose} size="lg" title={<Title order={4}>{ability.name}</Title>} data-testid="ability-detail">
      <Stack gap={6}>
        <Group gap={4}>
          {ability.cost !== undefined && <Badge variant="outline">{COST_WORDS[ability.cost] ?? ability.cost}</Badge>}
          {ability.traits.map((trait) => (
            <Badge key={trait} size="xs" variant="light" color="gray">
              {trait}
            </Badge>
          ))}
        </Group>
        {ability.from !== undefined && (
          <Text size="xs" c="dimmed">
            From {ability.from}
          </Text>
        )}
        {ability.frequency !== undefined && (
          <Text size="sm">
            <b>Frequency</b> {ability.frequency}
          </Text>
        )}
        {ability.reasons.length > 0 && (
          <Alert color={ability.status === 'unavailable' ? 'red' : 'yellow'} p="xs">
            {ability.reasons.join('; ')}
          </Alert>
        )}
        {detail === undefined && <Loader size="sm" />}
        {detail !== undefined && detail !== null && <RichText blocks={detail.description} />}
      </Stack>
    </Modal>
  );
}

/**
 * The abilities card. `run` (play mode) makes a use spendable; without it the card is read-only. The list is read again
 * whenever the character changes (`result`).
 */
export function AbilitiesCard({ id, result, run, bare = false }: { readonly id: string; readonly result: SheetResult; readonly run?: Run; readonly bare?: boolean }) {
  const [abilities, setAbilities] = useState<ReadonlyArray<AbilityView>>();
  const [error, setError] = useState<string>();
  const [filter, setFilter] = useState<Filter>('encounter');
  const [everyone, setEveryone] = useState(false);
  const [shown, setShown] = useState<AbilityView>();
  const edit = usePlayEdit(id, run ?? (async () => undefined));

  useEffect(() => {
    let live = true;

    void engineClient()
      .call('abilities', id)
      .then((found) => live && setAbilities(found))
      .catch((caught: unknown) => live && setError(caught instanceof Error ? caught.message : String(caught)));

    return () => {
      live = false;
    };
  }, [id, result]);

  const stats = new Map<string, StatView>([result.view.perception, ...result.view.skills].map((stat) => [stat.key, stat]));
  const companions = [
    ...result.companions,
    ...result.extras.customEntries.filter((entry) => entry.kind === 'companion' || entry.kind === 'familiar'),
  ];
  const listed = (abilities ?? []).filter(
    (ability) => (everyone || ability.origin === 'granted' || ability.origin === 'item') && (filter === 'all' || ability.modes.includes(filter)),
  );

  const body = (
    <Stack gap={4}>
      <Group justify="space-between" wrap="nowrap" gap={4}>
        <SegmentedControl
          size="xs"
          value={filter}
          onChange={(value) => setFilter(value as Filter)}
          data={[
            { value: 'encounter', label: 'Encounter' },
            { value: 'exploration', label: 'Exploration' },
            { value: 'downtime', label: 'Downtime' },
            { value: 'all', label: 'All' },
          ]}
          aria-label="Actions used in"
        />
        <Checkbox size="xs" label="Basic & skill" checked={everyone} onChange={(event) => setEveryone(event.currentTarget.checked)} />
      </Group>
      {error !== undefined && (
        <Alert color="red" p="xs">
          {error}
        </Alert>
      )}
      {abilities === undefined && error === undefined && <Loader size="xs" />}
      {abilities !== undefined && listed.length === 0 && (
        <Text size="sm" c="dimmed">
          {everyone ? 'No actions in this mode.' : 'No actions from feats, features or items in this mode. Tick “Basic & skill” for the rest.'}
        </Text>
      )}
      {listed.map((ability) => {
        const roll = ability.roll === undefined ? undefined : stats.get(ability.roll.key);

        return (
          <Group key={ability.id} justify="space-between" wrap="nowrap" gap={4} data-ability={ability.name} data-status={ability.status} opacity={ability.status === 'unavailable' ? 0.55 : 1}>
            <UnstyledButton onClick={() => setShown(ability)} style={{ minWidth: 0 }} title={ability.reasons.join('; ') || 'Details'}>
              <Text size="sm" truncate>
                <Text span size="xs" c="dimmed" mr={4} aria-label={ability.cost === undefined ? 'passive' : COST_WORDS[ability.cost]}>
                  {ability.cost === undefined ? '·' : (GLYPHS[ability.cost] ?? ability.cost)}
                </Text>
                {ability.name}
                {ability.status === 'conditional' && (
                  <Text span c="yellow" ml={4} size="xs">
                    ◆?
                  </Text>
                )}
              </Text>
            </UnstyledButton>
            <Group gap={4} wrap="nowrap">
              {ability.traits.slice(0, 2).map((trait) => (
                <Badge key={trait} size="xs" variant="light" color="gray">
                  {trait}
                </Badge>
              ))}
              {roll !== undefined && <StatNumber stat={roll} />}
              {ability.uses !== undefined && run !== undefined && <CountPips id={id} count={ability.uses} label={`${ability.name} use`} kind="use" run={run} />}
              {(ability.uses === undefined || run === undefined) && ability.frequency !== undefined && (
                <Tooltip label={`Frequency: ${ability.frequency}`}>
                  <Text size="xs" c="dimmed">
                    {ability.uses === undefined ? ability.frequency : `${ability.uses.held}/${ability.uses.max} left`}
                  </Text>
                </Tooltip>
              )}
              {ability.uses !== undefined && run !== undefined && (
                <Button size="compact-xs" variant="light" disabled={ability.uses.held === 0} onClick={() => void edit(ability.name, { field: 'spendUse', use: ability.uses?.key })}>
                  Use
                </Button>
              )}
            </Group>
          </Group>
        );
      })}
      {companions.length > 0 && (
        <Stack gap={2} mt={6} data-testid="companions">
          <Text size="xs" fw={600} c="dimmed">
            Companions &amp; familiars
          </Text>
          {companions.map((entry) => (
            <Group key={entry.id} gap={6} wrap="nowrap" data-companion={entry.name}>
              <Badge size="xs" variant="light" color="teal">
                {entry.kind}
              </Badge>
              <Text size="sm" fw={600}>
                {entry.name}
              </Text>
              <Text size="xs" c="dimmed" truncate>
                {entry.text}
              </Text>
            </Group>
          ))}
        </Stack>
      )}
      {shown !== undefined && <AbilityDetail characterId={id} ability={shown} onClose={() => setShown(undefined)} />}
    </Stack>
  );

  if (bare) {
    return body;
  }

  return (
    <Card withBorder p="sm" data-testid="abilities">
      <Text className="card-title" mb={6}>
        Actions &amp; abilities
      </Text>
      {body}
    </Card>
  );
}
