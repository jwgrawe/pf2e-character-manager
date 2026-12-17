import { describe, expect, test } from 'bun:test';

import { ChoiceValue, ContentRegistry } from '@pioneer/rules/rule-elements';
import {
  CompanionKind,
  companionRollOption,
  CompanionTier,
  companionTierRollOption,
  ContentId,
  contentId,
  EntrySlug,
  Level,
  PackId,
  SlotKey,
} from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import { resolveSlotsAt, slotContent, slotContextOf, withCompanions } from './slot-offer';
import { CharacterBuilder, playerCoreClasses, skillFixtures } from './testing';

const registry = new ContentRegistry();

registry.register(playerCoreClasses());

registry.register(skillFixtures());

const content = { ...slotContent(registry), namespaces: CORE_NAMESPACES };
const { document } = new CharacterBuilder().build();
const FAMILIAR = companionRollOption(CompanionKind.Familiar);
const ANIMAL_COMPANION = companionRollOption(CompanionKind.AnimalCompanion);

const optionsWith = (kinds: ReadonlyArray<CompanionKind>): ReadonlyArray<string> =>
  resolveSlotsAt(Level.parse(1), slotContextOf(document, withCompanions(content, kinds))).rollOptions.map(String);

const MATURE_SLUG = EntrySlug.parse('feat:mature-animal-companion-druid');
const MATURE_ID = contentId(PackId.parse('player-core'), MATURE_SLUG);
const MATURE_FEAT = ChoiceValue.parse(ContentId.parse(MATURE_ID));
const MATURE = companionTierRollOption(CompanionKind.AnimalCompanion, CompanionTier.Mature);
const MATURE_PICKS = new Map([[SlotKey.parse('feat:companion'), MATURE_FEAT]]);

/** The options with the upgrade feat picked and `kinds` live. */
function optionsWithMatureFeat(kinds: ReadonlyArray<CompanionKind>): ReadonlyArray<string> {
  const context = slotContextOf(document, withCompanions(content, kinds), MATURE_PICKS);

  return resolveSlotsAt(Level.parse(1), context).rollOptions.map(String);
}

describe('slot reads with companions', () => {
  test('set the tier a picked upgrade feat gives a live animal companion', () => {
    expect(optionsWithMatureFeat([CompanionKind.AnimalCompanion])).toContain(MATURE);
    expect(optionsWithMatureFeat([])).not.toContain(MATURE);
    expect(optionsWith([CompanionKind.AnimalCompanion])).not.toContain(MATURE);
  });

  test('set the option of each live companion kind the engine reads', () => {
    expect(optionsWith([CompanionKind.Familiar])).toContain(FAMILIAR);
  });

  test('set the animal companion option the prerequisite "an animal companion" reads', () => {
    expect(optionsWith([CompanionKind.AnimalCompanion])).toContain(ANIMAL_COMPANION);
    expect(optionsWith([CompanionKind.Familiar])).not.toContain(ANIMAL_COMPANION);
  });

  test('set no companion option without one', () => {
    expect(optionsWith([])).not.toContain(FAMILIAR);
  });
});
