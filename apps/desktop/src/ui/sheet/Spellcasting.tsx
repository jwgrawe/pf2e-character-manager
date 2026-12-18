/**
 * Spellcasting, one block per source (docs/ux-direction.md): the class's entry, an archetype's, innate spells, the
 * focus pool, rituals and each staff held. A block shows its tradition and attribute, its spell attack and DC with their
 * breakdowns, and its spells by rank; a spell's name opens its details. In play, each spell is cast from what pays for
 * it: a prepared slot (recording which prepared spell was cast), a spontaneous slot, a focus point, an innate daily use
 * or a staff's charges. A prepared entry's spellbook is kept in a dialog of its own.
 */
import { Alert, Badge, Button, Card, Group, Loader, Menu, Modal, ScrollArea, Stack, Switch, Text, TextInput, Title, UnstyledButton } from '@mantine/core';
import type { CharacterPatch } from '@pioneer/character/domain';
import { useEffect, useState } from 'react';

import type { EntryDetailView } from '../../engine/desktop-engine';
import type { CastableSpellView, CastingEntryView, PlayView } from '../../engine/play-view';
import type { SpellbookView } from '../../engine/spellbook-view';
import { engineClient, useApp } from '../../state/app-store';
import { EntryName } from '../EntryDetail';
import { RichText } from '../RichText';
import { StatNumber } from '../StatNumber';
import { CountPips, usePlayEdit } from './Pips';
import type { Run } from './Pips';
import { Row } from './StatBlocks';

const SOURCE_LABELS: Readonly<Record<CastingEntryView['source'], string>> = {
  class: 'class',
  archetype: 'archetype',
  innate: 'innate',
  focus: 'focus',
  ritual: 'rituals',
  staff: 'staff',
  other: 'granted',
};

const ATTRIBUTE_NAMES: Readonly<Record<string, string>> = { str: 'Str', dex: 'Dex', con: 'Con', int: 'Int', wis: 'Wis', cha: 'Cha' };

/** The action glyphs a spell row shows: ◆, ◆◆, ◆◆◆, ⟲ for a reaction, ◇ for free, ⧗ for longer. */
function actionGlyph(actions: string | undefined): string {
  switch (actions) {
    case undefined:
      return '';
    case '1':
      return '◆';
    case '2':
      return '◆◆';
    case '3':
      return '◆◆◆';
    case 'reaction':
      return '⟲';
    case 'free':
      return '◇';
    case 'longer':
      return '⧗';
    default:
      return actions.replace('1', '◆').replace('2', '◆◆').replace('3', '◆◆◆');
  }
}

/**
 * Whether a block offers its spellbook: a prepared entry that keeps one, or an arcane prepared one (a wizard's, a magus's,
 * an archetype's). The content says nothing of spellbooks, so this is the one place the app assumes which casters keep
 * them; any other prepared entry prepares from its whole list (ADR 0013).
 */
export function keepsBook(entry: CastingEntryView): boolean {
  return entry.preparation === 'prepared' && (entry.spellbook !== undefined || entry.tradition === 'arcane');
}

function rankLabel(rank: string): string {
  return rank === 'cantrip' ? 'Cantrips' : `Rank ${rank}`;
}

