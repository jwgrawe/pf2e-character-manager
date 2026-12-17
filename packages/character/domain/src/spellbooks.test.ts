import { describe, expect, test } from 'bun:test';

import { ContentPack, ContentRegistry, RuleElement } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder, encodedEntries } from '@pioneer/rules/rule-elements/testing';
import { ContentKind, SlotKey, Slug } from '@pioneer/rules/sdk';
import type { ContentId } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import type { CharacterDocument } from './character-document';
import { decodeCharacterDocument } from './character-document';
import { preparedRefusal, PreparedRefusal } from './prepared-refusal';
import { preparedSlots } from './prepared-spells';
import { PreparedPickProblem } from './prepared-pick-problem';
import { preparedReads, slotContent } from './slot-offer';
import { spellbookContentProblem, SpellbookContentProblem } from './spellbook-content';
import {
  preparedSpellsOf,
  SpellbookPatchField,
  SpellbookProblem,
  spellbookProblem,
  withSpellbookEdit,
} from './spellbooks';
import type { SpellbookPatch } from './spellbooks';
import { characterSpellcasting } from './spellcasting-build';
import { CharacterBuilder, playerCoreClasses, playerCoreClassId, playerCoreId } from './testing';

/** Player Core classes with four arcane spells, a primal one the wizard's class lists for its entry (as HB-2 does). */
function pack(): ContentPack {
  const classes = playerCoreClasses();

  const spells = new ContentPackBuilder()
    .withId('player-core')
    .withSpell('force-barrage', { rank: 1, traditions: ['arcane', 'occult'] })
    .withSpell('mystic-armor', { rank: 1, traditions: ['arcane', 'divine', 'occult', 'primal'] })
    .withSpell('grease', { rank: 1, traditions: ['arcane', 'primal'] })
    .withSpell('bless', { rank: 1, traditions: ['divine', 'occult'] })
    .withSpell('breathe-frost', { rank: 1, traditions: ['primal'] })
    .build();

  const wizard = playerCoreClassId('wizard');
  const listing = [RuleElement.parse({ key: 'ListSpells', entry: 'wizard', spells: [spell('breathe-frost')] })];

  return ContentPack.define({
    manifest: classes.manifest,
    ancestries: classes.ancestries,
    creatures: [],
    statistics: [],
    rollOptionNamespaces: {},
    otherEntries: [
      ...encodedEntries(
        classes.otherEntries.map((entry) => (entry.id === wizard ? { ...entry, rules: [...entry.rules, ...listing] } : entry)),
      ),
      ...encodedEntries(spells.otherEntries),
    ],
  });
}

function spell(name: string): ContentId {
  return playerCoreId(ContentKind.Spell, name);
}

const registry = new ContentRegistry();
registry.register(pack());
const content = { ...slotContent(registry), namespaces: CORE_NAMESPACES };

const WIZARD = Slug.parse('wizard');
const FIRST = SlotKey.parse('prepared:wizard:1:0');

function wizard(): CharacterDocument {
  return new CharacterBuilder()
    .named('wizard')
    .picking('class', playerCoreClassId('wizard'))
    .picking('boost:1:class:0', 'int')
    .picking(FIRST, spell('grease'))
    .atLevel(3)
    .build().document;
}

function edit(document: CharacterDocument, patch: SpellbookPatch): CharacterDocument {
  return withSpellbookEdit(document, patch);
}

function offeredAtFirst(document: CharacterDocument): Array<string> {
  const slot = preparedSlots(document, preparedReads(document, content)).find((each) => each.key === FIRST);

  return (slot?.options ?? []).map(({ name }) => String(name)).toSorted();
}

