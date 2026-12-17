import { describe, expect, test } from 'bun:test';

import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import { ContentKind } from '@pioneer/rules/sdk';
import { newId } from '@pioneer/shared/kernel';

import { CompanionId } from './companion';
import { collarChange, setItemCompanion, worksOnMaster } from './companion-items';
import { CompanionStatus, FRESH_COMPANION } from './companion-status';
import type { CompanionsPlay } from './companion-status';
import { CoinsSchema, InventoryItemId, ItemQuantity } from './inventory';
import type { Inventory, InventoryItem } from './inventory';
import { itemContent } from './inventory-content';
import type { ItemEntry } from './inventory-content';
import { STOWED } from './item-carry';
import { ItemFixture, itemFixtureId } from './testing';

const pip = CompanionId.parse(newId());

const registry = new ContentRegistry();

registry.register(
  new ContentPackBuilder()
    .withId('companion-items')
    .withItem(ContentKind.Equipment, 'familiar-tattoo', { bulk: 1 })
    .withItem(ContentKind.Equipment, 'silvanshee-collar', { bulk: 1 })
    .withItem(ContentKind.Equipment, 'tiny-saddle', { bulk: 1 })
    .build(),
);

const content = itemContent(registry);

function entryNamed(name: string): ItemEntry {
  const entry = [...content.values()].find((each) => each.slug.endsWith(`:${name}`));

  if (entry === undefined) {
    throw new TypeError(`No fixture item ${name}`);
  }

  return entry;
}

function line(rest: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: InventoryItemId.parse(newId()),
    item: itemFixtureId(ItemFixture.Rope),
    quantity: ItemQuantity.parse(1),
    carry: STOWED,
    ...rest,
  };
}

function stock(items: ReadonlyArray<InventoryItem>): Inventory {
  return { items, customItems: [], coins: CoinsSchema.parse({}), ledger: [] };
}

const status = (value: CompanionStatus): CompanionsPlay => ({ [pip]: { ...FRESH_COMPANION, status: value } });

interface Case {
  readonly name: string;
  readonly item: string;
  readonly state: CompanionStatus;
  readonly works: boolean;
}

const CASES: ReadonlyArray<Case> = [
  { name: 'a tattoo of a living familiar', item: 'familiar-tattoo', state: CompanionStatus.Active, works: true },
  { name: 'a tattoo of an absorbed familiar', item: 'familiar-tattoo', state: CompanionStatus.Absorbed, works: true },
  { name: 'a tattoo of a dead familiar', item: 'familiar-tattoo', state: CompanionStatus.Dead, works: false },
  { name: 'a collar, whatever its pet', item: 'silvanshee-collar', state: CompanionStatus.Dead, works: true },
  { name: 'gear the familiar carries', item: 'tiny-saddle', state: CompanionStatus.Active, works: false },
];

describe('worksOnMaster', () => {
  test.each(CASES)('$name', ({ item, state, works }) => {
    expect(worksOnMaster(line({ companion: pip }), entryNamed(item), status(state))).toBe(works);
  });

  test('an item with no companion always works', () => {
    expect(worksOnMaster(line(), entryNamed('familiar-tattoo'), status(CompanionStatus.Dead))).toBe(true);
  });
});

describe('setItemCompanion', () => {
  test('gives a line to a companion and takes it back, leaving the others', () => {
    const target = line();
    const other = line();

    const given = setItemCompanion(stock([target, other]), target.id, pip);

    expect(given.items.map((each) => each.companion)).toEqual([pip, undefined]);
    expect(setItemCompanion(given, target.id, undefined).items.map((each) => each.companion)).toEqual([
      undefined,
      undefined,
    ]);
  });
});

describe('collarChange', () => {
  const collar = line({ item: entryNamed('silvanshee-collar').id });
  const worn = { ...collar, invested: true as const };
  const saddle = line({ item: entryNamed('tiny-saddle').id, invested: true });

  const CHANGES = [
    { name: 'investing a collar grants its pet', before: [collar], after: [worn], grant: [collar.id], release: [] },
    { name: 'uninvesting it lets the pet go', before: [worn], after: [collar], grant: [], release: [collar.id] },
    { name: 'losing a worn collar lets the pet go', before: [worn], after: [], grant: [], release: [collar.id] },
    { name: 'a collar left worn changes nothing', before: [worn], after: [worn], grant: [], release: [] },
    { name: 'another item invested changes nothing', before: [], after: [saddle], grant: [], release: [] },
  ] as const;

  test.each(CHANGES)('$name', ({ before, after, grant, release }) => {
    expect(collarChange(stock(before), stock(after), content)).toStrictEqual({ grant, release });
  });
});