/** A spell prepared in several slots of a rank is one row, "×2", except a prepared entry's ranked slots, each cast apart. */
function groupSpells(spells: ReadonlyArray<CastableSpellView>, apart: boolean): ReadonlyArray<{ readonly spell: CastableSpellView; readonly copies: number }> {
  if (apart) {
    return spells.map((spell) => ({ spell, copies: 1 }));
  }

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

interface CastAction {
  readonly label: string;
  readonly command: Record<string, unknown>;
  readonly disabled: boolean;
}

/** What casting `spell` from `entry` runs in play, or undefined when it costs nothing to track (a cantrip, a ritual). */
function castAction(entry: CastingEntryView, spell: CastableSpellView, play: PlayView, counts: ReadonlyMap<string, { readonly key: string; readonly held: number }>): CastAction | undefined {
  if (entry.preparation === 'ritual' || (spell.cantrip && spell.staff === undefined)) {
    return undefined;
  }

  if (spell.staff !== undefined) {
    const held = entry.charges?.held ?? 0;

    return {
      label: 'Cast',
      command: { field: 'castStaff', item: spell.staff.item, spell: spell.id },
      disabled: spell.staff.problem !== undefined || entry.charges === undefined || held < spell.staff.charges,
    };
  }

  if (entry.preparation === 'focus') {
    return { label: 'Cast', command: { field: 'spendResource', resource: 'focus-points', amount: 1 }, disabled: play.focusPoints.held === 0 };
  }

  if (spell.use !== undefined) {
    return { label: 'Cast', command: { field: 'spendUse', use: spell.use.key }, disabled: spell.use.held === 0 };
  }

  const slots = spell.spend === undefined ? undefined : counts.get(spell.spend);

  if (entry.preparation === 'prepared' && spell.slot !== undefined) {
    return spell.expended === true
      ? { label: 'Undo', command: { field: 'uncastPrepared', slot: spell.slot }, disabled: false }
      : { label: 'Cast', command: { field: 'castPrepared', slot: spell.slot }, disabled: slots !== undefined && slots.held === 0 };
  }

  return slots === undefined ? undefined : { label: 'Cast', command: { field: 'spendSlot', slot: slots.key }, disabled: slots.held === 0 };
}

/**
 * The ways to pay for a staff spell when a spontaneous caster holds the staff: its charges, or 1 charge and one of the
 * caster's own slots of the spell's rank or higher (Player Core, Staves). A prepared caster pays with charges alone, so
 * it gets the single Cast button of `castAction`. Each option is the `castStaff` command the engine checks.
 */
function staffCastOptions(entry: CastingEntryView, spell: CastableSpellView): ReadonlyArray<CastAction> {
  const staff = spell.staff;

  if (staff?.slotCasts === undefined || staff.slotCasts.length === 0) {
    return [];
  }

  const held = entry.charges?.held ?? 0;
  const base = { field: 'castStaff', item: staff.item, spell: spell.id };
  const unusable = staff.problem !== undefined || entry.charges === undefined;

  return [
    { label: `${staff.charges} ${staff.charges === 1 ? 'charge' : 'charges'}`, command: base, disabled: unusable || held < staff.charges },
    ...staff.slotCasts.map((slot) => ({
      label: `1 charge + rank ${slot.rank} slot (${slot.held}/${slot.max} left)`,
      command: { ...base, slot: slot.key },
      disabled: unusable || held < 1 || slot.held === 0,
    })),
  ];
}

/** One spell's details: its stat block facts, traits and text, with the casting entry's attack and DC. */
export function SpellDetailModal({ characterId, spell, entry, onClose }: { readonly characterId: string; readonly spell: CastableSpellView; readonly entry?: CastingEntryView; readonly onClose: () => void }) {
  const [detail, setDetail] = useState<EntryDetailView | null>();

  useEffect(() => {
    let live = true;

    void engineClient()
      .call('detail', characterId, spell.id, spell.cantrip ? undefined : spell.rank)
      .then((found) => live && setDetail(found ?? null))
      .catch(() => live && setDetail(null));

    return () => {
      live = false;
    };
  }, [characterId, spell.id, spell.rank, spell.cantrip]);

  return (
    <Modal opened onClose={onClose} size="lg" title={<Title order={4}>{spell.name}</Title>} data-testid="spell-detail">
      {detail === undefined && <Loader size="sm" />}
      {detail === null && (
        <Alert color="orange" p="xs">
          This spell&apos;s content is not loaded, so its details can&apos;t be shown.
        </Alert>
      )}
      {detail !== undefined && detail !== null && (
        <Stack gap={6}>
          <Group gap={4}>
            <Badge variant="outline">{spell.cantrip ? `Cantrip ${spell.rank}` : `${detail.kind === 'ritual' ? 'Ritual' : 'Spell'} ${spell.rank}`}</Badge>
            {detail.rarity !== undefined && detail.rarity !== 'common' && (
              <Badge size="xs" color="orange">
                {detail.rarity}
              </Badge>
            )}
            {detail.traits.map((trait) => (
              <Badge key={trait} size="xs" variant="light" color="gray">
                {trait}
              </Badge>
            ))}
          </Group>
          {detail.source !== undefined && (
            <Text size="xs" c="dimmed">
              {detail.source}
              {detail.homebrew ? ' (homebrew)' : ''}
            </Text>
          )}
          {detail.facts.map((fact) => (
            <Text key={fact.label} size="sm" data-fact={fact.label}>
              <b>{fact.label}</b> {fact.value}
            </Text>
          ))}
          {entry?.attack !== undefined && entry.dc !== undefined && (
            <Card withBorder p="xs">
              <Text size="xs" c="dimmed" mb={2}>
                Cast as {entry.label} ({entry.tradition}): click a number for its breakdown
              </Text>
              <Row stat={entry.attack} />
              <Row stat={entry.dc} />
            </Card>
          )}
          <RichText blocks={detail.description} />
        </Stack>
      )}
    </Modal>
  );
}

/** A prepared entry's spellbook: whether one is kept, its spells, and the entry's list to learn from (ADR 0013). */
export function SpellbookModal({ characterId, entry, onClose }: { readonly characterId: string; readonly entry: CastingEntryView; readonly onClose: () => void }) {
  const edit = useApp((state) => state.edit);
  const [query, setQuery] = useState('');
  const [book, setBook] = useState<SpellbookView | null>();
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let live = true;

    void engineClient()
      .call('spellbook', characterId, entry.entry, query)
      .then((found) => live && setBook(found ?? null))
      .catch((caught: unknown) => live && setError(caught instanceof Error ? caught.message : String(caught)));

    return () => {
      live = false;
    };
  }, [characterId, entry.entry, query, revision]);

  const change = async (patch: Record<string, unknown>): Promise<void> => {
    setError(undefined);

    try {
      await edit(characterId, { ...patch, entry: entry.entry } as unknown as CharacterPatch, { save: true });
      setRevision((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <Modal opened onClose={onClose} size="lg" title={<Title order={4}>{entry.label} spellbook</Title>} data-testid="spellbook">
      {error !== undefined && (
        <Alert color="red" p="xs" mb="xs" withCloseButton onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      {book === undefined && <Loader size="sm" />}
      {book === null && <Text c="dimmed">This entry does not prepare spells.</Text>}
      {book !== undefined && book !== null && (
        <Stack gap="xs">
          <Switch
            label="Keep a spellbook"
            description={
              book.keeps
                ? 'Slots offer only the spells in the book (and spells a feature adds to the list).'
                : `Without a book, slots offer the whole ${book.tradition} list. Keeping one starts it with the spells prepared now.`
            }
            checked={book.keeps}
            onChange={(event) => void change({ field: event.currentTarget.checked ? 'startSpellbook' : 'stopSpellbook' })}
            data-testid="keep-spellbook"
          />
          <Text size="sm" fw={600}>
            {book.keeps ? `In the book (${book.spells.length})` : `Prepared now (${book.spells.length})`}
          </Text>
          <ScrollArea.Autosize mah={220} type="auto">
            <Stack gap={2}>
              {book.spells.map((spell) => (
                <Group key={spell.id} justify="space-between" wrap="nowrap" data-book-spell={spell.name}>
                  <Text size="sm">
                    <EntryName characterId={characterId} contentId={spell.id} name={spell.name} />{' '}
                    <Text span size="xs" c="dimmed">
                      {spell.rank === 'cantrip' ? 'cantrip' : `rank ${spell.rank}`}
                      {spell.prepared ? ' · prepared' : ''}
                    </Text>
                  </Text>
                  {book.keeps && (
                    <Button size="compact-xs" variant="subtle" color="red" onClick={() => void change({ field: 'forgetSpell', spell: spell.id })} aria-label={`Remove ${spell.name} from the spellbook`}>
                      Remove
                    </Button>
                  )}
                </Group>
              ))}
            </Stack>
          </ScrollArea.Autosize>
          <TextInput size="xs" placeholder={`Search the ${book.tradition} list to learn a spell`} value={query} onChange={(event) => setQuery(event.currentTarget.value)} aria-label="Search spells to learn" />
          <Text size="xs" c="dimmed">
            {book.candidateCount > book.candidates.length ? `${book.candidates.length} of ${book.candidateCount} shown: search to narrow` : `${book.candidateCount} spells`}
          </Text>
          <ScrollArea.Autosize mah={220} type="auto">
            <Stack gap={2}>
              {book.candidates.map((spell) => (
                <Group key={spell.id} justify="space-between" wrap="nowrap" data-learn-spell={spell.name}>
                  <Text size="sm">
                    <EntryName characterId={characterId} contentId={spell.id} name={spell.name} />{' '}
                    <Text span size="xs" c="dimmed">
                      {spell.rank === 'cantrip' ? 'cantrip' : `rank ${spell.rank}`}
                      {spell.rarity === 'common' ? '' : ` · ${spell.rarity}`}
                    </Text>
                  </Text>
                  <Button size="compact-xs" variant="light" onClick={() => void change({ field: 'learnSpell', spell: spell.id })} aria-label={`Learn ${spell.name}`}>
                    Learn
                  </Button>
                </Group>
              ))}
            </Stack>
          </ScrollArea.Autosize>
        </Stack>
      )}
    </Modal>
  );
}

/**
 * One spellcasting source. `play` adds the cast buttons and spendable pips; without it the block is read-only but still
 * opens details, breakdowns and the spellbook.
 */
export function CastingBlock({
  id,
  entry,
  play,
  run,
  mode,
}: {
  readonly id: string;
  readonly entry: CastingEntryView;
  readonly play: PlayView;
  readonly run: Run;
  readonly mode: 'sheet' | 'play';
}) {
  const edit = usePlayEdit(id, run);
  const [shown, setShown] = useState<CastableSpellView>();
  const [book, setBook] = useState(false);
  const live = mode === 'play';

  return (
    <Stack gap={2} data-entry={entry.entry} data-source={entry.source}>
      <Group justify="space-between" wrap="nowrap" gap={4}>
        <Group gap={4} wrap="nowrap">
          <Text size="sm" fw={700}>
            {entry.label}
          </Text>
          <Badge size="xs" variant="light" color={entry.source === 'archetype' ? 'grape' : entry.source === 'class' ? 'blue' : 'gray'}>
            {SOURCE_LABELS[entry.source]}
          </Badge>
        </Group>
        <Group gap={6} wrap="nowrap">
          {entry.attack !== undefined && (
            <Group gap={2} wrap="nowrap" title="Spell attack">
              <Text size="xs" c="dimmed">
                atk
              </Text>
              <StatNumber stat={entry.attack} />
            </Group>
          )}
          {entry.dc !== undefined && (
            <Group gap={2} wrap="nowrap" title="Spell DC">
              <Text size="xs" c="dimmed">
                DC
              </Text>
              <StatNumber stat={entry.dc} />
            </Group>
          )}
        </Group>
      </Group>
      <Group gap={6}>
        <Text size="xs" c="dimmed" tt="capitalize">
          {[entry.tradition === 'any' ? undefined : entry.tradition, entry.preparation, entry.attribute === undefined ? undefined : ATTRIBUTE_NAMES[entry.attribute]].filter((part) => part !== undefined).join(' · ')}
        </Text>
        {keepsBook(entry) && (
          <UnstyledButton onClick={() => setBook(true)} aria-label={`${entry.label} spellbook`}>
            <Text size="xs" c="blue">
              {entry.spellbook === undefined ? 'Spellbook…' : `Spellbook (${entry.spellbook.spells})…`}
            </Text>
          </UnstyledButton>
        )}
        {entry.preparation === 'staff' && (
          <Text size="xs" c={entry.charges === undefined ? 'dimmed' : 'inherit'} data-charges={entry.charges?.held}>
            {entry.charges === undefined ? 'not prepared today' : `${entry.charges.held}/${entry.charges.max} charges`}
          </Text>
        )}
      </Group>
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
              <Text size="xs" fw={600} c="dimmed">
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
            {groupSpells(rank.spells, entry.preparation === 'prepared' && rank.rank !== 'cantrip').map(({ spell, copies }, index) => {
              const options = live ? staffCastOptions(entry, spell) : [];
              const action = live && options.length === 0 ? castAction(entry, spell, play, counts) : undefined;
              const free = spell.cantrip || entry.preparation === 'ritual';

              return (
                <Group key={`${spell.slot ?? spell.name}-${index}`} justify="space-between" wrap="nowrap" pl="xs" data-spell={spell.name} data-expended={spell.expended === true ? 'true' : undefined}>
                  <UnstyledButton onClick={() => setShown(spell)} title="Details" style={{ minWidth: 0 }}>
                    <Text size="sm" truncate {...(spell.expended === true ? { td: 'line-through', c: 'dimmed' } : {})}>
                      <Text span size="xs" c="dimmed" mr={4} aria-label={spell.actions === undefined ? undefined : `${spell.actions} actions`}>
                        {actionGlyph(spell.actions)}
                      </Text>
                      {spell.name}
                      {copies > 1 ? ` ×${copies}` : ''}
                      {spell.baseRank !== undefined && (
                        <Text span size="xs" c="dimmed">
                          {' '}
                          (heightened)
                        </Text>
                      )}
                    </Text>
                  </UnstyledButton>
                  <Group gap={4} wrap="nowrap">
                    {spell.use !== undefined && <CountPips id={id} count={spell.use} label={`${spell.name} daily cast`} kind="use" run={run} />}
                    {spell.staff !== undefined && (
                      <Text size="xs" c="dimmed" title={spell.staff.problem}>
                        {spell.staff.problem === undefined ? `${spell.staff.charges} ch` : 'can’t cast'}
                      </Text>
                    )}
                    {options.length > 0 && (
                      <Menu position="bottom-end" withinPortal>
                        <Menu.Target>
                          <Button size="compact-xs" variant="light" disabled={options.every((option) => option.disabled)} aria-label={`Cast ${spell.name}`} data-staff-cast={spell.name}>
                            Cast ▾
                          </Button>
                        </Menu.Target>
                        <Menu.Dropdown>
                          <Menu.Label>Pay with</Menu.Label>
                          {options.map((option) => (
                            <Menu.Item
                              key={option.label}
                              disabled={option.disabled}
                              aria-label={`Cast ${spell.name} with ${option.label}`}
                              onClick={() => void edit(`Cast ${spell.name}`, option.command)}
                            >
                              {option.label}
                            </Menu.Item>
                          ))}
                        </Menu.Dropdown>
                      </Menu>
                    )}
                    {live && action === undefined && options.length === 0 && (
                      <Text size="xs" c="dimmed">
                        {entry.preparation === 'ritual' ? 'ritual' : free ? 'at will' : ''}
                      </Text>
                    )}
                    {action !== undefined && (
                      <Button
                        size="compact-xs"
                        variant={action.label === 'Undo' ? 'subtle' : 'light'}
                        disabled={action.disabled}
                        aria-label={`${action.label === 'Undo' ? 'Take back the cast of' : 'Cast'} ${spell.name}`}
                        onClick={() => void edit(`${action.label === 'Undo' ? 'Take back' : 'Cast'} ${spell.name}`, action.command)}
                      >
                        {action.label}
                      </Button>
                    )}
                  </Group>
                </Group>
              );
            })}
          </Stack>
        );
      })}
      {shown !== undefined && <SpellDetailModal characterId={id} spell={shown} entry={entry} onClose={() => setShown(undefined)} />}
      {book && <SpellbookModal characterId={id} entry={entry} onClose={() => setBook(false)} />}
    </Stack>
  );
}

/** The sheet's spellcasting card: every source's block, read-only, with the build page one click away for preparing. */
export function SpellcastingCard({ id, play, onPrepare }: { readonly id: string; readonly play: PlayView; readonly onPrepare?: () => void }) {
  const [error, setError] = useState<string>();

  if (play.casting.length === 0) {
    return null;
  }

  const run: Run = async (label, action) => {
    setError(undefined);

    try {
      await action();
    } catch (caught) {
      setError(`${label}: ${caught instanceof Error ? caught.message : String(caught)}`);
    }
  };

  return (
    <Card withBorder p="sm" data-testid="spells">
      <Group justify="space-between" mb={6}>
        <Text className="card-title">Spells</Text>
        {onPrepare !== undefined && (
          <Button size="compact-xs" variant="subtle" onClick={onPrepare} title="Prepare spells and choose repertoire spells on the build page">
            Prepare…
          </Button>
        )}
      </Group>
      {error !== undefined && (
        <Alert color="red" p="xs" mb="xs" withCloseButton onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
      <Stack gap="sm">
        {play.casting.map((entry) => (
          <CastingBlock key={entry.entry} id={id} entry={entry} play={play} run={run} mode="sheet" />
        ))}
      </Stack>
    </Card>
  );
}
