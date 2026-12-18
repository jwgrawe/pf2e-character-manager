/**
 * The one picker every Build choice opens (ADR 0018, after the design brief's R6): a wide dialog over the timeline
 * with the slot and its level named in the title, scope tabs where the options fall into kinds (class feats,
 * dedications, archetype feats, all), always-visible filters (level, rarity, traits, source, action cost) with
 * removable tokens and one Reset, a search over names, traits and rules text, a list in fixed columns grouped
 * eligible, "check yourself" and a collapsed "Not eligible" group with the reason on each row, and a detail pane that
 * is never empty: the rules text, each prerequisite met or not for this character, and what the pick asks next.
 * Choose / Clear / Cancel; "Pick anyway…" on an option the rules refuse (the owner's decision: always allowed, always
 * flagged, with a note). Keyboard: type to search, ↑/↓ to move, Enter to choose, Esc to close.
 */
import { Alert, Badge, Button, Checkbox, CloseButton, Group, Loader, Modal, MultiSelect, RangeSlider, ScrollArea, SegmentedControl, Stack, Text, Textarea, TextInput, Title, UnstyledButton } from '@mantine/core';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import type { ActionCost, OptionView, SlotView } from '../../engine/build-view';
import type { EntryDetailView } from '../../engine/desktop-engine';
import { engineClient, useApp } from '../../state/app-store';
import { EntryDetailBody } from '../EntryDetail';
import { EntryNoteButton } from '../notes/EntryNote';
import { ACTION_GLYPHS, ACTION_NAMES } from './glyphs';

/** The tab an option list is narrowed to: the slot's own kind, dedications, other archetype feats, or everything. */
type Scope = 'own' | 'dedication' | 'archetype' | 'all';

interface Facets {
  readonly scope: Scope;
  readonly levels: readonly [number, number] | undefined;
  readonly rarities: ReadonlyArray<string>;
  readonly traits: ReadonlyArray<string>;
  readonly sources: ReadonlyArray<string>;
  readonly costs: ReadonlyArray<string>;
}

const NO_FACETS: Facets = { scope: 'own', levels: undefined, rarities: [], traits: [], sources: [], costs: [] };

/** The filters last used per kind of slot, for the session (design brief R6). */
const REMEMBERED = new Map<string, Facets>();

/** How many rows of one group are drawn before "Show all". */
const ROW_CAP = 300;

const RARITY_ORDER = ['common', 'uncommon', 'rare', 'unique'];

/** "Player Core 2" → "PC2", "Our Campaign Homebrew" → "OCH": a source in a fixed narrow column. */
export function sourceAbbreviation(title: string | undefined): string {
  if (title === undefined) {
    return '';
  }

  return title
    .replaceAll(/[()]/gu, '')
    .split(/\s+/u)
    .filter((word) => word !== '' && !['of', 'the', 'and', 'a'].includes(word.toLowerCase()))
    .map((word) => (/^\d+$/u.test(word) ? word : word[0]?.toUpperCase() ?? ''))
    .join('')
    .slice(0, 5);
}

/** Which group an option falls in: eligible, prerequisites to check yourself, or not eligible. */
function groupOf(option: OptionView): 'eligible' | 'check' | 'not' {
  return option.available ? 'eligible' : option.unchecked === true ? 'check' : 'not';
}

function scopeLabel(slot: SlotView): string {
  return slot.label.endsWith(' feat') ? `${slot.label.replace(/ feat$/u, '')} feats` : slot.label;
}

