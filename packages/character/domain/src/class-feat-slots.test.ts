import { describe, expect, test } from 'bun:test';

import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import { SlotStatus } from './character-slot';
import { characterSlots } from './character-slot-status';
import { featSlots } from './feat-slots';
import { levelTimeline } from './level-timeline';
import { slotContent } from './slot-offer';
import { CharacterBuilder, PLAYER_CORE_CLASSES, playerCoreClasses, playerCoreClassId } from './testing';
import type { PlayerCoreClass } from './testing';

const registry = new ContentRegistry();

registry.register(playerCoreClasses());

const content = { ...slotContent(registry), namespaces: CORE_NAMESPACES };

/**
 * The feat slots each Player Core class opens at 1st and 2nd level, by prompt (Player Core: a fighter, ranger and
 * rogue take a class feat at 1st level and every even level, the spellcasters from 2nd; a rogue takes a skill feat at
 * every level, everyone else from 2nd).
 */
const EXPECTED: Readonly<Record<PlayerCoreClass, readonly [ReadonlyArray<string>, ReadonlyArray<string>]>> = {
  bard: [[], ['Bard feat', 'Skill feat']],
  cleric: [[], ['Cleric feat', 'Skill feat']],
  druid: [[], ['Druid feat', 'Skill feat']],
  fighter: [['Fighter feat'], ['Fighter feat', 'Skill feat']],
  ranger: [['Ranger feat'], ['Ranger feat', 'Skill feat']],
  rogue: [['Rogue feat', 'Skill feat'], ['Rogue feat', 'Skill feat']],
  witch: [[], ['Skill feat', 'Witch feat']],
  wizard: [[], ['Skill feat', 'Wizard feat']],
};

function fresh(name: PlayerCoreClass, level = 1): CharacterBuilder {
  return new CharacterBuilder().named(name).picking('class', playerCoreClassId(name)).atLevel(level);
}

describe('class feat slots of a fresh Player Core character', () => {
  test('the table covers every Player Core class', () => {
    expect(Object.keys(EXPECTED).toSorted()).toEqual([...PLAYER_CORE_CLASSES].toSorted());
  });

  test.each(PLAYER_CORE_CLASSES.map((name) => [name]))('%s: featSlots, characterSlots and the level timeline agree', (name) => {
    const { document } = fresh(name).build();
    const slots = featSlots(document, content);
    const at = (level: number): Array<string> =>
      slots.filter((slot) => slot.level === level).map((slot) => String(slot.prompt)).toSorted();

    expect([at(1), at(2)]).toEqual(EXPECTED[name].map((each) => [...each].toSorted()));

    // The 1st-level ones are open on the character's own sheet of slots, and the 2nd-level ones planned.
    const statuses = characterSlots(document, content);
    for (const slot of slots.filter((each) => each.level <= 2)) {
      const status = statuses.find((each) => each.key === slot.key)?.status;
      expect(status).toBe(slot.level === 1 ? SlotStatus.Open : SlotStatus.Planned);
    }

    // The timeline lists each at the level it opens.
    const timeline = levelTimeline(document, content);
    for (const slot of slots.filter((each) => each.level <= 2)) {
      expect(timeline.find((row) => row.level === slot.level)?.slots.some((each) => each.key === slot.key)).toBe(true);
    }
  });
});
