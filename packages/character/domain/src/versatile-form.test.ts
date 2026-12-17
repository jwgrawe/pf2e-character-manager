import { describe, expect, test } from 'bun:test';

import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import { CompanionKind, FamiliarKind, Proficiency, SkillSelector } from '@pioneer/rules/sdk';
import type { FamiliarAbilityPrerequisite } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import type { CharacterDocument } from './character-document';
import { slotContent, withCompanions } from './slot-offer';
import type { SlotContent } from './slot-reads';
import { CharacterBuilder, playerCoreClasses, playerCoreClassId, skillFixtures } from './testing';
import { versatileFormSwaps } from './versatile-form';

const CRAFTING_TRAINED: FamiliarAbilityPrerequisite = {
  type: 'skill-rank',
  skill: SkillSelector.parse('skill:crafting'),
  rank: Proficiency.Trained,
};

/** Versatile Form's content, and the id of each ability by name. */
interface Content {
  readonly content: SlotContent;
  readonly idOf: (name: string) => string;
}

/** Content with Versatile Form needing `needs`, and abilities for the other slots. */
function contentWith(needs: ReadonlyArray<FamiliarAbilityPrerequisite>): Content {
  const registry = new ContentRegistry();
  registry.register(playerCoreClasses());
  registry.register(skillFixtures());

  const versatile = needs.length === 0 ? { type: 'familiar' } : { type: 'familiar', prerequisites: [...needs] };

  registry.register(
    new ContentPackBuilder()
      .withId('familiar-abilities')
      .withAction('versatile-form', { familiarAbility: versatile })
      .withAction('amphibious', { familiarAbility: { type: 'familiar' } })
      .withAction('lifelink', { familiarAbility: { type: 'master' } })
      .withAction('veteran', { familiarAbility: { type: 'familiar', prerequisites: [{ type: 'level', level: 9 }] } })
      .build(),
  );

  const content = withCompanions({ ...slotContent(registry), namespaces: CORE_NAMESPACES }, [CompanionKind.Familiar]);

  const idOf = (name: string): string =>
    String(registry.packs.flatMap((pack) => pack.otherEntries).find((entry) => String(entry.name) === name)?.id);

  return { content, idOf };
}

/** A level 1 fighter whose day holds `picks`, in slot order. */
function holding({ idOf }: Content, ...picks: ReadonlyArray<string>): CharacterDocument {
  const builder = new CharacterBuilder().picking('class', playerCoreClassId('fighter'));

  for (const [index, name] of picks.entries()) {
    builder.picking(`familiar-ability:${index}`, idOf(name));
  }

  return builder.build().document;
}

const NAMES = ['Versatile-form', 'Amphibious'] as const;

describe('Versatile Form', () => {
  test('changes the other ability, to what a daily pick offers but not what it holds or another slot holds', () => {
    const content = contentWith([]);
    const swaps = versatileFormSwaps(holding(content, ...NAMES), content.content, FamiliarKind.Construct);

    expect(swaps.map(({ slot }) => [String(slot.pick?.name), slot.options.map(({ name }) => String(name))])).toEqual([
      ['Amphibious', ['Lifelink']],
    ]);
  });

  test('is offered for a familiar whose kind is not recorded', () => {
    const content = contentWith([]);

    expect(versatileFormSwaps(holding(content, ...NAMES), content.content, undefined)).toHaveLength(1);
  });

  test.each([FamiliarKind.Animal, FamiliarKind.Object, FamiliarKind.Plant, FamiliarKind.Homunculus])(
    'is not offered to a %s familiar',
    (kind) => {
      const content = contentWith([]);

      expect(versatileFormSwaps(holding(content, ...NAMES), content.content, kind)).toEqual([]);
    },
  );

  test('is not offered while no slot holds it', () => {
    const content = contentWith([]);
    const document = holding(content, 'Amphibious', 'Lifelink');

    expect(versatileFormSwaps(document, content.content, FamiliarKind.Construct)).toEqual([]);
  });

  test('is not offered to a master untrained in Crafting', () => {
    const content = contentWith([CRAFTING_TRAINED]);

    expect(versatileFormSwaps(holding(content, ...NAMES), content.content, FamiliarKind.Construct)).toEqual([]);
  });

  test('has nothing to change while the other slot is empty', () => {
    const content = contentWith([]);

    expect(versatileFormSwaps(holding(content, 'Versatile-form'), content.content, FamiliarKind.Construct)).toEqual([]);
  });
});
