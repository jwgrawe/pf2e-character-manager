/**
 * The feat slots a fresh character of every Player Core and Player Core 2 class gets at 1st, 2nd and 3rd level, through
 * the desktop engine with the shipped packs, so a missing slot (a class feat at 1st level) can't hide again. Player
 * Core: a fighter, ranger and rogue take a class feat at 1st level and every even level, a skill feat at 2nd and every
 * even level (a rogue at every level), a general feat at 3rd and every 4 levels, and an ancestry feat at 1st, 5th…;
 * the spellcasters (bard, cleric, druid, witch, wizard) take their first class feat at 2nd. Player Core 2: the
 * alchemist, barbarian, champion, investigator, monk and swashbuckler take a class feat at 1st; the oracle and the
 * sorcerer at 2nd; an investigator and a swashbuckler also take skill feats at 3rd.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import { newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 180_000;

const engine = new DesktopEngine(catalogFetcher);

/** The feat slot rows each class has at levels 1, 2 and 3, by row name: `class` stands for "<Class> feat". */
const EXPECTED: Readonly<Record<string, readonly [ReadonlyArray<string>, ReadonlyArray<string>, ReadonlyArray<string>]>> = {
  Alchemist: [['class', 'Human feat'], ['class', 'Skill feat'], ['General feat']],
  Barbarian: [['class', 'Human feat'], ['class', 'Skill feat'], ['General feat']],
  Bard: [['Human feat'], ['class', 'Skill feat'], ['General feat']],
  Champion: [['class', 'Human feat'], ['class', 'Skill feat'], ['General feat']],
  Cleric: [['Human feat'], ['class', 'Skill feat'], ['General feat']],
  // Voice of Nature: Animal Empathy or Plant Empathy, one druid feat.
  Druid: [['Human feat', 'Select a druid feat.'], ['class', 'Skill feat'], ['General feat']],
  Fighter: [['class', 'Human feat'], ['class', 'Skill feat'], ['General feat']],
  Investigator: [['class', 'Human feat'], ['class', 'Skill feat'], ['General feat', 'Skill feat']],
  Monk: [['class', 'Human feat'], ['class', 'Skill feat'], ['General feat']],
  Oracle: [['Human feat'], ['class', 'Skill feat'], ['General feat']],
  Ranger: [['class', 'Human feat'], ['class', 'Skill feat'], ['General feat']],
  Rogue: [['class', 'Human feat', 'Skill feat'], ['class', 'Skill feat'], ['General feat', 'Skill feat']],
  Sorcerer: [['Human feat'], ['class', 'Skill feat'], ['General feat']],
  Swashbuckler: [['class', 'Human feat'], ['class', 'Skill feat'], ['General feat', 'Skill feat']],
  Witch: [['Human feat'], ['class', 'Skill feat'], ['General feat']],
  Wizard: [['Human feat'], ['class', 'Skill feat'], ['General feat']],
};

let id = '';

beforeAll(async () => {
  await engine.configure({ profiles: [newProfile('default', 'Default', [...DEFAULT_BOOKS])], homebrew: [] });
  id = (await engine.createDraft('Sweep', 'default')).summary.id;
  const human = (await engine.options(id, 'ancestry')).find((option) => option.label === 'Human');
  await engine.edit(id, { field: 'selectSlot', slot: 'ancestry', selection: human?.value } as never);
}, TIMEOUT);

describe('feat slots of a fresh human of every Player Core and Player Core 2 class', () => {
  test(
    'every class the default books offer is in the table',
    async () => {
      const classes = (await engine.options(id, 'class')).map((option) => option.label).toSorted();

      expect(classes).toEqual(Object.keys(EXPECTED).toSorted());
    },
    TIMEOUT,
  );

  test.each(Object.entries(EXPECTED))(
    '%s',
    async (name, levels) => {
      const option = (await engine.options(id, 'class')).find((each) => each.label === name);
      await engine.edit(id, { field: 'selectSlot', slot: 'class', selection: option?.value } as never);
      const build = await engine.build(id);
      const rows = (level: number): Array<string> =>
        build.slots
          .filter((slot) => slot.level === level && slot.category === 'feats')
          .map((slot) => (slot.label === `${name} feat` ? 'class' : slot.label))
          .toSorted();

      expect([rows(1), rows(2), rows(3)]).toEqual(levels.map((each) => [...each].toSorted()));
      // A 1st-level class feat is required and open on a fresh character, and planned above its level.
      const classFeats = build.slots.filter((slot) => slot.category === 'feats' && slot.label === `${name} feat` && slot.level <= 2);
      expect(classFeats.every((slot) => slot.required && slot.status === (slot.level === 1 ? 'open' : 'planned'))).toBe(true);
    },
    TIMEOUT,
  );
});
