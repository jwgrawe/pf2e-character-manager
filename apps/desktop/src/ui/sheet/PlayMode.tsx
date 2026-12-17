/**
 * Play mode: the character at the table, kept apart from building it. Everything used in play is in reach at
 * 1280×800 without scrolling: the header numbers (Hit Points, AC, saves, Perception first), damage, healing and
 * temporary Hit Points with the character's weaknesses and resistances applied by the engine, the death track with
 * recovery checks, conditions with what they do to the numbers, hero and focus points, Strikes, item modes, per-day
 * uses and extra tracked resources, and tabs for the long lists (spells with their slots, skills, items, the
 * session's log). Rest, daily preparations, undo and redo are in the bar above. Every edit goes through the engine's
 * play service, which refuses what the rules don't allow; refusals are shown, never dropped.
 */
import { ActionIcon, Alert, Badge, Button, Card, Grid, Group, NumberInput, ScrollArea, Select, Stack, Tabs, Text, Title, Tooltip, UnstyledButton } from '@mantine/core';
import type { PlayCommand } from '@pioneer/character/domain';
import { useState } from 'react';

import type { SheetResult } from '../../engine/desktop-engine';
import type { CastableSpellView, CastingEntryView, CountView, PlayView, UseView } from '../../engine/play-view';
import { useApp } from '../../state/app-store';
import { DailyPreparationsModal } from './DailyPreparationsModal';
import { ModesCard } from './PlayCards';
import { Skills, Strikes } from './StatBlocks';
import { TrackersModal } from './TrackersModal';
import { Vitals } from './Vitals';

const DAMAGE_TYPES = [
  'bludgeoning',
  'piercing',
  'slashing',
  'acid',
  'cold',
  'electricity',
  'fire',
  'sonic',
  'vitality',
  'void',
  'force',
  'spirit',
  'mental',
  'poison',
  'bleed',
  'precision',
];

/** Runs one edit, showing a refusal instead of dropping it. */
type Run = (label: string, action: () => Promise<unknown>) => Promise<void>;

/** One play edit by command (the engine validates it). */
function usePlayEdit(id: string, run: Run): (label: string, command: Record<string, unknown>) => Promise<void> {
  const playEdit = useApp((state) => state.playEdit);

  return (label, command) => run(label, () => playEdit(id, command as unknown as PlayCommand));
}

/**
 * A row of pips, filled for what is held. With `onPip`, a pip is a button: a filled one spends, an empty one gives
 * back (so a spontaneous caster can spend a slot of any rank, and a point can be set by hand).
 */
function Pips({ held, max, label, onPip }: { readonly held: number; readonly max: number; readonly label: string; readonly onPip?: (filled: boolean) => void }) {
  if (max > 10) {
    return (
      <Text size="sm" fw={700} aria-label={`${label}: ${held} of ${max}`} role="group" data-held={held}>
        {held}/{max}
      </Text>
    );
  }

  return (
    <Group gap={3} wrap="nowrap" aria-label={`${label}: ${held} of ${max}`} data-held={held} role="group">
      {Array.from({ length: max }, (_unused, index) => (
        <UnstyledButton
          key={index}
          className={`pip${index < held ? ' held' : ''}`}
          disabled={onPip === undefined}
          aria-label={index < held ? `Spend ${label}` : `Give back ${label}`}
          title={onPip === undefined ? undefined : index < held ? 'Spend one' : 'Give one back'}
          onClick={() => onPip?.(index < held)}
        />
      ))}
    </Group>
  );
}

