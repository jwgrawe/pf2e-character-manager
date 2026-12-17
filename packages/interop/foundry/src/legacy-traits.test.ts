import { describe, expect, it } from 'vitest';

import { remasterTraits } from './legacy-traits';

describe('remasterTraits', () => {
  it('maps evil and good to unholy and holy', () => {
    expect(remasterTraits(['aberration', 'evil'])).toStrictEqual(['aberration', 'unholy']);
    expect(remasterTraits(['good', 'humanoid'])).toStrictEqual(['holy', 'humanoid']);
  });

  it('drops lawful and chaotic, which have no remaster trait', () => {
    expect(remasterTraits(['aquatic', 'evil', 'lawful'])).toStrictEqual(['aquatic', 'unholy']);
    expect(remasterTraits(['chaotic'])).toStrictEqual([]);
  });

  it('keeps a trait the entry already has once', () => {
    expect(remasterTraits(['unholy', 'evil'])).toStrictEqual(['unholy']);
  });

  it('leaves any other trait as it is', () => {
    expect(remasterTraits(['fire', 'mental'])).toStrictEqual(['fire', 'mental']);
  });
});
