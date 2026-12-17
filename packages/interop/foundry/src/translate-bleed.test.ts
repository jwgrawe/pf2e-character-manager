import { describe, expect, test } from 'bun:test';

import { withPersistentBleed } from './translate-bleed';
import type { Fields } from './translate-choice-reads';

const BLEED: Fields = {
  key: 'DamageDice',
  damageType: 'bleed',
  diceNumber: 1,
  dieSize: 'd8',
  selector: 'strike-damage',
};

describe('a bleed die with no category', () => {
  test('is persistent', () => {
    expect(withPersistentBleed(BLEED, true)).toEqual({ ...BLEED, category: 'persistent' });
  });

  test('keeps a category it names', () => {
    const precision = { ...BLEED, category: 'precision' };

    expect(withPersistentBleed(precision, true)).toBe(precision);
  });

  test('is left as it is on an entry that is no weapon', () => {
    expect(withPersistentBleed(BLEED, false)).toBe(BLEED);
  });

  test('leaves other damage types alone', () => {
    const fire = { ...BLEED, damageType: 'fire' };

    expect(withPersistentBleed(fire, true)).toBe(fire);
  });

  test('leaves other elements alone', () => {
    const note = { key: 'Note', damageType: 'bleed' };

    expect(withPersistentBleed(note, true)).toBe(note);
  });
});
