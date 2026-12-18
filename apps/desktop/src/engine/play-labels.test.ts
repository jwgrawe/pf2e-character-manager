import { describe, expect, test } from 'bun:test';

import { editLabel } from './play-labels';

const before = {
  build: { choices: { 'class-feat:2:0': 'feat:reach-spell' } },
  inventory: { items: [{ id: 'line-1', item: 'item:rope' }] },
};
const names = new Map([
  ['feat:reach-spell', 'Reach Spell'],
  ['ancestry:gnome', 'Gnome'],
  ['item:rope', 'Rope'],
]);

describe('build edits in words, for the session log and Undo', () => {
  test('picks name the choice and the slot; a slot named by a content id is left out', () => {
    expect(editLabel({ field: 'selectSlot', slot: 'ancestry', selection: 'ancestry:gnome' } as never, before, names)).toBe('Chose Gnome (ancestry)');
    expect(editLabel({ field: 'selectSlot', slot: 'boost:1:free:0', selection: 'int' } as never, before, names)).toBe('Chose Intelligence (boost, level 1)');
    expect(editLabel({ field: 'selectSlot', slot: '6efbc394-745c-5c78-8df1-8a3ebe1cdec2:0', selection: 'ancestry:gnome' } as never, before, names)).toBe('Chose Gnome');
    expect(editLabel({ field: 'clearSlot', slot: 'class-feat:2:0' } as never, before, names)).toBe('Cleared Reach Spell (class feat, level 2)');
  });

  test('level, name and inventory edits', () => {
    expect(editLabel({ field: 'level', value: 3 } as never, before, names)).toBe('Level set to 3');
    expect(editLabel({ field: 'name', value: 'Ezren' } as never, before, names)).toBe('Renamed to Ezren');
    expect(editLabel({ field: 'removeItem', id: 'line-1' } as never, before, names)).toBe('Removed Rope');
    expect(editLabel({ field: 'investItem', id: 'line-1', invested: true } as never, before, names)).toBe('Invested Rope');
    expect(editLabel({ field: 'carryItem', id: 'line-1', carry: { state: 'worn' } } as never, before, names)).toBe('Rope: Worn');
  });
});
