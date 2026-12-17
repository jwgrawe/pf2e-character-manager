import { beforeEach, describe, expect, test } from 'bun:test';

import { ANCESTRY_SLOT, CharacterCommand, CharacterName, CharacterPatchField } from '@pioneer/character/domain';
import type { CharacterId, CharacterPatch, PatchCharacterBody } from '@pioneer/character/domain';
import type { JsonObject } from '@pioneer/character/domain/testing';
import { humanAncestryId } from '@pioneer/character/domain/testing';
import { ChoiceValue } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { AncestryId, contentId, ContentKind, EntrySlug, NamespaceKind, PackId, SlotKey } from '@pioneer/rules/sdk';
import { FIRST_VERSION, fixedClock, newId, UserId, ValidationError } from '@pioneer/shared/kernel';
import type { Version } from '@pioneer/shared/kernel';
import { rejection } from '@pioneer/shared/kernel/testing';

import { CharacterService } from './character-service';
import { InMemoryCharacterRepository } from './in-memory-character-repository';

const kyra = CharacterName.parse('Kyra');
const amiri = UserId.parse(newId());
const elf = ChoiceValue.parse(contentId(PackId.parse('player-core'), EntrySlug.parse('ancestry:elf')));
const featSlot = SlotKey.parse('feat:class:2');
const clock = fixedClock('2026-10-07T10:00:00Z');

/** An edit to a character still at its first version. */
function firstVersion(patch: CharacterPatch): PatchCharacterBody {
  return { expectedVersion: FIRST_VERSION, patch };
}

describe('CharacterService selectSlot', () => {
  let service: CharacterService;
  let repository: InMemoryCharacterRepository;

  beforeEach(() => {
    const pack = new ContentPackBuilder().withId('player-core').withAncestry('human').withAncestry('elf').build();
    repository = new InMemoryCharacterRepository();
    service = new CharacterService(repository, fixedContent(pack), clock);
  });

  test('selectSlot picks an option the slot offers', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });
    const edit = firstVersion({ field: CharacterPatchField.SelectSlot, slot: ANCESTRY_SLOT, selection: elf });
    const { character: patched } = await service.patch(amiri, created.id, edit);
    expect(patched.ancestry).toBe(AncestryId.parse(elf));
  });

  test('selectSlot refuses an option the slot does not offer, with the reason', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });
    const unknown = ChoiceValue.parse(newId());
    const edit = firstVersion({ field: CharacterPatchField.SelectSlot, slot: ANCESTRY_SLOT, selection: unknown });
    const error = await rejection(service.patch(amiri, created.id, edit));
    expect(error).toBeInstanceOf(ValidationError);
    // SAFETY: the call under test rejects with a ValidationError for this patch.
    // The rejection() helper returns the thrown value as unknown.
    expect((error as ValidationError).issues).toStrictEqual([
      {
        path: ['patch', 'selection'],
        message: { key: 'character.validation.selectionNotOffered' },
      },
    ]);
    const unchanged = await service.get(amiri, created.id);
    expect(unchanged.version).toBe(FIRST_VERSION);
  });

  test('selectSlot refuses a slot the character has at no level up to 20', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });
    const edit = firstVersion({ field: CharacterPatchField.SelectSlot, slot: featSlot, selection: elf });
    const error = await rejection(service.patch(amiri, created.id, edit));
    // SAFETY: the call under test rejects with a ValidationError for this patch.
    // The rejection() helper returns the thrown value as unknown.
    expect((error as ValidationError).issues).toStrictEqual([
      {
        path: ['patch', 'slot'],
        message: { key: 'character.validation.slotNotOpen' },
      },
    ]);
  });

  test('a stored selection for a slot the character lacks stays through other edits', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });
    const now = clock.now();
    const planned = ChoiceValue.parse('sudden-charge');
    const withPlan = created.apply({ field: CharacterPatchField.SelectSlot, slot: featSlot, selection: planned }, now);

    const stored = await repository.update(withPlan, FIRST_VERSION, {
      actor: amiri,
      command: CharacterCommand.SelectSlot,
    });

    const edit = { field: CharacterPatchField.SelectSlot, slot: ANCESTRY_SLOT, selection: elf } as const;

    const { character: patched } = await service.patch(amiri, created.id, {
      expectedVersion: stored.version,
      patch: edit,
    });

    expect(patched.document.build.choices[featSlot]).toBe(planned);
  });
});

