import { describe, expect, test } from 'bun:test';

import { RuleElement } from './rule-element';

const valid: Array<object> = [
  { key: 'FastHealing', value: 5 },
  { key: 'FastHealing', value: '@item.level * 2' },
  { key: 'FastHealing', value: 15, type: 'regeneration', deactivatedBy: ['acid', 'fire'] },
  { key: 'HealingBonus', value: 2 },
  { key: 'HealingBonus', value: '@item.level * 2', predicate: { nodes: ['self:effect:rage'], roots: [0] } },
  { key: 'TurnStartSave', against: 'hostile-spell' },
  { key: 'TempHP', value: 8 },
  { key: 'TempHP', value: '@level', predicate: { nodes: ['self:effect:rage'], roots: [0] } },
  { key: 'LoseHitPoints', value: 6 },
  { key: 'LoseHitPoints', value: '2 * @item.level', recoverable: false },
];

describe('FastHealing and TempHP', () => {
  test.each(valid)('parses %j', (element) => {
    expect(RuleElement.safeParse(element).success).toBe(true);
  });

  test('a FastHealing with a repeated or empty deactivatedBy is rejected', () => {
    expect(RuleElement.safeParse({ key: 'FastHealing', value: 5, deactivatedBy: ['fire', 'fire'] }).success).toBe(
      false,
    );
    expect(RuleElement.safeParse({ key: 'FastHealing', value: 5, deactivatedBy: [] }).success).toBe(false);
  });

  test('a FastHealing of an unknown type is rejected', () => {
    expect(RuleElement.safeParse({ key: 'FastHealing', value: 5, type: 'leech' }).success).toBe(false);
  });

  test('a LoseHitPoints with no value, or a recoverable that is not a flag, is rejected', () => {
    expect(RuleElement.safeParse({ key: 'LoseHitPoints' }).success).toBe(false);
    expect(RuleElement.safeParse({ key: 'LoseHitPoints', value: 4, recoverable: 'no' }).success).toBe(false);
  });

  test('a TurnStartSave with no target, or an unknown one, is rejected', () => {
    expect(RuleElement.safeParse({ key: 'TurnStartSave' }).success).toBe(false);
    expect(RuleElement.safeParse({ key: 'TurnStartSave', against: 'friendly-spell' }).success).toBe(false);
  });
});