describe('spellbooks (ADR 0013)', () => {
  test('without a book an entry prepares from its whole list, as before', () => {
    const document = wizard();

    expect(document.build.spellbooks).toStrictEqual({});
    expect(offeredAtFirst(document)).toEqual(['Breathe-frost', 'Force-barrage', 'Grease', 'Mystic-armor']);
  });

  test('starting a book writes in the spells the entry has prepared', () => {
    const started = edit(wizard(), { field: SpellbookPatchField.StartSpellbook, entry: WIZARD });

    expect(started.build.spellbooks).toStrictEqual({ [WIZARD]: [spell('grease')] });
    expect(preparedSpellsOf(wizard(), WIZARD)).toEqual([spell('grease')]);
  });

  test('with a book an entry prepares only from it and from the spells a feature lists for it', () => {
    const started = edit(wizard(), { field: SpellbookPatchField.StartSpellbook, entry: WIZARD });

    expect(offeredAtFirst(started)).toEqual(['Breathe-frost', 'Grease']);

    const learned = edit(started, { field: SpellbookPatchField.LearnSpell, entry: WIZARD, spell: spell('force-barrage') });

    expect(offeredAtFirst(learned)).toEqual(['Breathe-frost', 'Force-barrage', 'Grease']);
  });

  test('learning into an entry with no book starts it with the prepared spells first', () => {
    const learned = edit(wizard(), { field: SpellbookPatchField.LearnSpell, entry: WIZARD, spell: spell('mystic-armor') });

    expect(learned.build.spellbooks).toStrictEqual({ [WIZARD]: [spell('grease'), spell('mystic-armor')] });
  });

  test('forgetting a prepared spell keeps the pick, flagged, and refuses it as a new pick', () => {
    const started = edit(wizard(), { field: SpellbookPatchField.StartSpellbook, entry: WIZARD });
    const forgot = edit(started, { field: SpellbookPatchField.ForgetSpell, entry: WIZARD, spell: spell('grease') });
    const slot = preparedSlots(forgot, preparedReads(forgot, content)).find((each) => each.key === FIRST);

    expect(forgot.build.choices[FIRST]).toBe(spell('grease'));
    expect(slot?.problem).toBe(PreparedPickProblem.NotInSpellbook);
    expect(slot?.spellbook).toBe(true);
    expect(preparedRefusal(forgot, preparedReads(forgot, content), { slot: FIRST, selection: spell('grease') })).toBe(
      PreparedRefusal.NotInSpellbook,
    );
    expect(preparedRefusal(forgot, preparedReads(forgot, content), { slot: FIRST, selection: spell('bless') })).toBe(
      PreparedRefusal.NotOffered,
    );
  });

  test('stopping the book offers the whole list again', () => {
    const started = edit(wizard(), { field: SpellbookPatchField.StartSpellbook, entry: WIZARD });
    const stopped = edit(started, { field: SpellbookPatchField.StopSpellbook, entry: WIZARD });

    expect(stopped.build.spellbooks).toStrictEqual({});
    expect(offeredAtFirst(stopped)).toEqual(offeredAtFirst(wizard()));
  });

  test('refuses what would leave the books as they are', () => {
    const started = edit(wizard(), { field: SpellbookPatchField.StartSpellbook, entry: WIZARD });

    expect(spellbookProblem(started, { field: SpellbookPatchField.StartSpellbook, entry: WIZARD })).toBe(
      SpellbookProblem.HasBook,
    );
    expect(spellbookProblem(wizard(), { field: SpellbookPatchField.StopSpellbook, entry: WIZARD })).toBe(
      SpellbookProblem.NoBook,
    );
    expect(
      spellbookProblem(started, { field: SpellbookPatchField.LearnSpell, entry: WIZARD, spell: spell('grease') }),
    ).toBe(SpellbookProblem.Known);
    expect(
      spellbookProblem(started, { field: SpellbookPatchField.ForgetSpell, entry: WIZARD, spell: spell('bless') }),
    ).toBe(SpellbookProblem.NotKnown);
    expect(() => edit(started, { field: SpellbookPatchField.StartSpellbook, entry: WIZARD })).toThrow(TypeError);
  });

  test('the content refuses a spell of another tradition, an unknown one and an entry that does not prepare', () => {
    const document = wizard();
    const reads = preparedReads(document, content);
    const entries = characterSpellcasting(reads.resolution);
    const learn = (entry: string, name: string): SpellbookPatch => ({
      field: SpellbookPatchField.LearnSpell,
      entry: Slug.parse(entry),
      spell: spell(name),
    });

    expect(spellbookContentProblem(entries, reads.spells, learn('wizard', 'force-barrage'))).toBeUndefined();
    expect(spellbookContentProblem(entries, reads.spells, learn('wizard', 'breathe-frost'))).toBeUndefined();
    expect(spellbookContentProblem(entries, reads.spells, learn('wizard', 'bless'))).toBe(
      SpellbookContentProblem.OtherTradition,
    );
    expect(spellbookContentProblem(entries, reads.spells, learn('wizard', 'no-such-spell'))).toBe(
      SpellbookContentProblem.UnknownSpell,
    );
    expect(spellbookContentProblem(entries, reads.spells, learn('sorcerer', 'grease'))).toBe(
      SpellbookContentProblem.NotPreparedEntry,
    );
    expect(
      spellbookContentProblem(entries, reads.spells, { field: SpellbookPatchField.StopSpellbook, entry: Slug.parse('gone') }),
    ).toBeUndefined();
  });

  test('a book survives a save and read', () => {
    const learned = edit(wizard(), { field: SpellbookPatchField.LearnSpell, entry: WIZARD, spell: spell('force-barrage') });

    expect(decodeCharacterDocument(JSON.parse(JSON.stringify(learned))).build.spellbooks).toStrictEqual(
      learned.build.spellbooks,
    );
  });
});
