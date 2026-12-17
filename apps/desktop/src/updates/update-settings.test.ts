import { describe, expect, test } from 'bun:test';

import { DEFAULT_UPDATE_SETTINGS, parseUpdateSettings, startupCheckDue } from './update-settings';

describe('update settings', () => {
  test('missing or malformed storage gives the defaults', () => {
    expect(parseUpdateSettings(null)).toEqual(DEFAULT_UPDATE_SETTINGS);
    expect(parseUpdateSettings('not json')).toEqual(DEFAULT_UPDATE_SETTINGS);
    expect(parseUpdateSettings('42')).toEqual(DEFAULT_UPDATE_SETTINGS);
  });

  test('keeps valid fields and replaces invalid ones', () => {
    expect(parseUpdateSettings(JSON.stringify({ channel: 'stable', checkOnStart: false, lastCheck: '2026-12-01T10:00:00Z' }))).toEqual({
      channel: 'stable',
      checkOnStart: false,
      lastCheck: '2026-12-01T10:00:00Z',
    });
    expect(parseUpdateSettings(JSON.stringify({ channel: 'beta', checkOnStart: 'yes', lastCheck: 'yesterday' }))).toEqual(DEFAULT_UPDATE_SETTINGS);
  });

  test('the start-up check runs at most once a day, and never when turned off', () => {
    const now = Date.parse('2026-12-17T12:00:00Z');
    expect(startupCheckDue({ ...DEFAULT_UPDATE_SETTINGS, lastCheck: undefined }, now)).toBe(true);
    expect(startupCheckDue({ ...DEFAULT_UPDATE_SETTINGS, lastCheck: '2026-12-17T01:00:00Z' }, now)).toBe(false);
    expect(startupCheckDue({ ...DEFAULT_UPDATE_SETTINGS, lastCheck: '2026-12-16T11:59:00Z' }, now)).toBe(true);
    expect(startupCheckDue({ ...DEFAULT_UPDATE_SETTINGS, checkOnStart: false }, now)).toBe(false);
  });
});
