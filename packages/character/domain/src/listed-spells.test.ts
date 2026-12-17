import { describe, expect, test } from 'bun:test';

import { ContentPack, ContentRegistry, RuleElement } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder, encodedEntries } from '@pioneer/rules/rule-elements/testing';
import { ContentKind, SlotKey, StaffRank } from '@pioneer/rules/sdk';
import type { ContentId } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import type { CharacterDocument } from './character-document';
import { preparedRefusal } from './prepared-refusal';
import { preparedSlots } from './prepared-spells';
import type { PreparedSlot } from './prepared-spells';
import { preparedReads, slotContent } from './slot-offer';
import { characterSpellcasting } from './spellcasting-build';
import { spellContent } from './spell-content';
import { castingEntry } from './staff-sources';
import { CharacterBuilder, playerCoreClasses, playerCoreClassId, playerCoreId } from './testing';
import type { PlayerCoreClass } from './testing';

/**
 * The Player Core class fixtures with spells beside them, the wizard's class adding two to the lists (F1): Breathe
 * Frost, an uncommon primal spell, to the wizard's own entry; Bless, a common divine one, to every arcane entry. Mind
 * Reading is uncommon and arcane, but nothing lists it.
 */
function packWithListedSpells(): ContentPack {
  const classes = playerCoreClasses();

  const spells = new ContentPackBuilder()
    .withId('player-core')
    .withSpell('bless', { rank: 1, traditions: ['divine', 'occult'] })
    .withSpell('breathe-frost', { rank: 1, traditions: ['primal'], rarity: 'uncommon' })
    .withSpell('mind-reading', { rank: 3, traditions: ['arcane', 'occult'], rarity: 'uncommon' })
    .build();

  const spell = (name: string): ContentId => playerCoreId(ContentKind.Spell, name);
  const wizard = playerCoreClassId('wizard');

  const listing = [
    RuleElement.parse({ key: 'ListSpells', entry: 'wizard', spells: [spell('breathe-frost')] }),
    RuleElement.parse({ key: 'ListSpells', tradition: 'arcane', spells: [spell('bless')] }),
  ];

  const entries = classes.otherEntries.map((entry) =>
    entry.id === wizard ? { ...entry, rules: [...entry.rules, ...listing] } : entry,
  );

  return ContentPack.define({
    manifest: classes.manifest,
    ancestries: classes.ancestries,
    creatures: [],
    statistics: [],
    rollOptionNamespaces: {},
    otherEntries: [...encodedEntries(entries), ...encodedEntries(spells.otherEntries)],
  });
}

const registry = new ContentRegistry();

registry.register(packWithListedSpells());

const content = { ...slotContent(registry), namespaces: CORE_NAMESPACES };

function documentOf(name: PlayerCoreClass): CharacterDocument {
  return new CharacterBuilder()
    .named(name)
    .picking('class', playerCoreClassId(name))
    .picking('boost:1:class:0', name === 'wizard' ? 'int' : 'wis')
    .atLevel(5)
    .build().document;
}

/** A level 5 `name`'s prepared slots. */
function slotsOf(name: PlayerCoreClass): ReadonlyArray<PreparedSlot> {
  const document = documentOf(name);

  return preparedSlots(document, preparedReads(document, content));
}

/** The names a slot of `entry`'s own of `rank` offers, sorted. */
function offeredAt(slots: ReadonlyArray<PreparedSlot>, entry: string, rank: number | 'cantrip'): Array<string> {
  const slot = slots.find((each) => each.entry === entry && each.pool === undefined && each.rank === rank);

  return (slot?.options ?? []).map(({ name }) => String(name)).toSorted();
}

describe('spells a ListSpells element adds to a list (F1)', () => {
  test("join the wizard's own slots of their rank and higher, whatever their tradition, needing no access", () => {
    const slots = slotsOf('wizard');

    expect(offeredAt(slots, 'wizard', 1)).toEqual(['Bless', 'Breathe-frost']);
    expect(offeredAt(slots, 'wizard', 3)).toEqual(['Bless', 'Breathe-frost']);
  });

  test('an uncommon spell nothing lists still needs access', () => {
    expect(offeredAt(slotsOf('wizard'), 'wizard', 3)).not.toContain('Mind-reading');
  });

  test('can be prepared, and are listed on the entry the engine gives', () => {
    const document = documentOf('wizard');
    const reads = preparedReads(document, content);
    const selection = playerCoreId(ContentKind.Spell, 'breathe-frost');
    const pick = { slot: SlotKey.parse('prepared:wizard:1:0'), selection };

    expect(preparedRefusal(document, reads, pick)).toBeUndefined();

    const [wizard] = characterSpellcasting(reads.resolution);
    expect(wizard?.listedSpells).toEqual([pick.selection, playerCoreId(ContentKind.Spell, 'bless')]);
  });

  test("a listed spell counts as on the entry's list for an item that casts from it", () => {
    const document = documentOf('wizard');
    const entries = characterSpellcasting(preparedReads(document, content).resolution);
    const id = playerCoreId(ContentKind.Spell, 'breathe-frost');
    const found = castingEntry({ id, rank: StaffRank.parse(1), content: spellContent(registry), entries });

    expect(String(found.entry?.slug)).toBe('wizard');
  });

  test("do not reach another class's entry of another tradition", () => {
    expect(offeredAt(slotsOf('cleric'), 'cleric', 1)).toEqual(['Bless']);
  });
});
