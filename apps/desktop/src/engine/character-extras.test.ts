import { describe, expect, test } from 'bun:test';

import {
  CURRENT_EXTRAS_VERSION,
  DEFAULT_SECTIONS,
  EXTRAS_KEY,
  ExtrasError,
  joinCharacterFile,
  newExtras,
  readExtras,
  richTextPlain,
  sectionIdFor,
  splitCharacterFile,
} from './character-extras';

describe('the manager member of a character file', () => {
  test('a file without one (version 0) is upgraded into the default profile with the default note sections', () => {
    const read = readExtras(undefined, { defaultProfile: 'default' });

    expect(read.upgradedFrom).toBe(0);
    expect(read.extras).toEqual({
      schemaVersion: CURRENT_EXTRAS_VERSION,
      profile: 'default',
      notes: DEFAULT_SECTIONS.map((section) => ({ ...section, text: '' })),
      entryNotes: {},
      customEntries: [],
    });
  });

  test('the upgrade keeps the notes, appearance and personality an imported character carries', () => {
    const { extras } = readExtras(undefined, {
      defaultProfile: 'home',
      imported: { notes: 'Owes the guild 50 gp.', appearance: 'Green cloak, one boot.', personality: '' },
    });

    expect(extras.profile).toBe('home');
    expect(extras.notes.find((section) => section.id === 'appearance')?.text).toBe('Green cloak, one boot.');
    expect(extras.notes.find((section) => section.id === 'personality')?.text).toBe('');
    expect(extras.notes.at(-1)).toEqual({ id: 'imported-notes', title: 'Notes', text: 'Owes the guild 50 gp.' });
  });

  test('version 1 is upgraded to version 2 unchanged, with defaults for missing lists', () => {
    const read = readExtras({ schemaVersion: 1, profile: 'pfs', notes: [{ id: 'backstory', title: 'Backstory', text: 'Born at sea.' }] }, { defaultProfile: 'default' });

    expect(read.upgradedFrom).toBe(1);
    expect(read.extras).toEqual({
      schemaVersion: 2,
      profile: 'pfs',
      notes: [{ id: 'backstory', title: 'Backstory', text: 'Born at sea.' }],
      entryNotes: {},
      customEntries: [],
    });
  });

  test('version 2 is read as it is; a newer version is refused rather than misread', () => {
    expect(readExtras({ schemaVersion: 2, profile: 'pfs' }, { defaultProfile: 'default' }).upgradedFrom).toBeUndefined();
    expect(() => readExtras({ schemaVersion: 3, profile: 'x' }, { defaultProfile: 'default' })).toThrow(ExtrasError);
    expect(() => readExtras({ schemaVersion: 3, profile: 'x' }, { defaultProfile: 'default' })).toThrow('newer version');
  });

  test('companions and familiars are named entries with notes (version 2)', () => {
    const { extras } = readExtras(
      {
        schemaVersion: 2,
        profile: 'default',
        customEntries: [
          { id: 'brisk', kind: 'companion', name: 'Brisk', text: 'Wolf, young animal companion.', traits: ['animal'] },
          { id: 'pip', kind: 'familiar', name: 'Pip', text: 'Toad. Abilities: darkvision, amphibious.' },
        ],
      },
      { defaultProfile: 'default' },
    );

    expect(extras.customEntries.map((entry) => [entry.kind, entry.name])).toEqual([
      ['companion', 'Brisk'],
      ['familiar', 'Pip'],
    ]);
  });

  test('an invalid member is refused with the path of each problem', () => {
    const invalid = {
      schemaVersion: 1,
      profile: 'Not An Id',
      notes: [{ id: 'x', title: '', text: '' }],
      entryNotes: { 'nonsense key': 'a' },
      customEntries: [{ id: 'c1', kind: 'spaceship', name: 'X' }],
    };

    try {
      readExtras(invalid, { defaultProfile: 'default' });
      throw new Error('accepted');
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain('manager.profile');
      expect(message).toContain('manager.notes.0.title: A note section needs a title');
      expect(message).toContain('manager.entryNotes');
      expect(message).toContain('manager.customEntries.0.kind');
    }
  });

  test('custom entries keep name, text, traits and action cost', () => {
    const { extras } = readExtras(
      {
        schemaVersion: 1,
        profile: 'default',
        customEntries: [{ id: 'lucky-coin', kind: 'item', name: 'Lucky coin', text: 'Grandmother’s.', traits: ['trinket'] }, { id: 'shout', kind: 'action', name: 'Battle shout', actions: '1' }],
        entryNotes: { 'custom:lucky-coin': 'Never spend it', 'slot:class-feat-1': 'Retrain at 4' },
      },
      { defaultProfile: 'default' },
    );

    expect(extras.customEntries).toEqual([
      { id: 'lucky-coin', kind: 'item', name: 'Lucky coin', text: 'Grandmother’s.', traits: ['trinket'] },
      { id: 'shout', kind: 'action', name: 'Battle shout', text: '', traits: [], actions: '1' },
    ]);
    expect(Object.keys(extras.entryNotes)).toEqual(['custom:lucky-coin', 'slot:class-feat-1']);
  });

  test('a file splits into Pioneer’s part and the manager member, and joins back', () => {
    const pioneer = { format: 'pioneer-character', formatVersion: 1, character: { name: 'A' } };
    const extras = newExtras('default');
    const joined = joinCharacterFile(pioneer, extras);

    expect(Object.keys(joined)).toEqual(['format', 'formatVersion', 'character', EXTRAS_KEY]);
    expect(splitCharacterFile(joined)).toEqual({ pioneer, extras });
    expect(splitCharacterFile(pioneer)).toEqual({ pioneer, extras: undefined });
  });

  test('rich text becomes plain text', () => {
    expect(
      richTextPlain([
        { type: 'paragraph', content: [{ type: 'text', text: 'One ' }, { type: 'text', text: 'line.' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Two.' }] },
      ]),
    ).toBe('One line.\n\nTwo.');
    expect(richTextPlain([])).toBe('');
  });

  test('a new section id is unique', () => {
    expect(sectionIdFor('Backstory', DEFAULT_SECTIONS)).toBe('backstory-2');
    expect(sectionIdFor('Rivals & foes', DEFAULT_SECTIONS)).toBe('rivals-foes');
    expect(sectionIdFor('!!!', [])).toBe('section');
  });
});
