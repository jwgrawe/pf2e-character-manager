import { describe, expect, test } from 'bun:test';

import { RuleElement } from '@pioneer/rules/rule-elements';
import { ContentId, ContentKind, FundamentalRune, RuneGrade } from '@pioneer/rules/sdk';

import type { Inventory, InventoryItemId } from './inventory';
import type { ItemEntry } from './inventory-content';
import {
  itemPotency,
  itemRunes,
  propertyRoom,
  PropertyRuneCount,
  runeApplied,
  slottedRunes,
  takesNoSlot,
  workingEtchedRunes,
  workingPropertyRunes,
} from './item-runes';
import type { RuneEntry, RuneReader, RuneRules } from './item-runes';
import { eraseRune, etchRune, transferRune } from './rune-edits';
import { ItemRunesSchema, NO_RUNES, RuneChoice } from './rune-etching';
import type { ItemRunes } from './rune-etching';
import {
  Armoury,
  armoury,
  fundamental,
  fundamentalRef,
  itemFixtureContent,
  lineOf,
  propertyRune,
  RuneFixture,
  runeFixtureContent,
  runeFixtureId,
} from './testing';
import type { JsonObject } from './testing';

const content = itemFixtureContent();

const FLAMING = propertyRune(RuneFixture.Flaming);
const FROST = propertyRune(RuneFixture.Frost);
const FLAMING_ID = runeFixtureId(RuneFixture.Flaming);
const POTENCY = fundamentalRef(FundamentalRune.Potency);
const STRIKING = fundamentalRef(FundamentalRune.Striking);

/** `json` as runes on an item. */
function runes(json: JsonObject): ItemRunes {
  return ItemRunesSchema.parse(json);
}

function runesOf(inventory: Inventory, id: InventoryItemId): ItemRunes {
  const line = lineOf(inventory, id);

  return itemRunes(line, content.get(line.item));
}

function working(inventory: Inventory, id: InventoryItemId): ReadonlyArray<ContentId> {
  const line = lineOf(inventory, id);

  return workingPropertyRunes(line, content.get(line.item), () => undefined);
}

/** The armoury with its first longsword at +2 striking flaming. */
function runedSword(): Inventory {
  let inventory = etchRune(armoury(), Armoury.Sword, fundamental(FundamentalRune.Potency, 2));
  inventory = etchRune(inventory, Armoury.Sword, fundamental(FundamentalRune.Striking, 1));

  return etchRune(inventory, Armoury.Sword, FLAMING);
}

describe('etching runes', () => {
  test('a plain item has no runes until some are etched', () => {
    expect(runesOf(armoury(), Armoury.Sword)).toStrictEqual(NO_RUNES);
    expect(lineOf(armoury(), Armoury.Sword).runes).toBeUndefined();
  });

  test('fundamental and property runes are etched onto the item', () => {
    expect(runesOf(runedSword(), Armoury.Sword)).toStrictEqual(
      runes({ potency: 2, striking: 1, property: [{ rune: FLAMING_ID }] }),
    );
  });

  test('a fundamental rune etched again replaces the grade it had', () => {
    const inventory = etchRune(runedSword(), Armoury.Sword, fundamental(FundamentalRune.Potency, 1));
    expect(runesOf(inventory, Armoury.Sword).potency).toBe(RuneGrade.parse(1));
  });

  test('erasing every rune leaves the item as it was', () => {
    let inventory = eraseRune(runedSword(), Armoury.Sword, POTENCY);
    inventory = eraseRune(inventory, Armoury.Sword, STRIKING);
    inventory = eraseRune(inventory, Armoury.Sword, FLAMING);
    expect(lineOf(inventory, Armoury.Sword)).toStrictEqual(lineOf(armoury(), Armoury.Sword));
  });

  test('a specific item has the runes printed on it, and a fundamental rune etched higher', () => {
    expect(runesOf(armoury(), Armoury.Tongue)).toEqual(
      runes({ potency: 1, striking: 1, property: [{ rune: FLAMING_ID }] }),
    );
    const upgraded = etchRune(armoury(), Armoury.Tongue, fundamental(FundamentalRune.Potency, 2));
    expect(runesOf(upgraded, Armoury.Tongue).potency).toBe(RuneGrade.parse(2));
    const erased = eraseRune(upgraded, Armoury.Tongue, POTENCY);
    expect(runesOf(erased, Armoury.Tongue).potency).toBe(RuneGrade.parse(1));
  });
});

describe('printed runes made for an energy', () => {
  const line = lineOf(armoury(), Armoury.Tongue);
  const tongue = content.get(line.item);

  /** The Flame Tongue fixture printed with its Flaming rune made for `energy`, or for none. */
  function printedFor(energy: JsonObject | undefined): ItemEntry | undefined {
    if (tongue?.kind !== ContentKind.Weapon || tongue.data.runes === undefined) {
      return tongue;
    }

    // SAFETY: the spread keeps every field of the weapon entry and only replaces its rune data.
    // That data stays a weapon's.
    return {
      ...tongue,
      data: { ...tongue.data, runes: { ...tongue.data.runes, propertyEnergy: energy } },
    } as ItemEntry;
  }

  test("carry the energy as the etched rune's choice", () => {
    const entry = printedFor({ [FLAMING_ID]: 'cold' });

    expect(itemRunes(line, entry).property).toStrictEqual([{ rune: FLAMING_ID, choice: RuneChoice.parse('cold') }]);
  });

  test('carry no choice for a rune the energy does not name', () => {
    const entry = printedFor({ [runeFixtureId(RuneFixture.Frost)]: 'cold' });

    expect(itemRunes(line, entry).property).toStrictEqual([{ rune: FLAMING_ID }]);
  });
});

