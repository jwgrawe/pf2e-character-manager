/**
 * The origins of a character at 1st level (ADR 0018, after the design brief's R4): a card each for ancestry, heritage,
 * background, class and deity, saying what the pick grants (Hit Points, Speed, trained skills, boosts…) as the engine
 * reads it from the entry, with the choices the pick asks for under it. Clicking the pick opens the shared picker;
 * "Rules" opens the entry's rules text.
 */
import { Button, Text, UnstyledButton } from '@mantine/core';
import { useEffect, useState } from 'react';

import type { SlotView } from '../../engine/build-view';
import type { EntryDetailView } from '../../engine/desktop-engine';
import { engineClient } from '../../state/app-store';
import { EntryDetailModal } from '../EntryDetail';
import { childrenByParent, useOpenPicker } from './build-ui';
import { NestedCell } from './ChoiceCell';
import { CELL_MARKS, cellName, cellState } from './glyphs';

const ROOTS = ['ancestry', 'heritage', 'background', 'class', 'second-class', 'deity'];

/** The facts worth a line on a card, in this order; the rest are in the rules text. */
const FACT_ORDER = ['Hit Points', 'Size', 'Speed', 'Attribute boosts', 'Attribute flaw', 'Key attribute', 'Trained skills', 'Trained', 'Grants', 'Languages', 'Perception', 'Senses'];

function useDetail(characterId: string, value: string | undefined): EntryDetailView | undefined {
  const [detail, setDetail] = useState<EntryDetailView>();

  useEffect(() => {
    if (value === undefined) {
      setDetail(undefined);

      return undefined;
    }

    let live = true;
    void engineClient()
      .call('detail', characterId, value)
      .then(
        (found) => live && setDetail(found ?? undefined),
        () => live && setDetail(undefined),
      );

    return () => {
      live = false;
    };
  }, [characterId, value]);

  return detail;
}

function OriginCard({ characterId, slot, slots, tree }: { readonly characterId: string; readonly slot: SlotView; readonly slots: ReadonlyArray<SlotView>; readonly tree: ReadonlyMap<string, ReadonlyArray<SlotView>> }) {
  const open = useOpenPicker();
  const detail = useDetail(characterId, slot.selection);
  const [rules, setRules] = useState(false);
  const state = cellState(slot);
  const facts = (detail?.facts ?? [])
    .filter((fact) => FACT_ORDER.includes(fact.label))
    .toSorted((left, right) => FACT_ORDER.indexOf(left.label) - FACT_ORDER.indexOf(right.label))
    .slice(0, 5);
  const nested = tree.get(slot.key) ?? [];

  return (
    <div className="origin-card" data-origin={slot.key} data-state={state}>
      <div className="origin-head">
        <span className="card-title">{slot.label}</span>
        {slot.selection !== undefined && (
          <Button size="compact-xs" variant="subtle" onClick={() => setRules(true)} aria-label={`Rules text of ${slot.selectionName ?? slot.selection}`}>
            Rules
          </Button>
        )}
      </div>
      <UnstyledButton className="origin-pick" data-slot={slot.key} data-state={state} data-selection={slot.selection} aria-label={cellName(slot)} onClick={() => open({ slotKey: slot.key })}>
        <span className="cell-mark" aria-hidden="true">
          {CELL_MARKS[state]}
        </span>
        <span className={`origin-name${slot.selection === undefined ? ' empty' : ''}`}>{slot.selectionName ?? slot.selection ?? `Choose ${slot.label.toLowerCase()}…`}</span>
      </UnstyledButton>
      {state === 'invalid' && (
        <Text size="xs" c="red">
          {slot.reason}
        </Text>
      )}
      {slot.selection === undefined && slot.empty !== undefined && (
        <Text size="xs" c="orange">
          {slot.empty}
        </Text>
      )}
      {facts.length > 0 && (
        <dl className="facts origin-facts">
          {facts.map((fact) => (
            <div key={fact.label} style={{ display: 'contents' }}>
              <dt>{fact.label}</dt>
              <dd title={fact.value}>{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {nested.length > 0 && (
        <div className="origin-choices">
          {nested.map((child) => (
            <NestedCell key={child.key} slot={child} slots={slots} tree={tree} />
          ))}
        </div>
      )}
      {rules && slot.selection !== undefined && <EntryDetailModal characterId={characterId} contentId={slot.selection} name={slot.selectionName ?? slot.selection} onClose={() => setRules(false)} />}
    </div>
  );
}

/**
 * The origin cards, and the origin choices nested under none of them (an ancestry feature's choice whose parent is
 * not a card).
 */
export function OriginsBlock({ characterId, slots }: { readonly characterId: string; readonly slots: ReadonlyArray<SlotView> }) {
  const roots = ROOTS.flatMap((key) => slots.filter((slot) => slot.key === key));
  const tree = childrenByParent(slots);
  const nestedKeys = new Set([...tree.values()].flat().map((slot) => slot.key));
  const loose = slots.filter((slot) => slot.category === 'origins' && !ROOTS.includes(slot.key) && !nestedKeys.has(slot.key));

  return (
    <div className="origins" data-testid="origins">
      <div className="origin-cards">
        {roots.map((slot) => (
          <OriginCard key={slot.key} characterId={characterId} slot={slot} slots={slots} tree={tree} />
        ))}
      </div>
      {loose.length > 0 && (
        <div className="cell-grid">
          {loose.map((slot) => (
            <NestedCell key={slot.key} slot={slot} slots={slots} tree={tree} />
          ))}
        </div>
      )}
    </div>
  );
}
