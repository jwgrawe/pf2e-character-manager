import { describe, expect, test } from 'bun:test';

import { CompanionKind, NamespaceKind, RollOptionNamespace } from '@pioneer/rules/core';
import { CORE_NAMESPACES } from '@pioneer/rules/core/testing';

import {
  COMPANION_MOUNTED,
  companionTierRollOption,
  IN_COMPANION_REACH,
  THREATENED_BY_COMPANION,
} from './companion-roll-option';
import { CompanionTier } from './companion-tier';

describe('the companion roll options', () => {
  test('name the reach, the threat and the mounted state', () => {
    expect(String(IN_COMPANION_REACH)).toBe('target:in-companion-reach');
    expect(String(THREATENED_BY_COMPANION)).toBe('target:threatened-by-companion');
    expect(String(COMPANION_MOUNTED)).toBe('self:companion:mounted');
  });

  test('name each tier of a kind', () => {
    expect(
      Object.values(CompanionTier).map((tier) => String(companionTierRollOption(CompanionKind.AnimalCompanion, tier))),
    ).toEqual([
      'self:companion:animal-companion:tier:young',
      'self:companion:animal-companion:tier:mature',
      'self:companion:animal-companion:tier:nimble',
      'self:companion:animal-companion:tier:savage',
      'self:companion:animal-companion:tier:specialized',
    ]);
  });

  test('are read as the table says: the tier known, the moment situational', () => {
    expect(CORE_NAMESPACES.get(RollOptionNamespace.parse('self'))).toBe(NamespaceKind.Known);
    expect(CORE_NAMESPACES.get(RollOptionNamespace.parse('target'))).toBe(NamespaceKind.Situational);
    expect(CORE_NAMESPACES.get(RollOptionNamespace.parse('self:companion:mounted'))).toBe(NamespaceKind.Situational);
  });
});
