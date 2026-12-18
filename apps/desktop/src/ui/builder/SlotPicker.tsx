import { Alert, Badge, Button, Card, Grid, Group, Loader, ScrollArea, Stack, Text, TextInput, Title, UnstyledButton } from '@mantine/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

import type { OptionView, SlotView } from '../../engine/build-view';
import type { EntryDetailView } from '../../engine/desktop-engine';
import { engineClient, useApp } from '../../state/app-store';
import { EntryNoteButton } from '../notes/EntryNote';
import { RichText } from '../RichText';

const STATUS_COLORS: Readonly<Record<SlotView['status'], string>> = {
  open: 'orange',
  filled: 'teal',
  planned: 'gray',
  invalid: 'red',
  hidden: 'gray',
};

export function slotStatusText(slot: SlotView): string {
  switch (slot.status) {
    case 'open':
      return 'Choose';
    case 'filled':
      return slot.selectionName ?? 'Chosen';
    case 'planned':
      return slot.selectionName === undefined ? `Level ${slot.level}` : `${slot.selectionName} (planned)`;
    case 'invalid':
      return 'Needs re-selection';
    case 'hidden':
      return slot.selectionName ?? 'Kept';
  }
}

function SlotRow({ slot, active, onClick }: { readonly slot: SlotView; readonly active: boolean; readonly onClick: () => void }) {
  return (
    <UnstyledButton
      className={`slot-row${active ? ' active' : ''}`}
      onClick={onClick}
      data-slot={slot.key}
      data-status={slot.status}
      data-selection={slot.selection}
      aria-current={active ? 'true' : undefined}
    >
      <Group justify="space-between" wrap="nowrap" gap={6}>
        <Stack gap={0} style={{ minWidth: 0 }}>
          <Text size="sm" fw={600} truncate>
            {slot.label}
          </Text>
          {slot.hint !== undefined && (
            <Text size="xs" c="dimmed" truncate>
              {slot.hint}
            </Text>
          )}
        </Stack>
        <Badge size="sm" variant={slot.status === 'filled' ? 'light' : 'outline'} color={STATUS_COLORS[slot.status]} style={{ flexShrink: 0, maxWidth: 160 }}>
          {slotStatusText(slot)}
        </Badge>
      </Group>
      {slot.status === 'invalid' && (
        <Text size="xs" c="red">
          {slot.selectionName ?? slot.selection}: {slot.reason}
        </Text>
      )}
      {slot.empty !== undefined && (
        <Text size="xs" c="orange">
          Nothing to pick in this profile's books
        </Text>
      )}
    </UnstyledButton>
  );
}

function OptionRow({
  option,
  active,
  onFocus,
  onChoose,
}: {
  readonly option: OptionView;
  readonly active: boolean;
  readonly onFocus: () => void;
  readonly onChoose: () => void;
}) {
  return (
    <UnstyledButton
      className={`option-row${active ? ' active' : ''}${option.available || option.unchecked === true ? '' : ' unavailable'}`}
      onClick={onFocus}
      onDoubleClick={() => option.available && onChoose()}
      data-option={option.label}
      data-value={option.value}
      data-unchecked={option.unchecked === true ? 'true' : undefined}
      aria-label={option.label}
    >
      <Group justify="space-between" wrap="nowrap" gap={6}>
        <Text size="sm" fw={option.current === true ? 700 : 500} truncate>
          {option.label}
          {option.current === true ? ' ✓' : ''}
        </Text>
        <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
          {option.homebrew === true && (
            <Badge size="xs" color="grape" variant="light">
              Homebrew
            </Badge>
          )}
          {option.rarity !== undefined && option.rarity !== 'common' && (
            <Badge size="xs" color="orange" variant="light">
              {option.rarity}
            </Badge>
          )}
          {option.level !== undefined && (
            <Badge size="xs" color="gray" variant="outline">
              {option.level}
            </Badge>
          )}
        </Group>
      </Group>
      {option.detail !== undefined && (
        <Text size="xs" c="dimmed">
          {option.detail}
        </Text>
      )}
      {option.note !== undefined && (
        <Text size="xs" c={option.available ? 'dimmed' : option.unchecked === true ? 'orange.7' : 'red.7'} lineClamp={2}>
          {option.note}
        </Text>
      )}
    </UnstyledButton>
  );
}

