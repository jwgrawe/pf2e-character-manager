/**
 * Build mode's shared reading of the engine's slots (ADR 0018): which choices are open and required, how a level's
 * slots fall into rows, and which picks nest under which. Every count comes from the engine's slot states; nothing
 * here decides a rule.
 */
import { createContext, useContext } from 'react';

import type { SlotCategory, SlotView } from '../../engine/build-view';

/** A pick that needs re-selection: invalid, and not made anyway on purpose. */
export function needsReselection(slot: SlotView): boolean {
  return slot.status === 'invalid' && slot.override === undefined;
}

/** A required choice left to make at or below level `current`, or a pick needing re-selection (the engine's rule, read). */
export function isOpenRequired(slot: SlotView, current: number): boolean {
  return slot.level <= current && ((slot.required && slot.status === 'open') || needsReselection(slot));
}

/** The required choices still open, lowest level first, in timeline order. */
export function openRequired(slots: ReadonlyArray<SlotView>, current: number): Array<SlotView> {
  return slots.filter((slot) => isOpenRequired(slot, current)).toSorted((left, right) => left.level - right.level);
}

/** The row names of a level, in the fixed order of its category column. */
export const CATEGORY_LABELS: Readonly<Record<SlotCategory, string>> = {
  origins: 'Origins',
  features: 'Class features',
  boosts: 'Attribute boosts',
  feats: 'Feats',
  skills: 'Skills',
  spells: 'Spells & slots',
  other: 'Other choices',
};

/** The slots at one level whose parent pick is at that level too, by the parent's key. */
export function childrenByParent(slots: ReadonlyArray<SlotView>): Map<string, Array<SlotView>> {
  const keys = new Set(slots.map((slot) => slot.key));
  const children = new Map<string, Array<SlotView>>();

  for (const slot of slots) {
    if (slot.parentKey !== undefined && keys.has(slot.parentKey)) {
      children.set(slot.parentKey, [...(children.get(slot.parentKey) ?? []), slot]);
    }
  }

  return children;
}

/** The slots of a level not nested under another pick at that level. */
export function topLevel(slots: ReadonlyArray<SlotView>): Array<SlotView> {
  const keys = new Set(slots.map((slot) => slot.key));

  return slots.filter((slot) => slot.parentKey === undefined || !keys.has(slot.parentKey));
}

/** "Fighter feat" → "Fighter feats": a feat row's name. */
export function plural(label: string): string {
  return label.endsWith('s') ? label : `${label}s`;
}

/** The other open slots like `slot` (same label, same level), to move through after a pick. */
export function queueFor(slot: SlotView, slots: ReadonlyArray<SlotView>): Array<string> {
  const like = slots.filter((each) => each.level === slot.level && each.label === slot.label && each.kind === slot.kind);

  return like.length > 1 ? like.map((each) => each.key) : [];
}

/** One item of the creation checklist: the section it scrolls to and how far along it is. */
export interface CheckItem {
  readonly key: string;
  readonly label: string;
  readonly state: 'done' | 'open' | 'invalid' | 'optional';
  readonly open: number;
}

/** A slot and every choice nested under it at 1st level. */
function withNested(slot: SlotView, tree: ReadonlyMap<string, ReadonlyArray<SlotView>>): Array<SlotView> {
  return [slot, ...(tree.get(slot.key) ?? []).flatMap((child) => withNested(child, tree))];
}

function itemState(slots: ReadonlyArray<SlotView>): { state: CheckItem['state']; open: number } {
  const open = slots.filter((slot) => isOpenRequired(slot, 1)).length;

  return { state: slots.some(needsReselection) ? 'invalid' : open > 0 ? 'open' : 'done', open };
}

/** The checklist's items, from the engine's slot states at 1st level. */
export function creationChecklist(slots: ReadonlyArray<SlotView>, named: boolean, equipped: boolean): Array<CheckItem> {
  const first = slots.filter((slot) => slot.level === 1);
  const tree = childrenByParent(first);
  const nested = new Set([...tree.values()].flat().map((slot) => slot.key));
  const root = (key: string, label: string): Array<CheckItem> => {
    const slot = first.find((each) => each.key === key);

    return slot === undefined ? [] : [{ key, label, ...itemState(withNested(slot, tree)) }];
  };
  const category = (key: string, label: string, test: (slot: SlotView) => boolean): Array<CheckItem> => {
    const slots = first.filter((slot) => !nested.has(slot.key) && test(slot));

    return slots.length === 0 ? [] : [{ key, label, ...itemState(slots) }];
  };

  return [
    ...root('ancestry', 'Ancestry'),
    ...root('heritage', 'Heritage'),
    ...root('background', 'Background'),
    ...root('class', 'Class'),
    ...root('deity', 'Deity'),
    ...category('attributes', 'Attributes', (slot) => slot.category === 'boosts'),
    ...category('skills', 'Skills', (slot) => slot.category === 'skills'),
    ...category('feats', 'Feats', (slot) => slot.category === 'feats' || slot.category === 'features' || slot.category === 'other'),
    ...category('spells', 'Spells', (slot) => slot.category === 'spells'),
    { key: 'equipment', label: 'Equipment', state: equipped ? 'done' : 'optional', open: 0 },
    { key: 'details', label: 'Details', state: named ? 'done' : 'open', open: named ? 0 : 1 },
  ];
}

/** Opens the shared picker on a slot, with the slots to move on to after a pick. */
export interface PickerRequest {
  readonly slotKey: string;
  readonly queue?: ReadonlyArray<string>;
}

export const PickerContext = createContext<(request: PickerRequest) => void>(() => undefined);

export function useOpenPicker(): (request: PickerRequest) => void {
  return useContext(PickerContext);
}
