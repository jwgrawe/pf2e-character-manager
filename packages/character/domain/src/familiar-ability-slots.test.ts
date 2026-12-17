import { describe, expect, test } from 'bun:test';

import { ChoiceValue, ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import { CompanionKind, SlotKey } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import type { CharacterDocument } from './character-document';
import { SlotStatus, SlotSubjectKind } from './character-slot';
import { characterSlots } from './character-slot-status';
import { familiarAbilityRefusal, familiarAbilitySlots } from './familiar-ability-slots';
import type { FamiliarAbilitySlot } from './familiar-ability-slots';
import { slotCandidates } from './slot-candidates';
import { slotContent, withCompanions } from './slot-offer';
import { CharacterBuilder, playerCoreClasses, playerCoreClassId, skillFixtures } from './testing';

const registry = new ContentRegistry();

registry.register(playerCoreClasses());

registry.register(skillFixtures());

registry.register(
  new ContentPackBuilder()
    .withId('familiar-abilities')
    .withAction('amphibious', { familiarAbility: { type: 'familiar' } })
    .withAction('lifelink', { familiarAbility: { type: 'master' } })
    .withAction('spell-battery', {
      familiarAbility: { type: 'master', prerequisites: [{ type: 'spell-slot-rank', rank: 3 }] },
    })
    .withAction('veteran', { familiarAbility: { type: 'familiar', prerequisites: [{ type: 'level', level: 9 }] } })
    .withAction('spell-delivery', { familiarAbility: { type: 'master' } })
    .withAction('spirit-touch', {
      familiarAbility: { type: 'familiar', prerequisites: [{ type: 'ability', ability: 'action:spell-delivery' }] },
    })
    .withAction('stride')
    .build(),
);

const base = { ...slotContent(registry), namespaces: CORE_NAMESPACES };
const withFamiliar = withCompanions(base, [CompanionKind.Familiar]);

const fighter = (level: number): CharacterDocument =>
  new CharacterBuilder().picking('class', playerCoreClassId('fighter')).atLevel(level).build().document;

const names = (slots: ReadonlyArray<FamiliarAbilitySlot>, index: number): Array<string> =>
  slots[index]?.options.map(({ name }) => String(name)) ?? [];

describe('the day’s familiar and master abilities', () => {
  test('are no slots without a familiar', () => {
    expect(familiarAbilitySlots(fighter(1), base)).toStrictEqual([]);
  });

  test('are as many slots as the familiar carries', () => {
    expect(familiarAbilitySlots(fighter(1), withFamiliar)).toHaveLength(2);
  });

  test('offer only the actions content marks as abilities', () => {
    const slots = familiarAbilitySlots(fighter(1), withFamiliar);

    expect(names(slots, 0)).toContain('Amphibious');
    expect(names(slots, 0)).not.toContain('Stride');
  });

  test('leave out an ability whose prerequisite is known to fail', () => {
    const slots = familiarAbilitySlots(fighter(1), withFamiliar);

    expect(names(slots, 0)).not.toContain('Veteran');
    expect(names(slots, 0)).not.toContain('Spell-battery');
  });

  test('offer an ability once the character meets its level', () => {
    const slots = familiarAbilitySlots(fighter(9), withFamiliar);

    expect(names(slots, 0)).toContain('Veteran');
  });

  test('take an ability off the other slot once one slot holds it', () => {
    const [first] = familiarAbilitySlots(fighter(1), withFamiliar);
    const lifelink = first?.options.find(({ name }) => String(name) === 'Lifelink');

    const { document } = new CharacterBuilder()
      .picking('class', playerCoreClassId('fighter'))
      .picking('familiar-ability:0', String(lifelink?.id))
      .build();

    const slots = familiarAbilitySlots(document, withFamiliar);

    expect(names(slots, 0)).toContain('Lifelink');
    expect(names(slots, 1)).not.toContain('Lifelink');
  });

  test('offer Spirit Touch only while another slot holds Spell Delivery', () => {
    const [first] = familiarAbilitySlots(fighter(1), withFamiliar);
    const delivery = first?.options.find(({ name }) => String(name) === 'Spell-delivery');

    const { document } = new CharacterBuilder()
      .picking('class', playerCoreClassId('fighter'))
      .picking('familiar-ability:0', String(delivery?.id))
      .build();

    const without = familiarAbilitySlots(fighter(1), withFamiliar);
    const holding = familiarAbilitySlots(document, withFamiliar);

    expect(names(without, 0)).not.toContain('Spirit-touch');
    expect(names(holding, 1)).toContain('Spirit-touch');
  });

  test('refuse an ability the slot does not offer, and a slot the character has not', () => {
    const document = fighter(1);
    const veteran = registry.packs.flatMap((pack) => pack.otherEntries).find(({ name }) => String(name) === 'Veteran');
    const selection = ChoiceValue.parse(String(veteran?.id));

    const unoffered = { slot: SlotKey.parse('familiar-ability:0'), selection };
    const unopened = { slot: SlotKey.parse('familiar-ability:5'), selection };

    expect(familiarAbilityRefusal(document, withFamiliar, unoffered)).toBe('notOffered');
    expect(familiarAbilityRefusal(document, withFamiliar, unopened)).toBe('notOpen');
  });

  test('show as open slots on the character, offering the same picks', () => {
    const document = fighter(1);

    const slots = characterSlots(document, withFamiliar).filter(
      (slot) => 'subject' in slot && slot.subject.kind === SlotSubjectKind.FamiliarAbility,
    );

    expect(slots).toHaveLength(2);

    const [slot] = slots;
    const offered = familiarAbilitySlots(document, withFamiliar)[0]?.options.length;

    expect(slot?.status).toBe(SlotStatus.Open);
    expect(slot === undefined ? [] : slotCandidates(document, withFamiliar, slot)).toHaveLength(offered ?? -1);
  });
});