function Detail({ detail, option }: { readonly detail: EntryDetailView | undefined; readonly option: OptionView }) {
  return (
    <Stack gap={6}>
      <Group gap={6}>
        <Title order={5}>{detail?.name ?? option.label}</Title>
        {detail?.level !== undefined && <Badge variant="outline">Level {detail.level}</Badge>}
      </Group>
      {detail !== undefined && (
        <Group gap={4}>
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
      )}
      {(detail?.source ?? option.source) !== undefined && (
        <Text size="xs" c="dimmed">
          {detail?.source ?? option.source}
          {(detail?.homebrew ?? option.homebrew) === true ? ' (homebrew)' : ''}
        </Text>
      )}
      {option.prerequisites !== undefined && (
        <Text size="sm">
          <b>Prerequisites</b> {option.prerequisites}
        </Text>
      )}
      {detail?.facts.map((fact) => (
        <Text key={fact.label} size="sm">
          <b>{fact.label}</b> {fact.value}
        </Text>
      ))}
      {option.note !== undefined && (
        <Alert color={option.available ? 'gray' : option.unchecked === true ? 'orange' : 'red'} p="xs" title={option.unchecked === true ? 'Check these yourself' : undefined}>
          {option.note}
        </Alert>
      )}
      {detail !== undefined && <RichText blocks={detail.description} />}
    </Stack>
  );
}

export interface SlotPickerProps {
  readonly characterId: string;
  readonly slots: ReadonlyArray<SlotView>;
  /** Changes whenever the build changes, so options are read again. */
  readonly revision: unknown;
  /** Write each pick to the file at once (true), or shortly after the last edit (false: build pages; ADR 0017). */
  readonly save: boolean;
  readonly emptyText?: string;
  readonly listHeight?: number;
  /** Notes on picks by `slot:<key>`; with it, a chosen slot gets a note button. */
  readonly notes?: Readonly<Record<string, string>> | undefined;
  /** Why notes can't be edited right now, if they can't. */
  readonly notesDisabled?: string | undefined;
}

/**
 * The builder's core: a list of slots, what the selected slot offers (with prerequisites and why an option is not
 * available), and the highlighted option's full text. Keyboard: type to filter, ↑/↓ to move, Enter to choose.
 */
