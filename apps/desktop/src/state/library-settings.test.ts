import { describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from '../engine/content-index';
import { NO_OPTIONAL_RULES, newProfile, profileIdFor, profileVariantSlugs, sameRules } from '../engine/profile';
import { DEFAULT_SETTINGS, readSettings, readSettingsFile, withCharacterHomebrew, writeSettings } from './library-settings';

describe('library.json', () => {
  test('a missing file gives one default profile with the default books and every optional rule off', () => {
    expect(readSettingsFile(undefined)).toEqual({ settings: DEFAULT_SETTINGS });
    expect(DEFAULT_SETTINGS).toEqual({
      version: 3,
      defaultProfile: 'default',
      profiles: [{ id: 'default', name: 'Default', books: [...DEFAULT_BOOKS], legacyContent: false, homebrew: [], rules: NO_OPTIONAL_RULES, locked: false, notes: '' }],
    });
  });

  test('version 1 is upgraded: its books become the default profile', () => {
    const read = readSettingsFile('{"version":1,"books":["player-core","advanced-players-guide"]}');

    expect(read.upgradedFrom).toBe(1);
    expect(read.settings.profiles).toEqual([newProfile('default', 'Default', ['player-core', 'advanced-players-guide'])]);
    // A version 1 file written before the version field existed reads the same.
    expect(readSettings('{"books":["player-core"]}').profiles[0]?.books).toEqual(['player-core']);
  });

  test('after the upgrade, the default profile allows every homebrew pack a character used', () => {
    const upgraded = withCharacterHomebrew(DEFAULT_SETTINGS, [['our-campaign'], [], ['zeta', 'our-campaign']]);

    expect(upgraded.profiles[0]?.homebrew).toEqual(['our-campaign', 'zeta']);
    expect(withCharacterHomebrew(DEFAULT_SETTINGS, [[], []])).toBe(DEFAULT_SETTINGS);
  });

  test('version 2 is upgraded to version 3 as it is, with no start-up character', () => {
    const v2 = { version: 2, defaultProfile: 'default', profiles: [newProfile('default', 'Default', ['player-core'])] };
    const read = readSettingsFile(JSON.stringify(v2));

    expect(read.upgradedFrom).toBe(2);
    expect(read.settings).toEqual({ ...v2, version: 3 });
    expect(read.settings.startCharacter).toBeUndefined();
    expect(() => readSettings(JSON.stringify({ ...v2, defaultProfile: 'gone' }))).toThrow('No profile gone');
  });

  test('version 3 keeps the start-up character: a file name in characters/, nothing else', () => {
    const settings = { ...DEFAULT_SETTINGS, startCharacter: 'ezren.json' };

    expect(readSettingsFile(writeSettings(settings))).toEqual({ settings });
    expect(() => readSettings(JSON.stringify({ ...DEFAULT_SETTINGS, startCharacter: '../ezren.json' }))).toThrow('startCharacter');
    expect(() => readSettings(JSON.stringify({ ...DEFAULT_SETTINGS, startCharacter: 'ezren.txt' }))).toThrow('startCharacter');
  });

  test('version 3 round-trips through the file', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      profiles: [
        ...DEFAULT_SETTINGS.profiles,
        { ...newProfile('fa-table', 'FA table', ['player-core']), rules: { ...NO_OPTIONAL_RULES, 'free-archetype': true }, locked: true, notes: 'Hero points: 2 per session' },
      ],
    };

    expect(readSettingsFile(writeSettings(settings))).toEqual({ settings });
  });

  test('a newer version, duplicate ids or a missing default profile are refused with a readable message', () => {
    expect(() => readSettings('{"version":4,"profiles":[]}')).toThrow('newer version');
    const twice = { version: 3, defaultProfile: 'default', profiles: [newProfile('default', 'A', []), newProfile('default', 'B', [])] };
    expect(() => readSettings(JSON.stringify(twice))).toThrow('Profile ids must be unique');
    expect(() => readSettings(JSON.stringify({ version: 3, defaultProfile: 'gone', profiles: [newProfile('default', 'A', [])] }))).toThrow('No profile gone');
    expect(() => readSettings(JSON.stringify({ version: 3, defaultProfile: 'default', profiles: [] }))).toThrow('at least one profile');
    expect(() => readSettings('{"version":1,"books":"player-core"}')).toThrow('library.json is invalid: books');
  });
});

describe('campaign profiles', () => {
  test('a profile puts in force the variant rules of its optional rules, and legacy content when allowed', () => {
    const profile = { ...newProfile('x', 'X', []), legacyContent: true, rules: { ...NO_OPTIONAL_RULES, 'free-archetype': true, 'proficiency-without-level': true } };

    expect(profileVariantSlugs(profile)).toEqual(['variant-rule:free-archetype', 'variant-rule:proficiency-without-level', 'variant-rule:legacy-content']);
    expect(profileVariantSlugs(newProfile('y', 'Y', []))).toEqual([]);
  });

  test('new ids come from the name and are unique', () => {
    expect(profileIdFor('Age of Ashes', new Set())).toBe('age-of-ashes');
    expect(profileIdFor('Default', new Set(['default']))).toBe('default-2');
    expect(profileIdFor('???', new Set())).toBe('profile');
  });

  test('sameRules compares content and rules, not the name, notes or lock', () => {
    const left = newProfile('a', 'A', ['player-core', 'gm-core']);

    expect(sameRules(left, { ...left, name: 'B', notes: 'x', locked: true, books: ['gm-core', 'player-core'] })).toBe(true);
    expect(sameRules(left, { ...left, rules: { ...NO_OPTIONAL_RULES, 'dual-class': true } })).toBe(false);
    expect(sameRules(left, { ...left, legacyContent: true })).toBe(false);
  });
});
