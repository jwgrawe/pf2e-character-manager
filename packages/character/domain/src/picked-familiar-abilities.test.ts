import { describe, expect, it } from 'bun:test';

import { ChoiceValue } from '@pioneer/rules/rule-elements';
import { ContentId, ContentText, EntrySlug, FamiliarAbilityType, SlotKey } from '@pioneer/rules/sdk';

import type { FamiliarAbilityContent, FamiliarAbilityOption } from './familiar-ability-content';
import { pickedFamiliarAbilities } from './picked-familiar-abilities';

const AMPHIBIOUS: FamiliarAbilityOption = {
  id: ContentId.parse('0198a3c0-0000-7000-8000-00000000a001'),
  slug: EntrySlug.parse('action:amphibious'),
  name: ContentText.parse('Amphibious'),
  type: FamiliarAbilityType.Familiar,
  prerequisites: [],
};

const RECALL: FamiliarAbilityOption = {
  ...AMPHIBIOUS,
  id: ContentId.parse('0198a3c0-0000-7000-8000-00000000a002'),
  slug: EntrySlug.parse('action:recall-familiar'),
  name: ContentText.parse('Recall Familiar'),
  type: FamiliarAbilityType.Master,
};

const CONTENT: FamiliarAbilityContent = { options: [AMPHIBIOUS, RECALL], bySlug: () => undefined };

const picks = (entries: ReadonlyArray<readonly [string, string]>): ReadonlyMap<SlotKey, ChoiceValue> =>
  new Map(entries.map(([key, value]) => [SlotKey.parse(key), ChoiceValue.parse(value)]));

describe('pickedFamiliarAbilities', () => {
  it('lists the held abilities in slot order', () => {
    const held = pickedFamiliarAbilities(
      picks([
        ['familiar-ability:1', RECALL.id],
        ['familiar-ability:0', AMPHIBIOUS.id],
      ]),
      CONTENT,
    );

    expect(held).toStrictEqual([AMPHIBIOUS, RECALL]);
  });

  it('leaves out other slots and picks no longer in the packs', () => {
    const held = pickedFamiliarAbilities(
      picks([
        ['feat:0', AMPHIBIOUS.id],
        ['familiar-ability:0', '0198a3c0-0000-7000-8000-00000000ffff'],
      ]),
      CONTENT,
    );

    expect(held).toStrictEqual([]);
  });
});