describe('transferring runes', () => {
  test('moves a fundamental rune at its grade, and a property rune', () => {
    let inventory = transferRune(runedSword(), { from: Armoury.Sword, to: Armoury.SpareSword, rune: POTENCY });
    inventory = transferRune(inventory, { from: Armoury.Sword, to: Armoury.SpareSword, rune: FLAMING });
    expect(runesOf(inventory, Armoury.Sword)).toStrictEqual(runes({ striking: 1, property: [] }));
    expect(runesOf(inventory, Armoury.SpareSword)).toStrictEqual(
      runes({ potency: 2, property: [{ rune: FLAMING_ID }] }),
    );
  });

  test('leaves the inventory as it was for a rune that is not etched', () => {
    const moved = transferRune(armoury(), { from: Armoury.Sword, to: Armoury.SpareSword, rune: POTENCY });
    expect(moved).toStrictEqual(armoury());
  });
});

describe('property runes that work', () => {
  test('as many as the potency grade, first etched first', () => {
    let inventory = etchRune(runedSword(), Armoury.Sword, FROST);
    expect(working(inventory, Armoury.Sword)).toHaveLength(2);
    inventory = etchRune(inventory, Armoury.Sword, fundamental(FundamentalRune.Potency, 1));
    expect(working(inventory, Armoury.Sword)).toStrictEqual([FLAMING_ID]);
  });

  test('none without a potency rune, though they stay etched', () => {
    const inventory = eraseRune(runedSword(), Armoury.Sword, POTENCY);
    expect(working(inventory, Armoury.Sword)).toStrictEqual([]);
    expect(runesOf(inventory, Armoury.Sword).property).toStrictEqual([{ rune: FLAMING_ID }]);
  });

  test("all of a specific item's, whatever its potency", () => {
    expect(working(armoury(), Armoury.Tongue)).toStrictEqual([FLAMING_ID]);
  });
});

describe('runes the engine applies', () => {
  const loaded = runeFixtureContent();

  const rune = (name: RuneFixture): RuneEntry => {
    const entry = loaded.get(runeFixtureId(name));

    if (entry === undefined) {
      throw new Error(`no ${name} rune`);
    }

    return entry;
  };

  test('a property rune with rules is applied, one without is not', () => {
    expect(runeApplied(rune(RuneFixture.Flaming))).toBe(true);
    expect(runeApplied(rune(RuneFixture.Frost))).toBe(false);
  });

  test('a flagged property rune is not applied, whatever its rules', () => {
    const flagged = { ...rune(RuneFixture.Flaming), data: { ...rune(RuneFixture.Flaming).data, unapplied: true } };
    // SAFETY: the spread keeps every field of a rune entry and only adds data.unapplied.
    // The unapplied flag allows it.
    expect(runeApplied(flagged as RuneEntry)).toBe(false);
  });
});

describe('a rune that raises potency', () => {
  /** A rune of its own, so no fixture the item's other runes use stands in for it. */
  const MYTHIC_ID = ContentId.parse('00000000-0000-4000-8000-00000000a001');
  const SHOCK_ID = runeFixtureId(RuneFixture.Shock);
  const KEEN_ID = runeFixtureId(RuneFixture.Keen);

  const mythic: RuneRules = {
    rules: [
      RuleElement.parse({
        key: 'ItemAlteration',
        items: { nodes: [], roots: [] },
        etched: true,
        property: 'potency',
        mode: 'upgrade',
        value: 4,
      }),
    ],
  };

  const read: RuneReader = (rune) => (rune === MYTHIC_ID ? mythic : undefined);

  test('takes no slot of its own', () => {
    expect(takesNoSlot(mythic)).toBe(true);
    expect(takesNoSlot({ rules: [] })).toBe(false);
  });

  test('raises the potency to 4, with or without a potency rune', () => {
    const withMythic = [{ rune: MYTHIC_ID }];
    expect(itemPotency(runes({ potency: 3, property: withMythic }), read)).toBe(RuneGrade.parse(4));
    expect(itemPotency(runes({ property: withMythic }), read)).toBe(RuneGrade.parse(4));
    expect(itemPotency(runes({ potency: 3, property: [{ rune: FLAMING_ID }] }), read)).toBe(RuneGrade.parse(3));
  });

  test('makes room for four other property runes', () => {
    const etched = runes({
      potency: 3,
      property: [{ rune: MYTHIC_ID }, { rune: FLAMING_ID }, { rune: SHOCK_ID }, { rune: KEEN_ID }],
    });

    expect(propertyRoom(etched, read)).toBe(PropertyRuneCount.parse(4));
    expect(slottedRunes(etched, read)).toHaveLength(3);
  });

  test('works even when other runes fill the item before it is etched', () => {
    const full = runes({ potency: 3, property: [{ rune: FLAMING_ID }, { rune: SHOCK_ID }, { rune: KEEN_ID }] });
    const etched = { ...full, property: [...full.property, { rune: MYTHIC_ID }] };
    expect(propertyRoom(full, read)).toBe(PropertyRuneCount.parse(3));
    expect(slottedRunes(full, read)).toHaveLength(3);
    const item = { ...lineOf(armoury(), Armoury.Sword), runes: etched };

    expect(workingEtchedRunes(item, content.get(item.item), read).map(({ rune }) => rune)).toStrictEqual([
      FLAMING_ID,
      SHOCK_ID,
      KEEN_ID,
      MYTHIC_ID,
    ]);
  });
});
