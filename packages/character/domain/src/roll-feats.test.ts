import { describe, expect, test } from 'bun:test';

import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import { ContentId, ContentKind, Selector, Slug } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import type { CharacterDocument } from './character-document';
import { heldRollFeats } from './roll-feats';
import { slotContent } from './slot-offer';
import { CharacterBuilder, FEAT_SLOT_FIGHTER, FEAT_SLOT_FIXTURES, FEAT_SLOT_KEYS, skillFixtures } from './testing';

const builder = new ContentPackBuilder().withId('roll-feats');

const pack = builder
  .withFeat('consecrate-spell', { traits: ['fighter', 'spellshape'] })
  .withFeat('reach-spell', { traits: ['fighter', 'spellshape'] })
  .withFeat('perfect-finisher', { traits: ['fighter', 'finisher'] })
  .withFeat('power-strike', { traits: ['fighter'] })
  .build();

const registry = new ContentRegistry();

registry.register(skillFixtures());

registry.register(FEAT_SLOT_FIXTURES);

registry.register(pack);

const sources = { registry, slots: { ...slotContent(registry), namespaces: CORE_NAMESPACES } };

const SPELL = Selector.parse('spell-attack:wizard');
const STRIKE = Selector.parse('strike:longsword');
const PERCEPTION = Selector.parse('perception');
const SLOTS = [FEAT_SLOT_KEYS.level1, FEAT_SLOT_KEYS.level2, FEAT_SLOT_KEYS.level4];

const idOf = (feat: string): ContentId => ContentId.parse(builder.idOf(ContentKind.Feat, feat));

/** A level 4 fighter with each feat picked in a slot, in order. */
function holding(...feats: ReadonlyArray<string>): CharacterDocument {
  let character = new CharacterBuilder().picking('class', FEAT_SLOT_FIGHTER).atLevel(4);

  for (const [index, feat] of feats.entries()) {
    character = character.picking(SLOTS[index] ?? FEAT_SLOT_KEYS.level1, idOf(feat));
  }

  return character.build().document;
}

describe('heldRollFeats', () => {
  const document = holding('consecrate-spell', 'perfect-finisher', 'power-strike');

  test('a spell attack offers the spellshapes the character holds, and no finisher', () => {
    const offered = heldRollFeats(document, sources, SPELL);

    expect(offered.castFeats).toStrictEqual([{ slug: Slug.parse('consecrate-spell'), id: idOf('consecrate-spell') }]);
    expect(offered.finishers).toStrictEqual([]);
  });

  test('a Strike offers the finishers the character holds, and no spellshape', () => {
    const offered = heldRollFeats(document, sources, STRIKE);

    expect(offered.finishers).toStrictEqual([{ slug: Slug.parse('perfect-finisher'), id: idOf('perfect-finisher') }]);
    expect(offered.castFeats).toStrictEqual([]);
  });

  test('any other roll offers neither', () => {
    expect(heldRollFeats(document, sources, PERCEPTION)).toStrictEqual({ castFeats: [], finishers: [] });
  });

  test('a character holding none of them is offered none', () => {
    const bare = holding('power-strike');

    expect(heldRollFeats(bare, sources, SPELL).castFeats).toStrictEqual([]);
    expect(heldRollFeats(bare, sources, STRIKE).finishers).toStrictEqual([]);
  });
});
