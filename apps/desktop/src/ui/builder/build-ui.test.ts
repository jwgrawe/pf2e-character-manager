/**
 * Build mode's reading of the slots (ADR 0018): open required choices, nesting, the picker's queue, the creation
 * checklist and the cell states, on hand-made slots and, for the counts, against the engine's own on a real build.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import type { SlotView } from '../../engine/build-view';
import { DEFAULT_BOOKS } from '../../engine/content-index';
import { DesktopEngine } from '../../engine/desktop-engine';
import { newProfile } from '../../engine/profile';
import { catalogFetcher } from '../../engine/testing/catalog-fetcher';
import { childrenByParent, creationChecklist, isOpenRequired, needsReselection, openRequired, plural, queueFor, topLevel } from './build-ui';
import { cellName, cellState } from './glyphs';

function slot(key: string, extra: Partial<SlotView> = {}): SlotView {
  return { key, status: 'open', kind: 'choice', group: 'feats', label: 'Fighter feat', level: 1, required: true, category: 'feats', ...extra };
}

describe('open required choices', () => {
  test('open required slots at or below the level, and picks needing re-selection, count; plans and optional ones do not', () => {
    const slots = [
      slot('a'),
      slot('b', { required: false }),
      slot('c', { level: 3 }),
      slot('d', { status: 'invalid', selection: 'x', reason: 'no longer fits' }),
      slot('e', { status: 'invalid', selection: 'y', override: { note: 'GM' } }),
      slot('f', { status: 'filled', selection: 'z' }),
      slot('g', { status: 'planned', level: 3 }),
    ];

    expect(openRequired(slots, 2).map((each) => each.key)).toEqual(['a', 'd']);
    expect(isOpenRequired(slots[2] as SlotView, 3)).toBe(true);
    expect(needsReselection(slots[4] as SlotView)).toBe(false);
  });

  test('cells read override over invalid, and a planned slot without a pick as "plan"', () => {
    expect(cellState(slot('a', { status: 'invalid', override: {} }))).toBe('override');
    expect(cellState(slot('a', { status: 'planned' }))).toBe('plan');
    expect(cellState(slot('a', { status: 'planned', selection: 'x' }))).toBe('planned');
    expect(cellName(slot('a', { level: 4 }))).toBe('Level 4 Fighter feat, not chosen');
    expect(cellName(slot('a', { status: 'invalid', selectionName: 'Power Attack', override: {} }))).toBe('Level 1 Fighter feat, picked anyway: Power Attack');
  });
});

describe('nesting and the picker queue', () => {
  const slots = [slot('feat', { selection: 'assurance' }), slot('skill', { parentKey: 'feat', category: 'skills', label: 'Skill', kind: 'choice' }), slot('lost', { parentKey: 'elsewhere' })];

  test("a pick's own choices nest under it; a parent at another level leaves the slot on top", () => {
    expect(childrenByParent(slots).get('feat')?.map((each) => each.key)).toEqual(['skill']);
    expect(topLevel(slots).map((each) => each.key)).toEqual(['feat', 'lost']);
  });

  test('the queue holds the like slots of a level only when there are several', () => {
    expect(queueFor(slots[0] as SlotView, slots)).toEqual(['feat', 'lost']);
    expect(queueFor(slots[1] as SlotView, slots)).toEqual([]);
    expect(plural('Fighter feat')).toBe('Fighter feats');
    expect(plural('Skills')).toBe('Skills');
  });
});

describe('the creation checklist', () => {
  test('roots carry their nested choices; categories the rest; equipment is optional', () => {
    const slots = [
      slot('ancestry', { kind: 'root', category: 'origins', label: 'Ancestry', status: 'filled', selection: 'elf' }),
      slot('ancestry-choice', { parentKey: 'ancestry', category: 'origins', label: 'Ancestry choice' }),
      slot('background', { kind: 'root', category: 'origins', label: 'Background', status: 'filled', selection: 'acolyte' }),
      slot('boost:1:free:0', { kind: 'boost', category: 'boosts', label: 'Free boost', status: 'filled', selection: 'str' }),
      slot('skill-training:1:0', { kind: 'skill', category: 'skills', label: 'Trained skill', status: 'invalid', selection: 'arcana' }),
    ];
    const items = creationChecklist(slots, false, false);

    expect(items.map((item) => [item.key, item.state, item.open])).toEqual([
      ['ancestry', 'open', 1],
      ['background', 'done', 0],
      ['attributes', 'done', 0],
      ['skills', 'invalid', 1],
      ['equipment', 'optional', 0],
      ['details', 'open', 1],
    ]);
  });
});

describe('against the engine', () => {
  const engine = new DesktopEngine(catalogFetcher);

  beforeAll(async () => {
    await engine.configure({ profiles: [newProfile('default', 'Default', [...DEFAULT_BOOKS])], homebrew: [] });
  }, 180_000);

  test("the notice's list is the engine's count, at level 1 and after levelling", async () => {
    const id = (await engine.createDraft('Count', 'default')).summary.id;

    for (const key of ['ancestry', 'background', 'class']) {
      const option = (await engine.options(id, key)).find((each) => each.available);
      await engine.edit(id, { field: 'selectSlot', slot: key, selection: option?.value ?? '' } as never);
    }

    const first = await engine.build(id);
    expect(openRequired(first.slots, first.level).length).toBe(first.required);
    expect(first.required).toBeGreaterThan(0);

    await engine.edit(id, { field: 'level', value: 3 } as never);
    const third = await engine.build(id);
    expect(openRequired(third.slots, third.level).length).toBe(third.required);
    expect(third.required).toBeGreaterThan(first.required);
  }, 180_000);
});