export function SlotPicker({ characterId, slots, revision, save, emptyText, listHeight = 440, notes, notesDisabled }: SlotPickerProps) {
  const edit = useApp((state) => state.edit);
  const [selectedKey, setSelectedKey] = useState<string | undefined>(undefined);
  const [options, setOptions] = useState<ReadonlyArray<OptionView>>();
  const [loadingOptions, setLoadingOptions] = useState(false);
  /** The slot the shown options are for (they stay on screen while the next slot's load). */
  const [optionsFor, setOptionsFor] = useState<string>();
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState<string>();
  const [detail, setDetail] = useState<EntryDetailView>();
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [working, setWorking] = useState(false);
  const search = useRef<HTMLInputElement>(null);

  const selected = slots.find((slot) => slot.key === selectedKey);

  // Select the first slot that needs attention, and keep a selection valid as the list changes.
  useEffect(() => {
    if (selected === undefined && slots.length > 0) {
      const first = slots.find((slot) => slot.status === 'open' || slot.status === 'invalid') ?? slots[0];
      setSelectedKey(first?.key);
    }
  }, [slots, selected]);

  useEffect(() => {
    if (selectedKey === undefined) {
      setOptions(undefined);

      return;
    }

    let cancelled = false;
    setLoadingOptions(true);
    engineClient()
      .call('options', characterId, selectedKey)
      .then(
        (loaded) => {
          if (!cancelled) {
            setOptions(loaded);
            setOptionsFor(selectedKey);
            setLoadingOptions(false);
          }
        },
        (caught: unknown) => {
          if (!cancelled) {
            setError(caught instanceof Error ? caught.message : String(caught));
            setOptions([]);
            setOptionsFor(selectedKey);
            setLoadingOptions(false);
          }
        },
      );

    return () => {
      cancelled = true;
    };
  }, [characterId, selectedKey, revision]);

  useEffect(() => {
    setQuery('');
    setHighlight(undefined);
    setNotice(undefined);
  }, [selectedKey]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = (options ?? []).filter((option) => needle === '' || option.label.toLowerCase().includes(needle));

    // Available first, then the rest, each alphabetical within its level; the long list of Lores after the skills.
    const lore = (option: OptionView): number => Number(option.label.endsWith(' Lore'));

    // Available, then those whose prerequisites the player checks, then the rest.
    const rank = (option: OptionView): number => (option.available ? 0 : option.unchecked === true ? 1 : 2);

    return list.toSorted(
      (left, right) =>
        rank(left) - rank(right) ||
        lore(left) - lore(right) ||
        (left.level ?? 0) - (right.level ?? 0) ||
        left.label.localeCompare(right.label),
    );
  }, [options, query]);

  const focused = shown.find((option) => option.value === highlight) ?? shown.find((option) => option.current === true);

  useEffect(() => {
    if (focused === undefined) {
      setDetail(undefined);

      return;
    }

    let cancelled = false;
    engineClient()
      .call('detail', characterId, focused.value)
      .then(
        (loaded) => !cancelled && setDetail(loaded),
        () => !cancelled && setDetail(undefined),
      );

    return () => {
      cancelled = true;
    };
  }, [characterId, focused?.value]);

  /** Picks `option`; one whose prerequisites can't be checked only when the player has confirmed them (`confirmed`). */
  const choose = async (option: OptionView, confirmed = false): Promise<void> => {
    if (selected === undefined || !(option.available || (confirmed && option.unchecked === true))) {
      return;
    }

    setError(undefined);
    setWorking(true);

    try {
      const result = await edit(characterId, { field: 'selectSlot', slot: selected.key, selection: option.value } as never, { save });
      setNotice(result.cleared.length > 0 ? `Cleared because they no longer fit: ${result.cleared.join(', ')}` : undefined);
      // Move on to the next slot that needs a choice.
      const index = slots.findIndex((slot) => slot.key === selected.key);
      const next = [...slots.slice(index + 1), ...slots.slice(0, index)].find((slot) => slot.status === 'open' || slot.status === 'invalid');

      if (next !== undefined && result.cleared.length === 0) {
        setSelectedKey(next.key);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setWorking(false);
    }
  };

  const clear = async (): Promise<void> => {
    if (selected === undefined) {
      return;
    }

    setError(undefined);

    try {
      const result = await edit(characterId, { field: 'clearSlot', slot: selected.key } as never, { save });
      setNotice(result.cleared.length > 0 ? `Also cleared: ${result.cleared.join(', ')}` : undefined);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const onKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    const index = shown.findIndex((option) => option.value === focused?.value);

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = shown[Math.min(shown.length - 1, Math.max(0, index + step))];
      setHighlight(next?.value);
      document.querySelector(`[data-option="${CSS.escape(next?.label ?? '')}"]`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      const target = focused ?? shown.find((option) => option.available);

      if (target !== undefined) {
        void choose(target);
      }
    }
  };

  if (slots.length === 0) {
    return (
      <Text c="dimmed" size="sm">
        {emptyText ?? 'Nothing to choose here.'}
      </Text>
    );
  }

  return (
    <Grid gap="sm">
      <Grid.Col span={{ base: 12, md: 4, lg: 3 }}>
        <Card withBorder p={4}>
          <ScrollArea.Autosize mah={listHeight + 70}>
            <Stack gap={2}>
              {slots.map((slot) => (
                <SlotRow key={slot.key} slot={slot} active={slot.key === selectedKey} onClick={() => setSelectedKey(slot.key)} />
              ))}
            </Stack>
          </ScrollArea.Autosize>
        </Card>
      </Grid.Col>
      <Grid.Col span={{ base: 12, md: 8, lg: 4 }}>
        <Card withBorder p="xs" data-options-for={optionsFor} data-loading={loadingOptions || working ? 'true' : 'false'}>
          <Group justify="space-between" mb={6} wrap="nowrap">
            <Text fw={700} size="sm" truncate>
              {selected?.label ?? 'Choose a slot'}
              {selected?.status === 'planned' ? ` (opens at level ${selected.level})` : ''}
            </Text>
            {selected !== undefined && selected.selection !== undefined && (
              <Group gap={4} wrap="nowrap">
                {notes !== undefined && (
                  <EntryNoteButton
                    characterId={characterId}
                    noteKey={`slot:${selected.key}`}
                    note={notes[`slot:${selected.key}`]}
                    subject={selected.selectionName ?? selected.label}
                    disabled={notesDisabled}
                  />
                )}
                <Button size="compact-xs" variant="subtle" color="red" onClick={() => void clear()}>
                  Clear
                </Button>
              </Group>
            )}
          </Group>
          <TextInput
            ref={search}
            size="xs"
            placeholder="Filter… (↑/↓, Enter to choose)"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={onKey}
            aria-label="Filter options"
            mb={6}
          />
          {error !== undefined && (
            <Alert color="red" p="xs" mb={6} withCloseButton onClose={() => setError(undefined)} title="Not allowed">
              {error}
            </Alert>
          )}
          {notice !== undefined && (
            <Alert color="orange" p="xs" mb={6} withCloseButton onClose={() => setNotice(undefined)}>
              {notice}
            </Alert>
          )}
          <ScrollArea h={listHeight}>
            {loadingOptions && options === undefined ? (
              <Loader size="sm" />
            ) : shown.length === 0 ? (
              <Text size="sm" c={selected?.empty === undefined ? 'dimmed' : 'orange'} data-empty-reason={selected?.empty === undefined ? undefined : 'true'}>
                {selected?.status === 'hidden' ? 'This pick is kept for a slot the character no longer has.' : (selected?.empty ?? 'Nothing is offered here.')}
              </Text>
            ) : (
              <Stack gap={1}>
                {shown.map((option) => (
                  <OptionRow
                    key={option.value}
                    option={option}
                    active={option.value === focused?.value}
                    onFocus={() => setHighlight(option.value)}
                    onChoose={() => void choose(option)}
                  />
                ))}
              </Stack>
            )}
          </ScrollArea>
          <Text size="xs" c="dimmed" mt={4}>
            {shown.filter((option) => option.available).length} available
            {shown.some((option) => option.unchecked === true) ? `, ${shown.filter((option) => option.unchecked === true).length} with prerequisites to check yourself` : ''}
            {shown.some((option) => !option.available && option.unchecked !== true)
              ? `, ${shown.filter((option) => !option.available && option.unchecked !== true).length} not available`
              : ''}
          </Text>
        </Card>
      </Grid.Col>
      <Grid.Col span={{ base: 12, lg: 5 }}>
        <Card withBorder p="sm" mih={200}>
          {focused === undefined ? (
            <Text size="sm" c="dimmed">
              Select an option to read it.
            </Text>
          ) : (
            <Stack gap="xs">
              <ScrollArea.Autosize mah={listHeight}>
                <Detail detail={detail} option={focused} />
              </ScrollArea.Autosize>
              <Group>
                {focused.unchecked === true && focused.current !== true ? (
                  <Button size="xs" color="orange" loading={working} onClick={() => void choose(focused, true)} data-confirm-prerequisites="true">
                    {`I meet the prerequisites: choose ${focused.label}`}
                  </Button>
                ) : (
                  <Button size="xs" disabled={!focused.available || focused.current === true} loading={working} onClick={() => void choose(focused)}>
                    {focused.current === true ? 'Chosen' : `Choose ${focused.label}`}
                  </Button>
                )}
              </Group>
            </Stack>
          )}
        </Card>
      </Grid.Col>
    </Grid>
  );
}