describe('CharacterService selectSlot on boost slots', () => {
  let service: CharacterService;

  beforeEach(() => {
    const pack = new ContentPackBuilder()
      .withId('player-core')
      .withAncestry('human', { boosts: [['str', 'dex', 'con', 'int', 'wis', 'cha']] })
      .withClass('fighter', ['str', 'dex'])
      .build();

    service = new CharacterService(new InMemoryCharacterRepository(), fixedContent(pack), clock);
  });

  test('a boost pick is the only way to change a modifier: it lands in the slot, and its class slot opens with the class', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });
    const fighter = ChoiceValue.parse(contentId(PackId.parse('player-core'), EntrySlug.parse('class:fighter')));

    const { character: withClass } = await service.patch(
      amiri,
      created.id,
      firstVersion({ field: CharacterPatchField.SelectSlot, slot: SlotKey.parse('class'), selection: fighter }),
    );

    const keyAttribute = SlotKey.parse('boost:1:class:0');

    const { character: patched } = await service.patch(amiri, created.id, {
      expectedVersion: withClass.version,
      patch: { field: CharacterPatchField.SelectSlot, slot: keyAttribute, selection: ChoiceValue.parse('dex') },
    });

    expect(patched.document.build.choices[keyAttribute]).toBe(ChoiceValue.parse('dex'));
  });

  test('refuses a boost to an attribute its boost does not allow', async () => {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });

    const edit = firstVersion({
      field: CharacterPatchField.SelectSlot,
      slot: SlotKey.parse('boost:1:ancestry:0'),
      selection: ChoiceValue.parse('luck'),
    });

    const error = await rejection(service.patch(amiri, created.id, edit));
    // SAFETY: the call under test rejects with a ValidationError for this patch.
    // The rejection() helper returns the thrown value as unknown.
    expect((error as ValidationError).issues).toStrictEqual([
      { path: ['patch', 'selection'], message: { key: 'character.validation.selectionNotOffered' } },
    ]);
  });
});

/** A saved character and the version an edit to it expects. */
interface Saved {
  readonly id: CharacterId;
  readonly version: Version;
}

const prerequisites = (text: string): Array<JsonObject> => [{ type: 'paragraph', content: [{ type: 'text', text }] }];

describe('CharacterService selectSlot on feat slots', () => {
  const builder = new ContentPackBuilder().withId('player-core');
  const featId = (name: string): ChoiceValue => ChoiceValue.parse(builder.idOf(ContentKind.Feat, name));
  const fighter = ChoiceValue.parse(builder.idOf(ContentKind.Class, 'fighter'));
  /** The fighter's 1st-level class feat slot: its `ChoiceSet`, the class's first rule. */
  const classFeat = SlotKey.parse(`${fighter}:0`);
  let service: CharacterService;

  const flag = 'class-feat-1';

  // Skill ranks read false when absent, as the core rules classify them.
  const pack = builder
    .withNamespace('skill', NamespaceKind.Known)
    .withAncestry('human')
    .withClass('fighter', ['str'], {
      rules: [
        {
          key: 'ChoiceSet',
          flag,
          prompt: 'Fighter feat',
          choices: {
            kind: 'feat',
            filter: { nodes: ['item:trait:fighter', { lte: ['item:level', 'self:level'] }], roots: [0, 1] },
          },
        },
        { key: 'GrantItem', item: { choice: flag } },
      ],
    })
    .withFeat('sudden-charge', {
      traits: ['fighter'],
      data: {
        prerequisites: prerequisites('expert in Athletics'),
        prerequisitePredicate: { nodes: [{ gte: ['skill:athletics:rank', 2] }], roots: [0] },
      },
    })
    .withFeat('reactive-shield', {
      traits: ['fighter'],
      data: { prerequisites: prerequisites('an animal companion') },
    })
    .build();

  beforeEach(() => {
    service = new CharacterService(new InMemoryCharacterRepository(), fixedContent(pack), clock);
  });

  /** Kyra as a fighter, at the version after the class pick. */
  async function kyraTheFighter(): Promise<Saved> {
    const created = await service.create(amiri, { name: kyra, ancestry: humanAncestryId });

    const edit = firstVersion({
      field: CharacterPatchField.SelectSlot,
      slot: SlotKey.parse('class'),
      selection: fighter,
    });

    const { character } = await service.patch(amiri, created.id, edit);

    return { id: created.id, version: character.version };
  }

  test('refuses a feat whose prerequisites are not met at the slot level, with the reason', async () => {
    const { id, version } = await kyraTheFighter();

    const edit = {
      expectedVersion: version,
      patch: { field: CharacterPatchField.SelectSlot, slot: classFeat, selection: featId('sudden-charge') },
    } as const;

    const error = await rejection(service.patch(amiri, id, edit));
    expect(error).toBeInstanceOf(ValidationError);
    // SAFETY: the call under test rejects with a ValidationError for this patch.
    // The rejection() helper returns the thrown value as unknown.
    expect((error as ValidationError).issues).toStrictEqual([
      { path: ['patch', 'selection'], message: { key: 'character.validation.prerequisitesNotMet' } },
    ]);
  });

  test('takes a feat whose prerequisites can not be checked: unknown is never refused', async () => {
    const { id, version } = await kyraTheFighter();
    const selection = featId('reactive-shield');

    const edit = {
      expectedVersion: version,
      patch: { field: CharacterPatchField.SelectSlot, slot: classFeat, selection },
    } as const;

    const { character } = await service.patch(amiri, id, edit);
    expect(character.document.build.choices[classFeat]).toBe(selection);
  });
});