function Stepper({ label, value, max, onChange }: { readonly label: string; readonly value: number; readonly max: number; readonly onChange: (value: number) => void }) {
  return (
    <Stack gap={0} align="center">
      <Group gap={2} wrap="nowrap">
        <ActionIcon size="xs" variant="default" aria-label={`Lower ${label}`} disabled={value <= 0} onClick={() => onChange(value - 1)}>
          −
        </ActionIcon>
        <Text fw={700} w={16} ta="center" c={value > 0 ? 'red' : 'inherit'} data-testid={`${label.toLowerCase()}-value`}>
          {value}
        </Text>
        <ActionIcon size="xs" variant="default" aria-label={`Raise ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>
          +
        </ActionIcon>
      </Group>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
    </Stack>
  );
}

function Defences({ play }: { readonly play: PlayView }) {
  const { weaknesses, resistances, immunities } = play.defences;
  const situational = (when: string | undefined): string => (when === undefined ? '' : ' ◆');
  const where = (source: string, when: string | undefined): string => (when === undefined ? source : `${source}, ${when}`);

  if (weaknesses.length + resistances.length + immunities.length === 0) {
    return null;
  }

  return (
    <Group gap={4}>
      {weaknesses.map((line) => (
        <Badge key={`w-${line.type}-${line.source}`} size="sm" color="red" variant="light" title={where(line.source, line.when)}>
          Weak {line.type} {line.value}
          {situational(line.when)}
        </Badge>
      ))}
      {resistances.map((line) => (
        <Badge key={`r-${line.type}-${line.source}`} size="sm" color="teal" variant="light" title={where(line.source, line.when)}>
          Resist {line.type} {line.value}
          {situational(line.when)}
        </Badge>
      ))}
      {immunities.map((line) => (
        <Badge key={`i-${line.type}-${line.source}`} size="sm" color="gray" variant="light" title={line.source}>
          Immune {line.type}
        </Badge>
      ))}
    </Group>
  );
}

/** Damage, healing, temporary Hit Points, the death track, and hero and focus points. */
function HealthCard({ id, play, run }: { readonly id: string; readonly play: PlayView; readonly run: Run }) {
  const damage = useApp((state) => state.damage);
  const edit = usePlayEdit(id, run);
  const [amount, setAmount] = useState<number | string>('');
  const [type, setType] = useState<string | null>(null);
  const [lastDamage, setLastDamage] = useState<string>();
  const value = typeof amount === 'number' ? amount : Number.parseInt(amount, 10);
  const valid = Number.isInteger(value) && value >= 0;
  const { death, heroPoints, focusPoints } = play;

  return (
    <Card withBorder p="sm" data-testid="play-hp">
      <Group justify="space-between" mb={6}>
        <Text className="card-title">Hit Points{death.dead ? ' · dead' : ''}</Text>
        <Defences play={play} />
      </Group>
      <Group gap={6} align="flex-end" wrap="nowrap">
        <NumberInput size="xs" w={80} min={0} max={32767} aria-label="Amount" placeholder="Amount" value={amount} onChange={setAmount} allowDecimal={false} />
        <Select size="xs" style={{ flex: 1 }} aria-label="Damage type" placeholder="untyped" clearable searchable data={DAMAGE_TYPES} value={type} onChange={setType} />
      </Group>
      <Group gap={6} mt={6} grow>
        <Button
          size="compact-sm"
          color="red"
          disabled={!valid}
          onClick={() =>
            void run('Damage', async () => {
              const result = await damage(id, { amount: value, ...(type === null ? {} : { type }) });
              setLastDamage(result.lines.length > 0 ? `Took ${result.taken} (${result.lines.join(', ')})` : `Took ${result.taken}`);
              setAmount('');
            })
          }
        >
          Damage
        </Button>
        <Button size="compact-sm" color="green" variant="light" disabled={!valid} onClick={() => void edit('Heal', { field: 'heal', amount: value }).then(() => setAmount(''))}>
          Heal
        </Button>
        <Button
          size="compact-sm"
          variant="light"
          disabled={!valid}
          onClick={() => void edit('Temporary Hit Points', { field: 'setTempHp', temp: value }).then(() => setAmount(''))}
          title="Temporary Hit Points don't stack: the higher is kept"
        >
          Temp HP
        </Button>
      </Group>
      {lastDamage !== undefined && (
        <Text size="xs" c="dimmed" mt={4} data-testid="last-damage">
          {lastDamage}
        </Text>
      )}
      <Group mt="xs" justify="space-between" wrap="nowrap">
        <Stepper label="Dying" value={death.dying} max={4} onChange={(dying) => void edit('Dying', { field: 'setDying', dying })} />
        <Stepper label="Wounded" value={death.wounded} max={4} onChange={(wounded) => void edit('Wounded', { field: 'setWounded', wounded })} />
        <Stepper label="Doomed" value={death.doomed} max={4} onChange={(doomed) => void edit('Doomed', { field: 'setDoomed', doomed })} />
      </Group>
      {death.dying > 0 && !death.dead && (
        <Stack gap={4} mt={6}>
          <Text size="xs">
            Recovery check: flat DC <b>{death.recoveryDc}</b> · dies at dying {death.deathAt}
          </Text>
          <Group gap={4} grow>
            {(
              [
                ['criticalSuccess', 'Crit success'],
                ['success', 'Success'],
                ['failure', 'Failure'],
                ['criticalFailure', 'Crit fail'],
              ] as const
            ).map(([degree, label]) => (
              <Button key={degree} size="compact-xs" variant="light" onClick={() => void edit('Recovery check', { field: 'recoveryCheck', degree })}>
                {label}
              </Button>
            ))}
          </Group>
        </Stack>
      )}
      <Stack gap={4} mt="xs" data-testid="points">
        <Group justify="space-between" wrap="nowrap">
          <Text size="sm" fw={600}>
            Hero points
          </Text>
          <Group gap={6} wrap="nowrap">
            <Pips
              held={heroPoints.held}
              max={heroPoints.max}
              label="Hero points"
              onPip={(filled) =>
                void edit('Hero point', filled ? { field: 'spendResource', resource: 'hero-points', amount: 1 } : { field: 'regainResource', resource: 'hero-points', amount: 1 })
              }
            />
            <Button size="compact-xs" variant="light" disabled={heroPoints.held === 0} onClick={() => void edit('Hero point', { field: 'spendResource', resource: 'hero-points', amount: 1 })}>
              Spend
            </Button>
          </Group>
        </Group>
        {focusPoints.max > 0 && (
          <Group justify="space-between" wrap="nowrap">
            <Text size="sm" fw={600}>
              Focus points
            </Text>
            <Group gap={6} wrap="nowrap">
              <Pips
                held={focusPoints.held}
                max={focusPoints.max}
                label="Focus points"
                onPip={(filled) =>
                  void edit('Focus point', filled ? { field: 'spendResource', resource: 'focus-points', amount: 1 } : { field: 'regainResource', resource: 'focus-points', amount: 1 })
                }
              />
              <Button size="compact-xs" variant="light" disabled={focusPoints.held >= focusPoints.max} onClick={() => void edit('Refocus', { field: 'refocus' })}>
                Refocus
              </Button>
            </Group>
          </Group>
        )}
      </Stack>
    </Card>
  );
}

function ConditionsCard({ id, play, run }: { readonly id: string; readonly play: PlayView; readonly run: Run }) {
  const edit = usePlayEdit(id, run);
  const [adding, setAdding] = useState<string | null>(null);
  const [value, setValue] = useState<number | string>(1);
  const option = play.conditionOptions.find((each) => each.id === adding);

  return (
    <Card withBorder p="sm" data-testid="conditions">
      <Text className="card-title" mb={6}>
        Conditions
      </Text>
      <Stack gap={4}>
        {play.conditions.map((condition) => (
          <Stack key={condition.id} gap={0} data-condition={condition.name}>
            <Group justify="space-between" wrap="nowrap">
              <Group gap={6} wrap="nowrap">
                <Text fw={600} size="sm">
                  {condition.name}
                </Text>
                {condition.valued && condition.value !== undefined && (
                  <Group gap={2} wrap="nowrap">
                    <ActionIcon
                      size="xs"
                      variant="default"
                      aria-label={`Lower ${condition.name}`}
                      disabled={condition.value <= 1}
                      onClick={() => void edit(condition.name, { field: 'setConditionValue', id: condition.id, value: (condition.value ?? 1) - 1 })}
                    >
                      −
                    </ActionIcon>
                    <Badge size="sm" variant="filled" color="orange">
                      {condition.value}
                    </Badge>
                    <ActionIcon
                      size="xs"
                      variant="default"
                      aria-label={`Raise ${condition.name}`}
                      onClick={() => void edit(condition.name, { field: 'setConditionValue', id: condition.id, value: (condition.value ?? 0) + 1 })}
                    >
                      +
                    </ActionIcon>
                  </Group>
                )}
              </Group>
              <ActionIcon size="sm" variant="subtle" color="red" aria-label={`Remove ${condition.name}`} onClick={() => void edit(condition.name, { field: 'removeCondition', id: condition.id })}>
                ×
              </ActionIcon>
            </Group>
            {condition.effects.map((effect) => (
              <Text key={effect} size="xs" c="dimmed">
                {effect}
              </Text>
            ))}
          </Stack>
        ))}
      </Stack>
      <Group gap={4} mt={play.conditions.length > 0 ? 'xs' : 0} align="flex-end" wrap="nowrap">
        <Select
          size="xs"
          style={{ flex: 1 }}
          searchable
          placeholder="Add a condition…"
          aria-label="Add condition"
          data={play.conditionOptions.map((each) => ({ value: each.id, label: each.name }))}
          value={adding}
          onChange={setAdding}
        />
        {option?.valued === true && <NumberInput size="xs" w={56} min={1} max={20} aria-label="Condition value" value={value} onChange={setValue} allowDecimal={false} />}
        <Button
          size="xs"
          disabled={option === undefined}
          onClick={() =>
            void edit(option?.name ?? 'Condition', {
              field: 'addCondition',
              condition: { condition: option?.id, ...(option?.valued === true ? { value: Number(value) || 1 } : {}) },
            }).then(() => setAdding(null))
          }
        >
          Add
        </Button>
      </Group>
    </Card>
  );
}

/** A count's pips; a slot's (or use's) pip spends one when filled and gives one back when empty. */
function CountPips({ id, count, label, kind, run }: { readonly id: string; readonly count: CountView; readonly label: string; readonly kind: 'slot' | 'use'; readonly run: Run }) {
  const edit = usePlayEdit(id, run);
  const spend = kind === 'slot' ? { field: 'spendSlot', slot: count.key } : { field: 'spendUse', use: count.key };
  const refund = kind === 'slot' ? { field: 'refundSlot', slot: count.key } : { field: 'refundUse', use: count.key };

  return <Pips held={count.held} max={count.max} label={label} onPip={(filled) => void edit(label, filled ? spend : refund)} />;
}

/** A spell prepared in several slots of a rank is one row, "×2". */
function groupSpells(spells: ReadonlyArray<CastableSpellView>): ReadonlyArray<{ readonly spell: CastableSpellView; readonly copies: number }> {
  const groups = new Map<string, { spell: CastableSpellView; copies: number }>();

  for (const spell of spells) {
    const key = `${spell.name}|${spell.use?.key ?? ''}|${spell.spend ?? ''}`;
    const group = groups.get(key);

    if (group === undefined) {
      groups.set(key, { spell, copies: 1 });
    } else {
      group.copies += 1;
    }
  }

  return [...groups.values()];
}

function rankLabel(rank: string): string {
  return rank === 'cantrip' ? 'Cantrips' : `Rank ${rank}`;
}

function CastingEntry({ id, entry, play, run }: { readonly id: string; readonly entry: CastingEntryView; readonly play: PlayView; readonly run: Run }) {
  const edit = usePlayEdit(id, run);

  return (
    <Stack gap={2} data-entry={entry.entry}>
      <Text size="xs" c="dimmed" tt="capitalize">
        {entry.label} · {entry.tradition} · {entry.preparation}
      </Text>
      {entry.ranks.length === 0 && (
        <Text size="sm" c="dimmed">
          No spells.
        </Text>
      )}
      {entry.ranks.map((rank) => {
        const counts = new Map([...(rank.slots === undefined ? [] : [rank.slots]), ...(rank.pools ?? [])].map((count) => [count.key, count]));

        return (
          <Stack key={rank.rank} gap={0} data-rank={rank.rank}>
            <Group justify="space-between" wrap="nowrap">
              <Text size="sm" fw={600}>
                {rankLabel(rank.rank)}
              </Text>
              <Group gap={8} wrap="nowrap">
                {rank.slots !== undefined && <CountPips id={id} count={rank.slots} label={`${entry.label} rank ${rank.rank} slot`} kind="slot" run={run} />}
                {(rank.pools ?? []).map((pool) => (
                  <Group key={pool.key} gap={3} wrap="nowrap" title={`${pool.label} slots`} data-pool={pool.label}>
                    <Text size="xs" c="dimmed">
                      {pool.label}
                    </Text>
                    <CountPips id={id} count={pool} label={`${pool.label} rank ${rank.rank} slot`} kind="slot" run={run} />
                  </Group>
                ))}
              </Group>
            </Group>
            {groupSpells(rank.spells).map(({ spell, copies }, index) => {
              let action: { readonly command: Record<string, unknown>; readonly disabled: boolean } | undefined;
              const slots = spell.spend === undefined ? undefined : counts.get(spell.spend);

              if (entry.preparation === 'focus') {
                action = spell.cantrip ? undefined : { command: { field: 'spendResource', resource: 'focus-points', amount: 1 }, disabled: play.focusPoints.held === 0 };
              } else if (spell.use !== undefined) {
                action = { command: { field: 'spendUse', use: spell.use.key }, disabled: spell.use.held === 0 };
              } else if (slots !== undefined) {
                action = { command: { field: 'spendSlot', slot: slots.key }, disabled: slots.held === 0 };
              }

              return (
                <Group key={`${spell.name}-${index}`} justify="space-between" wrap="nowrap" pl="xs" data-spell={spell.name}>
                  <Text size="sm" truncate>
                    {spell.name}
                    {copies > 1 ? ` ×${copies}` : ''}
                  </Text>
                  <Group gap={4} wrap="nowrap">
                    {spell.use !== undefined && <CountPips id={id} count={spell.use} label={`${spell.name} daily cast`} kind="use" run={run} />}
                    {action === undefined ? (
                      <Text size="xs" c="dimmed">
                        at will
                      </Text>
                    ) : (
                      <Button size="compact-xs" variant="light" disabled={action.disabled} aria-label={`Cast ${spell.name}`} onClick={() => void edit(`Cast ${spell.name}`, action.command)}>
                        Cast
                      </Button>
                    )}
                  </Group>
                </Group>
              );
            })}
          </Stack>
        );
      })}
    </Stack>
  );
}

function UseRow({ id, use, run }: { readonly id: string; readonly use: UseView; readonly run: Run }) {
  const edit = usePlayEdit(id, run);

  return (
    <Group justify="space-between" wrap="nowrap" data-use={use.label}>
      <Text size="sm" truncate title={`Back ${use.resets}`}>
        {use.label}
      </Text>
      <Group gap={4} wrap="nowrap">
        <CountPips id={id} count={use} label={use.label} kind="use" run={run} />
        <Button size="compact-xs" variant="light" disabled={use.held === 0} onClick={() => void edit(use.label, { field: 'spendUse', use: use.key })}>
          Use
        </Button>
      </Group>
    </Group>
  );
}

function UsesCard({ id, play, run }: { readonly id: string; readonly play: PlayView; readonly run: Run }) {
  const setTrackerHeld = useApp((state) => state.setTrackerHeld);
  const [editing, setEditing] = useState(false);

  return (
    <Card withBorder p="sm" data-testid="uses">
      <Group justify="space-between" mb={6}>
        <Text className="card-title">Uses &amp; resources</Text>
        <Button size="compact-xs" variant="subtle" onClick={() => setEditing(true)}>
          Tracked resources…
        </Button>
      </Group>
      <Stack gap={4}>
        {play.uses.length === 0 && play.trackers.length === 0 && (
          <Text size="xs" c="dimmed">
            No per-day uses. Add a tracked resource for anything else you count (Stamina, an item&apos;s charges).
          </Text>
        )}
        {play.uses.map((use) => (
          <UseRow key={use.key} id={id} use={use} run={run} />
        ))}
        {play.trackers.map((tracker) => (
          <Group key={tracker.key} justify="space-between" wrap="nowrap" data-tracker={tracker.label}>
            <Text size="sm" truncate title={`Back ${tracker.resets}`}>
              {tracker.label}
            </Text>
            <Group gap={4} wrap="nowrap">
              <ActionIcon
                size="sm"
                variant="default"
                aria-label={`Lower ${tracker.label}`}
                disabled={tracker.held <= 0}
                onClick={() => void run(tracker.label, () => setTrackerHeld(id, String(tracker.tracker.id), tracker.held - 1))}
              >
                −
              </ActionIcon>
              <Text fw={700} w={56} ta="center" data-testid={`tracker-${String(tracker.tracker.id)}`}>
                {tracker.held}/{tracker.max}
              </Text>
              <ActionIcon
                size="sm"
                variant="default"
                aria-label={`Raise ${tracker.label}`}
                disabled={tracker.held >= tracker.max}
                onClick={() => void run(tracker.label, () => setTrackerHeld(id, String(tracker.tracker.id), tracker.held + 1))}
              >
                +
              </ActionIcon>
            </Group>
          </Group>
        ))}
      </Stack>
      {editing && <TrackersModal id={id} trackers={play.trackers.map((tracker) => tracker.tracker)} onClose={() => setEditing(false)} />}
    </Card>
  );
}

/** Rest, daily preparations, start of session, undo and redo, and whether the play state is saved. */
function SessionBar({ id, result, run }: { readonly id: string; readonly result: SheetResult; readonly run: Run }) {
  const edit = usePlayEdit(id, run);
  const undoPlay = useApp((state) => state.undoPlay);
  const redoPlay = useApp((state) => state.redoPlay);
  const save = useApp((state) => state.playSaves[id]);
  const [preparing, setPreparing] = useState(false);
  const { log } = result;

  return (
    <Group gap={6} data-testid="rest">
      <Tooltip label="Regain Constitution modifier (at least 1) × level Hit Points; fatigued ends, drained and doomed go down by 1">
        <Button size="compact-sm" variant="light" onClick={() => void edit('Rest', { field: 'rest' })}>
          Rest
        </Button>
      </Tooltip>
      <Button size="compact-sm" onClick={() => setPreparing(true)}>
        Daily preparations…
      </Button>
      <Tooltip label="Hero points to 1; per-session uses come back">
        <Button size="compact-sm" variant="subtle" onClick={() => void edit('Start of session', { field: 'startSession' })}>
          Start session
        </Button>
      </Tooltip>
      <Button size="compact-sm" variant="default" disabled={!log.canUndo} onClick={() => void run('Undo', () => undoPlay(id))} title={log.undo === undefined ? undefined : `Undo: ${log.undo}`}>
        Undo
      </Button>
      <Button size="compact-sm" variant="default" disabled={!log.canRedo} onClick={() => void run('Redo', () => redoPlay(id))} title={log.redo === undefined ? undefined : `Redo: ${log.redo}`}>
        Redo
      </Button>
      <Text size="xs" c={save?.status === 'failed' ? 'red' : 'dimmed'} data-testid="save-status" data-status={save?.status ?? 'saved'} miw={60}>
        {save === undefined || save.status === 'saved' ? 'Saved' : save.status === 'failed' ? `Not saved: ${save.error}` : 'Saving…'}
      </Text>
      {preparing && <DailyPreparationsModal id={id} onClose={() => setPreparing(false)} />}
    </Group>
  );
}

function ItemsList({ result }: { readonly result: SheetResult }) {
  const { items } = result.inventory;

  if (items.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        No items. The sheet&apos;s inventory adds, buys and equips them.
      </Text>
    );
  }

  return (
    <Stack gap={2} data-testid="play-items">
      {items.map((item) => (
        <Group key={item.id} justify="space-between" wrap="nowrap">
          <Text size="sm" truncate>
            {item.quantity > 1 ? `${item.quantity}× ` : ''}
            {item.name}
          </Text>
          <Group gap={4} wrap="nowrap">
            {item.invested && (
              <Badge size="xs" variant="light" color="grape">
                invested
              </Badge>
            )}
            <Badge size="xs" variant="outline" color={item.carry === 'stowed' || item.carry === 'dropped' ? 'gray' : 'teal'}>
              {item.carry}
            </Badge>
          </Group>
        </Group>
      ))}
    </Stack>
  );
}

function LogList({ result }: { readonly result: SheetResult }) {
  const { entries } = result.log;

  return (
    <Stack gap={0} data-testid="play-log">
      {entries.length === 0 ? (
        <Text size="sm" c="dimmed">
          Nothing yet this session. Play changes are listed here, and Undo takes them back.
        </Text>
      ) : (
        entries.toReversed().map((entry, index) => (
          <Text key={`${entry.at}-${index}`} size="xs" c={index === 0 ? 'inherit' : 'dimmed'}>
            {new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {entry.label}
          </Text>
        ))
      )}
    </Stack>
  );
}

const TAB_KEY = 'pf2e-cm.play-tab';

function storedTab(fallback: string): string {
  try {
    return globalThis.localStorage?.getItem(TAB_KEY) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Spells, skills, items and the log: the long lists, one at a time, scrolling inside the card. */
function ListsCard({ id, result, run }: { readonly id: string; readonly result: SheetResult; readonly run: Run }) {
  const { play } = result;
  const [tab, setTabState] = useState(() => storedTab(play.casting.length > 0 ? 'spells' : 'skills'));
  const current = tab === 'spells' && play.casting.length === 0 ? 'skills' : tab;
  const setTab = (next: string | null): void => {
    if (next === null) {
      return;
    }

    setTabState(next);

    try {
      globalThis.localStorage?.setItem(TAB_KEY, next);
    } catch {
      // Remembering the tab is a convenience only.
    }
  };

  return (
    <Card withBorder p="sm" data-testid="play-lists">
      <Tabs value={current} onChange={setTab} keepMounted={false}>
        <Tabs.List>
          {play.casting.length > 0 && <Tabs.Tab value="spells">Spells</Tabs.Tab>}
          <Tabs.Tab value="skills">Skills</Tabs.Tab>
          <Tabs.Tab value="items">Items</Tabs.Tab>
          <Tabs.Tab value="log">Log{result.log.entries.length > 0 ? ` (${result.log.entries.length})` : ''}</Tabs.Tab>
        </Tabs.List>
        <ScrollArea.Autosize mah="max(240px, calc(100vh - 330px))" type="auto" offsetScrollbars mt={6}>
          <Tabs.Panel value="spells" data-testid="play-spells">
            <Stack gap="sm">
              {play.casting.map((entry) => (
                <CastingEntry key={entry.entry} id={id} entry={entry} play={play} run={run} />
              ))}
            </Stack>
          </Tabs.Panel>
          <Tabs.Panel value="skills">
            <Skills view={result.view} compact />
          </Tabs.Panel>
          <Tabs.Panel value="items">
            <ItemsList result={result} />
          </Tabs.Panel>
          <Tabs.Panel value="log">
            <LogList result={result} />
          </Tabs.Panel>
        </ScrollArea.Autosize>
      </Tabs>
    </Card>
  );
}

/** The sheet at the table. */
export function PlayMode({ id, result }: { readonly id: string; readonly result: SheetResult }) {
  const unsaved = useApp((state) => state.unsaved[id] === true);
  const [error, setError] = useState<{ label: string; message: string }>();
  const { play, view } = result;

  const run: Run = async (label, action) => {
    setError(undefined);

    try {
      await action();
    } catch (caught) {
      setError({ label, message: caught instanceof Error ? caught.message : String(caught) });
    }
  };

  return (
    <Stack gap="sm" data-testid="play-mode">
      <Group justify="space-between" align="center" wrap="wrap" gap="xs">
        <Group gap="xs" align="baseline" wrap="nowrap">
          <Title order={3}>{view.name}</Title>
          <Text c="dimmed" size="sm">
            Level {view.level} · {[view.ancestry, view.className].filter((part) => part !== undefined).join(' ')}
          </Text>
        </Group>
        <SessionBar id={id} result={result} run={run} />
      </Group>
      {unsaved && (
        <Alert color="orange" p="xs">
          This character has build edits that are not saved yet. Play changes are saved with the file, so those build edits are saved too.
        </Alert>
      )}
      {error !== undefined && (
        <Alert color="red" p="xs" withCloseButton onClose={() => setError(undefined)} title={`${error.label}: not done`}>
          {error.message}
        </Alert>
      )}
      <Vitals view={view} hitPoints={{ current: play.hp.current, temp: play.hp.temp }} />
      <Grid gap="sm">
        <Grid.Col span={{ base: 12, sm: 6, lg: 4 }}>
          <Stack gap="sm">
            <HealthCard id={id} play={play} run={run} />
            <ConditionsCard id={id} play={play} run={run} />
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 6, lg: 4 }}>
          <Stack gap="sm">
            <Strikes view={view} />
            <ModesCard id={id} toggles={result.toggles} />
            <UsesCard id={id} play={play} run={run} />
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 12, lg: 4 }}>
          <ListsCard id={id} result={result} run={run} />
        </Grid.Col>
      </Grid>
    </Stack>
  );
}