/** The options `facets` and `query` let through, name matches first. */
function filtered(options: ReadonlyArray<OptionView>, facets: Facets, query: string): Array<OptionView> {
  const needle = query.trim().toLowerCase();
  const [low, high] = facets.levels ?? [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
  const kept = options.filter((option) => {
    if (facets.scope === 'own' && option.scope !== undefined && option.current !== true) return false;
    if ((facets.scope === 'dedication' || facets.scope === 'archetype') && option.scope !== facets.scope) return false;
    if (option.level !== undefined && (option.level < low || option.level > high)) return false;
    if (facets.rarities.length > 0 && !facets.rarities.includes(option.rarity ?? 'common')) return false;
    if (facets.traits.length > 0 && !facets.traits.every((trait) => option.traits?.includes(trait) === true)) return false;
    if (facets.sources.length > 0 && !facets.sources.includes(option.source ?? '')) return false;
    if (facets.costs.length > 0 && !facets.costs.includes(option.actionCost ?? 'passive')) return false;

    if (needle !== '') {
      const named = option.label.toLowerCase().includes(needle);
      const traited = option.traits?.some((trait) => trait.toLowerCase().includes(needle)) === true;

      return named || traited || option.text?.includes(needle) === true || option.detail?.toLowerCase().includes(needle) === true;
    }

    return true;
  });

  const leveled = kept.some((option) => option.level !== undefined);
  const nameRank = (option: OptionView): number => (needle === '' ? 0 : option.label.toLowerCase().startsWith(needle) ? 0 : option.label.toLowerCase().includes(needle) ? 1 : 2);

  return kept.toSorted(
    (left, right) =>
      nameRank(left) - nameRank(right) || (leveled ? (left.level ?? 0) - (right.level ?? 0) || left.label.localeCompare(right.label) : 0),
  );
}

function OptionRow({ option, active, onSelect, onChoose }: { readonly option: OptionView; readonly active: boolean; readonly onSelect: () => void; readonly onChoose: () => void }) {
  const group = groupOf(option);

  return (
    <UnstyledButton
      className={`picker-row${active ? ' active' : ''}${group === 'eligible' ? '' : ` ${group}`}`}
      onClick={onSelect}
      onDoubleClick={onChoose}
      data-option={option.label}
      data-value={option.value}
      data-group={group}
      aria-label={option.label}
      aria-selected={active}
      role="option"
    >
      <span className="picker-name">
        <span className="picker-label">{option.label}</span>
        {group === 'not' && option.note !== undefined && <span className="picker-reason">{option.note}</span>}
        {group === 'check' && <span className="picker-reason check">Prerequisites to check yourself</span>}
      </span>
      <span className="picker-cell" title={option.current === true ? 'The current pick' : undefined}>
        {option.current === true ? '✓' : ''}
      </span>
      <span className="picker-cell" title={option.rarity}>
        {option.rarity !== undefined && option.rarity !== 'common' ? <span className={`rarity ${option.rarity}`}>{option.rarity[0]?.toUpperCase()}</span> : ''}
      </span>
      <span className="picker-cell glyph" title={option.actionCost === undefined ? undefined : ACTION_NAMES[option.actionCost]}>
        {option.actionCost === undefined ? '' : ACTION_GLYPHS[option.actionCost]}
      </span>
      <span className="picker-cell level">{option.level ?? ''}</span>
      <span className="picker-cell source" title={option.source}>
        {option.homebrew === true ? <span className="homebrew-dot" title="Homebrew" /> : null}
        {sourceAbbreviation(option.source)}
      </span>
    </UnstyledButton>
  );
}

function GroupHeader({ children, count, onToggle, open }: { readonly children: ReactNode; readonly count: number; readonly onToggle?: () => void; readonly open?: boolean }) {
  return (
    <div className="picker-group">
      {onToggle === undefined ? (
        <Text className="card-title">
          {children} ({count})
        </Text>
      ) : (
        <UnstyledButton onClick={onToggle} className="card-title" aria-expanded={open} data-testid="not-eligible-toggle">
          {open === true ? '▾' : '▸'} {children} ({count})
        </UnstyledButton>
      )}
    </div>
  );
}

/** The selected option in full: never empty, it shows at least what the option itself says. */
function DetailPane({ option, detail, loading }: { readonly option: OptionView; readonly detail: EntryDetailView | null | undefined; readonly loading: boolean }) {
  const group = groupOf(option);
  const checks = option.prerequisiteChecks ?? [];

  const extra = (
    <Stack gap={6}>
      {group === 'eligible' && option.current !== true && option.prerequisites !== undefined && (
        <Text size="xs" c="teal">
          ✓ The character meets its prerequisites.
        </Text>
      )}
      {group === 'check' && (
        <Alert color="orange" p="xs" title="Check these yourself">
          {option.note}
        </Alert>
      )}
      {group === 'not' && option.note !== undefined && (
        <Alert color="red" p="xs" title="Not eligible" data-testid="not-eligible-reason">
          {option.note}
        </Alert>
      )}
      {checks.length > 0 && (
        <div>
          <Text size="xs" fw={700} c="dimmed" tt="uppercase">
            Prerequisites
          </Text>
          <ul className="prereq-list" data-testid="prerequisite-checks">
            {checks.map((check) => (
              <li key={check.text} data-status={check.status}>
                <span className="prereq-mark">{check.status === 'met' ? '✓' : check.status === 'unmet' ? '✗' : '?'}</span>
                {check.text}
                {check.status === 'unknown' ? <span className="prereq-note"> (not checked: see for yourself)</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}
      {option.opensChoices !== undefined && option.opensChoices.length > 0 && (
        <Text size="sm" data-testid="opens-choices">
          <b>You will also choose:</b> {option.opensChoices.join(' · ')}
        </Text>
      )}
    </Stack>
  );

  return (
    <Stack gap={6} data-testid="picker-detail">
      <Group gap={8} wrap="nowrap" align="baseline">
        <Title order={4} lh={1.2}>
          {detail?.name ?? option.label}
        </Title>
        {option.actionCost !== undefined && (
          <Text size="lg" title={ACTION_NAMES[option.actionCost]}>
            {ACTION_GLYPHS[option.actionCost]}
          </Text>
        )}
        {loading && <Loader size="xs" />}
      </Group>
      {option.detail !== undefined && (
        <Text size="sm" c="dimmed">
          {option.detail}
        </Text>
      )}
      {detail !== undefined && detail !== null ? (
        <EntryDetailBody detail={{ ...detail, facts: detail.facts.filter((fact) => fact.label !== 'Prerequisites' || checks.length === 0) }}>{extra}</EntryDetailBody>
      ) : (
        <>
          {extra}
          {option.source !== undefined && (
            <Text size="xs" c="dimmed">
              {option.source}
              {option.homebrew === true ? ' (homebrew)' : ''}
            </Text>
          )}
          {!loading && option.note === undefined && option.detail === undefined && (
            <Text size="sm" c="dimmed">
              {option.label}: no further rules text.
            </Text>
          )}
        </>
      )}
    </Stack>
  );
}

export interface PickerProps {
  readonly characterId: string;
  /** The slot to open, and the slots to move on to after a pick (the other open slots of its kind at its level). */
  readonly slotKey: string;
  readonly queue?: ReadonlyArray<string>;
  readonly onClose: () => void;
}

/** The shared picker dialog; reads the slot from the character's build, so it follows every change. */
export function Picker({ characterId, slotKey, queue = [], onClose }: PickerProps) {
  const build = useApp((state) => state.builds[characterId]?.view);
  const edit = useApp((state) => state.edit);
  const [key, setKey] = useState(slotKey);
  const slot = build?.slots.find((each) => each.key === key) ?? build?.hidden.find((each) => each.key === key);
  const memory = slot === undefined ? '' : `${slot.kind}:${slot.label}`;
  const [options, setOptions] = useState<ReadonlyArray<OptionView>>();
  const [optionsFor, setOptionsFor] = useState<string>();
  const [query, setQuery] = useState('');
  const [facets, setFacets] = useState<Facets>(REMEMBERED.get(memory) ?? NO_FACETS);
  const [highlight, setHighlight] = useState<string>();
  const [detail, setDetail] = useState<EntryDetailView | null>();
  const [detailLoading, setDetailLoading] = useState(false);
  const [showIneligible, setShowIneligible] = useState(false);
  const [showAll, setShowAll] = useState<ReadonlySet<string>>(new Set());
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [anyway, setAnyway] = useState<string>();
  const [overrideNote, setOverrideNote] = useState('');
  const [timing, setTiming] = useState<{ open?: number; filter?: number; filters?: number }>({});
  const opened = useRef(performance.now());
  const filterStarted = useRef<number | undefined>(undefined);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    REMEMBERED.set(memory, facets);
  }, [memory, facets]);

  // Options for the slot, read again whenever the build changes (a pick elsewhere can change what it offers).
  useEffect(() => {
    let live = true;
    void engineClient()
      .call('options', characterId, key)
      .then(
        (loaded) => {
          if (live) {
            setOptions(loaded);
            setOptionsFor(key);
          }
        },
        (caught: unknown) => {
          if (live) {
            setError(caught instanceof Error ? caught.message : String(caught));
            setOptions([]);
            setOptionsFor(key);
          }
        },
      );

    return () => {
      live = false;
    };
  }, [characterId, key, build]);

  useEffect(() => {
    opened.current = performance.now();
    setQuery('');
    setHighlight(undefined);
    setAnyway(undefined);
    setNotice(undefined);
    setShowIneligible(false);
    setShowAll(new Set());
    setFacets(REMEMBERED.get(memory) ?? NO_FACETS);
    search.current?.focus();
    // `memory` follows `key`; reset only when the slot changes.
  }, [key]);

  const loaded = options !== undefined && optionsFor === key;
  const scopes = useMemo(() => {
    const present = new Set((options ?? []).map((option) => option.scope ?? 'own'));

    // A free archetype slot offers only archetype feats: no "own" tab then, and it opens on dedications.
    return present.size > 1
      ? ([...(present.has('own') ? ['own'] : []), ...(present.has('dedication') ? ['dedication'] : []), ...(present.has('archetype') ? ['archetype'] : []), 'all'] as Array<Scope>)
      : [];
  }, [options]);
  const effective: Facets = scopes.length === 0 || scopes.includes(facets.scope) ? facets : { ...facets, scope: scopes[0] ?? 'all' };
  const shown = useMemo(() => filtered(options ?? [], scopes.length === 0 ? { ...effective, scope: 'all' } : effective, query), [options, effective, query, scopes.length]);
  const groups = useMemo(
    () => ({
      eligible: shown.filter((option) => groupOf(option) === 'eligible'),
      check: shown.filter((option) => groupOf(option) === 'check'),
      not: shown.filter((option) => groupOf(option) === 'not'),
    }),
    [shown],
  );
  const navigable = useMemo(() => [...groups.eligible, ...groups.check, ...(showIneligible ? groups.not : [])], [groups, showIneligible]);
  const focused =
    shown.find((option) => option.value === highlight) ??
    shown.find((option) => option.current === true) ??
    groups.eligible[0] ??
    groups.check[0] ??
    groups.not[0];

  // Open and filter timings, measured to the paint after the list changes.
  useLayoutEffect(() => {
    if (loaded && timing.open === undefined) {
      requestAnimationFrame(() => setTiming((current) => ({ ...current, open: Math.round(performance.now() - opened.current) })));
    }

    if (filterStarted.current !== undefined) {
      const started = filterStarted.current;
      filterStarted.current = undefined;
      requestAnimationFrame(() => setTiming((current) => ({ ...current, filter: Math.round(performance.now() - started), filters: (current.filters ?? 0) + 1 })));
    }
  }, [loaded, shown, timing.open]);

  useEffect(() => {
    setTiming({});
  }, [key]);

  useEffect(() => {
    if (focused === undefined) {
      setDetail(undefined);

      return;
    }

    let live = true;
    setDetailLoading(true);
    void engineClient()
      .call('detail', characterId, focused.value)
      .then(
        (found) => {
          if (live) {
            setDetail(found ?? null);
            setDetailLoading(false);
          }
        },
        () => {
          if (live) {
            setDetail(null);
            setDetailLoading(false);
          }
        },
      );

    return () => {
      live = false;
    };
  }, [characterId, focused?.value]);

  useEffect(() => {
    setOverrideNote(slot?.override?.note ?? '');
  }, [slot?.override?.note, key]);

  const levels = useMemo(() => {
    const values = (options ?? []).flatMap((option) => (option.level === undefined ? [] : [option.level]));

    return values.length === 0 ? undefined : ([Math.min(...values), Math.max(...values)] as const);
  }, [options]);
  const traits = useMemo(() => [...new Set((options ?? []).flatMap((option) => option.traits ?? []))].toSorted(), [options]);
  const sources = useMemo(() => [...new Set((options ?? []).flatMap((option) => (option.source === undefined ? [] : [option.source])))].toSorted(), [options]);
  const rarities = useMemo(() => RARITY_ORDER.filter((rarity) => (options ?? []).some((option) => (option.rarity ?? 'common') === rarity)), [options]);
  const costs = useMemo(() => {
    const present = new Set((options ?? []).map((option) => option.actionCost ?? 'passive'));

    return present.size > 1 ? (['one', 'two', 'three', 'reaction', 'free', 'variable', 'longer', 'passive'] as const).filter((cost) => present.has(cost)) : [];
  }, [options]);
  const spells = slot?.category === 'spells';

  const setFacet = (next: Partial<Facets>): void => {
    filterStarted.current = performance.now();
    setFacets((current) => ({ ...current, ...next }));
  };

  const tokens: Array<{ key: string; label: string; remove: () => void }> = [
    ...(facets.levels === undefined ? [] : [{ key: 'levels', label: `${spells ? 'Rank' : 'Level'} ${facets.levels[0]}–${facets.levels[1]}`, remove: () => setFacet({ levels: undefined }) }]),
    ...facets.rarities.map((rarity) => ({ key: `r:${rarity}`, label: rarity, remove: () => setFacet({ rarities: facets.rarities.filter((each) => each !== rarity) }) })),
    ...facets.traits.map((trait) => ({ key: `t:${trait}`, label: `trait: ${trait}`, remove: () => setFacet({ traits: facets.traits.filter((each) => each !== trait) }) })),
    ...facets.sources.map((source) => ({ key: `s:${source}`, label: sourceAbbreviation(source), remove: () => setFacet({ sources: facets.sources.filter((each) => each !== source) }) })),
    ...facets.costs.map((cost) => ({ key: `c:${cost}`, label: cost === 'passive' ? 'no action' : ACTION_NAMES[cost as ActionCost], remove: () => setFacet({ costs: facets.costs.filter((each) => each !== cost) }) })),
  ];

  /** The next open slot of the queue after a pick, if any. */
  const nextInQueue = (): string | undefined => {
    const latest = useApp.getState().builds[characterId]?.view;

    return queue.find((each) => each !== key && latest?.slots.find((candidate) => candidate.key === each)?.status === 'open');
  };

  const run = async (patch: Record<string, unknown>, advance: boolean): Promise<void> => {
    setError(undefined);
    setWorking(true);

    try {
      const result = await edit(characterId, patch as never);
      const next = advance && result.cleared.length === 0 ? nextInQueue() : undefined;

      if (result.cleared.length > 0) {
        setNotice(`Cleared because they no longer fit: ${result.cleared.join(', ')}`);
      } else if (next !== undefined) {
        setKey(next);
      } else if (advance) {
        onClose();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setWorking(false);
    }
  };

  const choose = (option: OptionView | undefined, confirmed = false): void => {
    if (option === undefined || option.current === true || working) {
      return;
    }

    if (option.available || (confirmed && option.unchecked === true)) {
      void run({ field: 'selectSlot', slot: key, selection: option.value }, true);
    }
  };

  const pickAnyway = (option: OptionView): void => {
    void run({ field: 'overrideSlot', slot: key, selection: option.value, ...(overrideNote.trim() === '' ? {} : { note: overrideNote.trim() }) }, true);
  };

  const onKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    const index = navigable.findIndex((option) => option.value === focused?.value);

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = navigable[Math.min(navigable.length - 1, Math.max(0, index + (event.key === 'ArrowDown' ? 1 : -1)))];

      if (next !== undefined) {
        setHighlight(next.value);
        list.current?.querySelector(`[data-value="${CSS.escape(next.value)}"]`)?.scrollIntoView({ block: 'nearest' });
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(focused);
    }
  };

  const rows = (group: 'eligible' | 'check' | 'not', items: ReadonlyArray<OptionView>): ReactNode => {
    const capped = showAll.has(group) ? items : items.slice(0, ROW_CAP);

    return (
      <>
        {capped.map((option) => (
          <OptionRow key={option.value} option={option} active={option.value === focused?.value} onSelect={() => setHighlight(option.value)} onChoose={() => choose(option)} />
        ))}
        {capped.length < items.length && (
          <Button size="compact-xs" variant="subtle" onClick={() => setShowAll(new Set([...showAll, group]))}>
            Show all {items.length}
          </Button>
        )}
      </>
    );
  };

  const position = queue.length > 1 ? queue.indexOf(key) + 1 : 0;
  const title =
    slot === undefined
      ? 'Choose'
      : `Choose: Level ${slot.level} · ${slot.label}${slot.hint === undefined ? '' : ` (${slot.hint})`}${slot.status === 'planned' ? ' · a plan' : ''}`;

  return (
    <Modal
      opened
      onClose={onClose}
      size="calc(100vw - 64px)"
      padding={0}
      withCloseButton={false}
      yOffset="3vh"
      trapFocus
      returnFocus
      classNames={{ content: 'picker-modal' }}
      aria-label={title}
    >
      <div className="picker" data-testid="picker" data-slot={key} data-options-for={loaded ? key : undefined} data-loading={!loaded || working ? 'true' : 'false'} data-open-ms={timing.open} data-filter-ms={timing.filter} data-filters={timing.filters ?? 0}>
        <div className="picker-head">
          <Group justify="space-between" wrap="nowrap" gap="sm">
            <Stack gap={0} style={{ minWidth: 0 }}>
              <Title order={4} lineClamp={1}>
                {title}
              </Title>
              <Text size="xs" c="dimmed">
                {slot?.status === 'planned'
                  ? `Level ${slot.level} is not reached yet: this pick is a plan, checked again when the character gets there.`
                  : slot?.category === 'feats'
                    ? `Feats up to level ${slot.level}. Eligible first; not eligible ones are listed with why.`
                    : 'Eligible options first; not eligible ones are listed with why.'}
                {position > 0 ? ` · ${position} of ${queue.length}` : ''}
              </Text>
            </Stack>
            <Group gap="xs" wrap="nowrap">
              <TextInput
                ref={search}
                size="sm"
                w={340}
                placeholder="Search names, traits and rules text"
                value={query}
                onChange={(event) => {
                  filterStarted.current = performance.now();
                  setQuery(event.currentTarget.value);
                }}
                onKeyDown={onKey}
                aria-label="Search options"
                data-autofocus
              />
              <CloseButton onClick={onClose} aria-label="Close the picker" size="lg" />
            </Group>
          </Group>
          {scopes.length > 0 && (
            <SegmentedControl
              mt={6}
              size="xs"
              value={effective.scope}
              onChange={(value) => setFacet({ scope: value as Scope })}
              data={scopes.map((scope) => {
                const count = (options ?? []).filter((option) => (scope === 'all' ? true : scope === 'own' ? option.scope === undefined : option.scope === scope)).length;
                const label = scope === 'own' && slot !== undefined ? scopeLabel(slot) : scope === 'dedication' ? 'Dedications' : scope === 'archetype' ? 'Archetype feats' : 'All';

                return { value: scope, label: `${label} (${count})` };
              })}
              data-testid="picker-scopes"
            />
          )}
        </div>
        <div className="picker-body">
          <ScrollArea className="picker-facets" type="auto" data-testid="picker-facets">
            <Stack gap="sm" p="sm">
              <Text className="card-title">Filters</Text>
              {levels !== undefined && levels[0] < levels[1] && (
                <div>
                  <Text size="xs" fw={600} mb={4}>
                    {spells ? 'Rank' : 'Level'} {(facets.levels ?? levels)[0]}–{(facets.levels ?? levels)[1]}
                  </Text>
                  <RangeSlider
                    size="sm"
                    min={levels[0]}
                    max={levels[1]}
                    minRange={0}
                    step={1}
                    value={[facets.levels?.[0] ?? levels[0], facets.levels?.[1] ?? levels[1]]}
                    onChange={(value) => setFacet({ levels: value[0] === levels[0] && value[1] === levels[1] ? undefined : [value[0], value[1]] })}
                    label={null}
                    aria-label={spells ? 'Rank range' : 'Level range'}
                  />
                </div>
              )}
              {rarities.length > 1 && (
                <Checkbox.Group label="Rarity" size="xs" value={[...facets.rarities]} onChange={(value) => setFacet({ rarities: value })}>
                  <Stack gap={4} mt={4}>
                    {rarities.map((rarity) => (
                      <Checkbox key={rarity} value={rarity} label={rarity[0]?.toUpperCase() + rarity.slice(1)} size="xs" />
                    ))}
                  </Stack>
                </Checkbox.Group>
              )}
              {traits.length > 0 && (
                <MultiSelect
                  label="Traits (all of)"
                  size="xs"
                  data={traits}
                  value={[...facets.traits]}
                  onChange={(value) => setFacet({ traits: value })}
                  searchable
                  placeholder="Add a trait"
                  comboboxProps={{ withinPortal: true }}
                  maxDropdownHeight={240}
                />
              )}
              {sources.length > 1 && (
                <Checkbox.Group label="Source" size="xs" value={[...facets.sources]} onChange={(value) => setFacet({ sources: value })}>
                  <Stack gap={4} mt={4}>
                    {sources.map((source) => (
                      <Checkbox key={source} value={source} label={source} size="xs" />
                    ))}
                  </Stack>
                </Checkbox.Group>
              )}
              {costs.length > 0 && (
                <Checkbox.Group label="Action cost" size="xs" value={[...facets.costs]} onChange={(value) => setFacet({ costs: value })}>
                  <Stack gap={4} mt={4}>
                    {costs.map((cost) => (
                      <Checkbox key={cost} value={cost} label={cost === 'passive' ? 'No action' : `${ACTION_GLYPHS[cost]} ${ACTION_NAMES[cost]}`} size="xs" />
                    ))}
                  </Stack>
                </Checkbox.Group>
              )}
              <Button size="compact-xs" variant="default" onClick={() => setFacet({ ...NO_FACETS, scope: facets.scope })} disabled={tokens.length === 0} data-testid="picker-reset">
                Reset filters
              </Button>
            </Stack>
          </ScrollArea>
          <div className="picker-list-pane">
            {tokens.length > 0 && (
              <Group gap={4} px="sm" pt={6} data-testid="picker-tokens">
                {tokens.map((token) => (
                  <Badge key={token.key} variant="light" color="gray" size="sm" rightSection={<CloseButton size="xs" onClick={token.remove} aria-label={`Remove filter ${token.label}`} />} style={{ textTransform: 'none' }}>
                    {token.label}
                  </Badge>
                ))}
              </Group>
            )}
            <div className="picker-columns" aria-hidden="true">
              <span>Name</span>
              <span />
              <span title="Rarity">R</span>
              <span title="Actions">Act</span>
              <span className="level">{spells ? 'Rk' : 'Lvl'}</span>
              <span>Src</span>
            </div>
            <ScrollArea className="picker-list" type="auto" viewportRef={list}>
              {!loaded ? (
                <Group p="sm">
                  <Loader size="sm" />
                </Group>
              ) : shown.length === 0 ? (
                <Text size="sm" p="sm" c={slot?.empty === undefined ? 'dimmed' : 'orange'} data-empty-reason={slot?.empty === undefined ? undefined : 'true'}>
                  {(options ?? []).length === 0 ? (slot?.empty ?? 'Nothing is offered here.') : 'Nothing matches the search and filters.'}
                </Text>
              ) : (
                <div role="listbox" aria-label="Options">
                  <GroupHeader count={groups.eligible.length}>Eligible</GroupHeader>
                  {rows('eligible', groups.eligible)}
                  {groups.check.length > 0 && <GroupHeader count={groups.check.length}>Check yourself</GroupHeader>}
                  {rows('check', groups.check)}
                  {groups.not.length > 0 && (
                    <GroupHeader count={groups.not.length} open={showIneligible} onToggle={() => setShowIneligible(!showIneligible)}>
                      Not eligible
                    </GroupHeader>
                  )}
                  {showIneligible && rows('not', groups.not)}
                </div>
              )}
            </ScrollArea>
          </div>
          <ScrollArea className="picker-detail" type="auto">
            <div style={{ padding: 'var(--mantine-spacing-sm)' }}>
              {focused === undefined ? (
                <Text size="sm" c="dimmed">
                  {loaded ? 'Nothing to show: no option matches.' : 'Reading the options…'}
                </Text>
              ) : (
                <DetailPane option={focused} detail={detail} loading={detailLoading} />
              )}
            </div>
          </ScrollArea>
        </div>
        <div className="picker-foot">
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
          {anyway !== undefined && focused !== undefined && anyway === focused.value && (
            <Alert color="orange" p="xs" mb={6} title={`Pick ${focused.label} anyway?`} data-testid="pick-anyway-panel">
              <Text size="sm" mb={6}>
                The rules say no ({focused.note ?? 'not eligible'}). It will be kept as an override, flagged on the character in Build and on the Sheet. Add a note on why, such as the GM&apos;s ruling.
              </Text>
              <Group align="flex-end" wrap="nowrap">
                <Textarea size="xs" autosize minRows={1} maxRows={3} style={{ flex: 1 }} placeholder="Note (optional): GM allowed it…" value={overrideNote} onChange={(event) => setOverrideNote(event.currentTarget.value)} aria-label="Override note" />
                <Button size="xs" variant="default" onClick={() => setAnyway(undefined)}>
                  Back
                </Button>
                <Button size="xs" color="orange" loading={working} onClick={() => pickAnyway(focused)} data-testid="confirm-pick-anyway">
                  Pick {focused.label} anyway
                </Button>
              </Group>
            </Alert>
          )}
          {slot?.override !== undefined && focused?.current === true && (
            <Alert color="orange" p="xs" mb={6} title="Picked anyway (an override)">
              <Group align="flex-end" wrap="nowrap">
                <Textarea size="xs" autosize minRows={1} maxRows={3} style={{ flex: 1 }} value={overrideNote} onChange={(event) => setOverrideNote(event.currentTarget.value)} aria-label="Override note" />
                <Button
                  size="xs"
                  variant="light"
                  color="orange"
                  disabled={overrideNote.trim() === (slot.override.note ?? '')}
                  onClick={() => void run({ field: 'overrideSlot', slot: key, selection: focused.value, note: overrideNote.trim() }, false)}
                >
                  Save note
                </Button>
              </Group>
            </Alert>
          )}
          <Group justify="space-between" wrap="nowrap">
            <Text size="xs" c="dimmed" data-testid="picker-counts">
              {groups.eligible.length} eligible · {groups.check.length} to check · {groups.not.length} not eligible
              {timing.open === undefined ? '' : ` · opened in ${timing.open} ms`}
            </Text>
            <Group gap="xs" wrap="nowrap">
              {slot?.selection !== undefined && (
                <>
                  {build !== undefined && (
                    <EntryNoteButton characterId={characterId} noteKey={`slot:${key}`} note={build.entryNotes[`slot:${key}`]} subject={slot.selectionName ?? slot.label} />
                  )}
                  <Button size="sm" variant="subtle" color="red" disabled={working} onClick={() => void run({ field: 'clearSlot', slot: key }, false).then(onClose)} data-testid="picker-clear">
                    Clear pick
                  </Button>
                </>
              )}
              <Button size="sm" variant="default" onClick={onClose}>
                Cancel
              </Button>
              {focused === undefined || focused.current === true ? (
                <Button size="sm" disabled>
                  {focused?.current === true ? 'Chosen' : 'Choose'}
                </Button>
              ) : groupOf(focused) === 'check' ? (
                <Button size="sm" color="orange" loading={working} onClick={() => choose(focused, true)} data-confirm-prerequisites="true">
                  I meet the prerequisites: choose {focused.label}
                </Button>
              ) : groupOf(focused) === 'not' ? (
                <Button size="sm" color="orange" variant="light" onClick={() => setAnyway(focused.value)} data-testid="pick-anyway">
                  Pick anyway…
                </Button>
              ) : (
                <Button size="sm" loading={working} onClick={() => choose(focused)} data-testid="picker-choose">
                  Choose {focused.label}
                </Button>
              )}
            </Group>
          </Group>
        </div>
      </div>
    </Modal>
  );
}
