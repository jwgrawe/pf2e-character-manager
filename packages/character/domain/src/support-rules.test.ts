import { describe, expect, test } from 'bun:test';

import { ContentRegistry, RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import { CompanionKind, ContentId, ContentKind, HitPoints, SlotKey } from '@pioneer/rules/sdk';
import { fixedClock, newId } from '@pioneer/shared/kernel';

import { CompanionId, CompanionName } from './companion';
import type { Companion } from './companion';
import { CompanionStatus } from './companion-status';
import type { CompanionsPlay } from './companion-status';
import { supportingSpecies, supportRulesInPlay } from './support-rules';

const pack = new ContentPackBuilder().withItem(ContentKind.CompanionSpecies, 'ape', {
  block: {
    size: 'small',
    attributes: { str: 3, dex: 1, con: 2, int: -4, wis: 2, cha: 0 },
    ancestryHp: 8,
    extraSkill: 'intimidation',
    speed: 25,
    attacks: [{ slug: 'fist', attribute: 'str', damage: { dice: 1, die: 'd8', damageType: 'bludgeoning' } }],
    supportRules: [
      {
        key: 'HitEffect',
        selectors: ['strike-damage'],
        effect: { kind: 'condition', condition: 'frightened', value: 1 },
        predicate: { nodes: ['target:in-companion-reach'], roots: [0] },
      },
    ],
  },
});

const registry = new ContentRegistry();

registry.register(pack.build());

const APE = ContentId.parse(pack.idOf(ContentKind.CompanionSpecies, 'ape'));

function companion(archived?: Companion['archived']): Companion {
  return {
    id: CompanionId.parse(newId()),
    kind: CompanionKind.AnimalCompanion,
    name: CompanionName.parse('Bruno'),
    form: { species: APE },
    grantedBy: SlotKey.parse('feat:animal-companion:0'),
    createdAt: fixedClock('2026-12-05T10:00:00Z').now(),
    archived,
  };
}

function playOf(each: Companion, status: CompanionStatus, supporting: boolean): CompanionsPlay {
  return {
    [each.id]: {
      status,
      damage: HitPoints.parse(0),
      temp: HitPoints.parse(0),
      conditions: [],
      commanded: false,
      supporting,
    },
  };
}

describe('supportingSpecies', () => {
  test('names the species of an active companion that is supporting', () => {
    const bruno = companion();

    expect(supportingSpecies([bruno], playOf(bruno, CompanionStatus.Active, true))).toEqual([APE]);
  });

  test('leaves out one that is not supporting, not active or archived', () => {
    const bruno = companion();
    const gone = companion({ at: fixedClock('2026-12-05T10:00:00Z').now(), reason: 'released' });

    expect(supportingSpecies([bruno], playOf(bruno, CompanionStatus.Active, false))).toEqual([]);
    expect(supportingSpecies([bruno], playOf(bruno, CompanionStatus.Absent, true))).toEqual([]);
    expect(supportingSpecies([gone], playOf(gone, CompanionStatus.Active, true))).toEqual([]);
  });
});

describe('supportRulesInPlay', () => {
  test("puts the species' support rules in play with the companion as their source", () => {
    const [rule, ...rest] = supportRulesInPlay(registry, [APE]);

    expect(rest).toEqual([]);
    expect(rule?.element.key).toBe(RuleElementKey.HitEffect);
    expect(rule?.origin.hops[0]?.kind).toBe('companion');
  });

  test('puts nothing in play for no supporting species or an unknown one', () => {
    expect(supportRulesInPlay(registry, [])).toEqual([]);
    const unknown = ContentId.parse(newId());

    expect(supportRulesInPlay(registry, [unknown])).toEqual([]);
  });
});
