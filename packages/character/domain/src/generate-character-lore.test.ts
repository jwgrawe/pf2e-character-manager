import { describe, expect, test } from 'bun:test';

import { fixedClock } from '@pioneer/shared/kernel';

import { CharacterLevel } from './character-fields';
import { SlotStatus, SlotSubjectKind } from './character-slot';
import { characterSlots } from './character-slot-status';
import { generateCharacter } from './generate-character';
import { officialRegistry } from './golden/golden-registry';
import { Seed } from './pick-source';
import { slotContent } from './slot-offer';
import { CharacterBuilder } from './testing';

const registry = await officialRegistry(['core-rules', 'player-core']);
const content = slotContent(registry);
const now = fixedClock('2026-01-01T00:00:00Z').now();
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const SLOW = 90_000;

const isLore = (selector: string): boolean => selector === 'skill:lore' || selector.startsWith('skill:lore:');

/** The skills each skill slot of a level 1 character generated from `seed` trained, by selector. */
function trainedSkills(seed: number): ReadonlyArray<string> {
  const { character } = generateCharacter({
    start: new CharacterBuilder().build(),
    seed: Seed.parse(seed),
    level: CharacterLevel.parse(1),
    content,
    now,
  });

  return characterSlots(character.document, content).flatMap((slot) =>
    slot.status === SlotStatus.Filled && slot.subject.kind === SlotSubjectKind.Skill
      ? [String(content.skills.skill(slot.selection)?.selector ?? slot.selection)]
      : [],
  );
}

describe('a generated character’s skills, from the real packs', () => {
  test(
    'are skills, not Lores, while a skill is left to train: the packs’ hundred Lores are tried last',
    () => {
      for (const seed of SEEDS) {
        const trained = trainedSkills(seed);

        expect(trained.length).toBeGreaterThan(0);
        expect(trained.filter(isLore)).toEqual([]);
      }
    },
    SLOW,
  );
});
