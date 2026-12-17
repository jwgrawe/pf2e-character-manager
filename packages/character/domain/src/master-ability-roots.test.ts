import { describe, expect, test } from 'bun:test';

import type { GrantResolution } from '@pioneer/rules/grants';
import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import { CompanionKind, Level, OriginHopKind, RollOption } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import type { CharacterDocument } from './character-document';
import { familiarAbilityContent } from './familiar-ability-content';
import { resolveSlotsAt, slotContent, slotContextOf, withCompanions } from './slot-offer';
import { CharacterBuilder, playerCoreClasses, playerCoreClassId, skillFixtures } from './testing';

const BOON = RollOption.parse('self:familiar-boon');

const registry = new ContentRegistry();

registry.register(playerCoreClasses());

registry.register(skillFixtures());

registry.register(
  new ContentPackBuilder()
    .withId('master-abilities')
    .withAction('boon', {
      familiarAbility: { type: 'master' },
      rules: [{ key: 'RollOption', option: 'self:familiar-boon', domain: 'all' }],
    })
    .withAction('sharp-eyes', {
      familiarAbility: { type: 'familiar' },
      rules: [{ key: 'RollOption', option: 'self:familiar-only', domain: 'all' }],
    })
    .build(),
);

const base = { ...slotContent(registry), namespaces: CORE_NAMESPACES };

const idOf = (name: string): string =>
  String(familiarAbilityContent(registry).options.find((option) => String(option.name) === name)?.id);

const holding = (...names: Array<string>): CharacterDocument => {
  let builder = new CharacterBuilder().picking('class', playerCoreClassId('fighter'));

  for (const [index, name] of names.entries()) {
    builder = builder.picking(`familiar-ability:${index}`, idOf(name));
  }

  return builder.build().document;
};

const resolved = (document: CharacterDocument, content: typeof base): GrantResolution =>
  resolveSlotsAt(Level.parse(1), slotContextOf(document, content));

describe('master abilities on the master', () => {
  test('apply their rule elements while the familiar is live', () => {
    const resolution = resolved(holding('Boon'), withCompanions(base, [CompanionKind.Familiar]));

    expect(resolution.rollOptions).toContain(BOON);
  });

  test('name the familiar as their source', () => {
    const resolution = resolved(holding('Boon'), withCompanions(base, [CompanionKind.Familiar]));
    const hops = resolution.items.find((item) => String(item.entry.name) === 'Boon')?.origin.hops;

    expect(hops?.[0]?.kind).toBe(OriginHopKind.Companion);
  });

  test('apply nothing without a familiar', () => {
    expect(resolved(holding('Boon'), base).rollOptions).not.toContain(BOON);
  });

  test('stop while the familiar is live but not present', () => {
    const away = withCompanions(base, [CompanionKind.Familiar], []);

    expect(resolved(holding('Boon'), away).rollOptions).not.toContain(BOON);
  });

  test('leave a familiar ability to the familiar', () => {
    const resolution = resolved(holding('Sharp-eyes'), withCompanions(base, [CompanionKind.Familiar]));

    expect(resolution.rollOptions.map(String)).not.toContain('self:familiar-only');
  });
});
