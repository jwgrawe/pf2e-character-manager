/**
 * The optional rules of a campaign profile, end to end through the desktop engine: a generated level-5 hobgoblin
 * barbarian (seed 1234) worked out under profiles with each rule on, with the numbers and slots asserted.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import type { BuildView, SheetResult } from './desktop-engine';
import { NO_OPTIONAL_RULES, newProfile, OPTIONAL_RULE_IDS } from './profile';
import type { CampaignProfile, OptionalRuleId } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 120_000;
const LEVEL = 5;
const STANDARD = newProfile('default', 'Default', DEFAULT_BOOKS);

function withRule(rule: OptionalRuleId): CampaignProfile {
  return { ...STANDARD, id: rule, name: rule, rules: { ...NO_OPTIONAL_RULES, [rule]: true } };
}

const engine = new DesktopEngine(catalogFetcher);
let id = '';
let standard: SheetResult;

async function under(profile: string): Promise<{ sheet: SheetResult; build: BuildView }> {
  await engine.setProfile(id, profile);

  return { sheet: await engine.sheet(id), build: await engine.build(id) };
}

function stat(sheet: SheetResult, key: string): number | undefined {
  const { view } = sheet;
  const all = [view.hp, view.ac, view.perception, ...view.saves, ...view.skills, ...view.attributes, ...view.strikes.map((strike) => strike.attack)];

  return all.find((each) => each.key === key)?.total;
}

/** The levels a slot labelled `label` opens at. */
function levelsOf(build: BuildView, label: string): Array<number> {
  return build.slots.filter((slot) => slot.label === label).map((slot) => slot.level);
}

beforeAll(async () => {
  await engine.configure({ profiles: [STANDARD, ...OPTIONAL_RULE_IDS.map(withRule)], defaultProfile: 'default', homebrew: [] });
  const created = await engine.generate({ seed: 1234, role: 'melee' });
  id = created.summary.id;

  expect(created.summary.className).toBe('Barbarian');
  expect(created.summary.ancestry).toBe('Hobgoblin');

  await engine.edit(id, { field: 'level', value: LEVEL } as never);
  standard = await engine.sheet(id);
}, TIMEOUT);

describe('optional rules of a profile', () => {
  test('the standard rules: the numbers every variant is compared with', () => {
    const wis = stat(standard, 'attribute:wis') ?? Number.NaN;
    const dex = stat(standard, 'attribute:dex') ?? Number.NaN;

    expect([wis, dex]).toEqual([1, 2]);
    // Expert Perception: Wisdom + level + 4.
    expect(stat(standard, 'perception')).toBe(wis + LEVEL + 4);
    expect(stat(standard, 'ac')).toBe(22);
    expect(standard.view.saves.map((save) => save.total)).toEqual([10, 9, 10]);
    // Untrained Stealth is Dexterity alone.
    expect(stat(standard, 'skill:stealth')).toBe(dex);
    expect(standard.view.strikes.map((strike) => [strike.name, strike.attack.total, strike.damageText])).toEqual([
      ['Flail', 12, '1d6+3 bludgeoning'],
      ['Hobgoblin', 12, '1d4+3 bludgeoning'],
    ]);
    expect(standard.profile.rules).toEqual([]);
  });

  test(
    'Proficiency Without Level: the level leaves every proficiency bonus, and untrained is −2',
    async () => {
      const { sheet } = await under('proficiency-without-level');
      const wis = stat(sheet, 'attribute:wis') ?? Number.NaN;

      expect(stat(sheet, 'perception')).toBe(wis + 4);
      expect(stat(sheet, 'ac')).toBe(22 - LEVEL);
      expect(sheet.view.saves.map((save) => save.total)).toEqual([10 - LEVEL, 9 - LEVEL, 10 - LEVEL]);
      expect(stat(sheet, 'skill:stealth')).toBe(2 - 2);
      expect(sheet.view.perception.base.map((term) => [term.label, term.value])).toEqual([
        ['Wisdom', 1],
        ['Proficiency (expert)', 4],
      ]);
      expect(sheet.profile.rules).toEqual(['Proficiency Without Level']);
    },
    TIMEOUT,
  );

  test(
    'Automatic Bonus Progression: potency and striking by level replace the weapon’s runes',
    async () => {
      await engine.setProfile(id, 'default');
      const flail = standard.inventory.items.find((item) => item.name === 'Flail');
      expect(flail).toBeDefined();
      await engine.edit(id, { field: 'etchRune', id: flail?.id, rune: { type: 'fundamental', rune: 'potency', grade: 2 } } as never);
      const runed = await engine.sheet(id);

      // A +2 weapon potency rune: +2 item to the flail's attack, nothing to the Hobgoblin's unarmed attack.
      expect(runed.view.strikes.map((strike) => strike.attack.total)).toEqual([14, 12]);

      const { sheet } = await under('automatic-bonus-progression');
      const flailStrike = sheet.view.strikes.find((strike) => strike.name === 'Flail');

      // At 5th level: +1 potency to attacks (from 2nd) and AC (from 5th), two weapon dice (from 4th); the rune's +2 is
      // overridden to nothing; Perception (7th) and saves (8th) are unchanged.
      expect(sheet.view.strikes.map((strike) => [strike.name, strike.attack.total, strike.damageText])).toEqual([
        ['Flail', 13, '2d6+3 bludgeoning'],
        ['Hobgoblin', 13, '2d4+3 bludgeoning'],
      ]);
      expect(flailStrike?.attack.lines.filter((line) => line.status === 'applied').map((line) => [line.label, line.type, line.value])).toEqual([
        ['Automatic Bonus Progression', 'potency', 1],
      ]);
      expect(stat(sheet, 'ac')).toBe(23);
      expect(stat(sheet, 'perception')).toBe(stat(standard, 'perception'));
      expect(sheet.view.saves.map((save) => save.total)).toEqual([10, 9, 10]);

      // Skill potency is a pick of its own from 3rd level.
      const { build } = await under('automatic-bonus-progression');
      expect(build.slots.filter((slot) => slot.key.startsWith('177bfa5d-9553-593c-9264-f4fddf67ca0c:')).map((slot) => slot.level)).toEqual([3, 6, 13, 15, 17, 20]);

      await engine.edit(id, { field: 'eraseRune', id: flail?.id, rune: { type: 'fundamental', rune: 'potency' } } as never);
    },
    TIMEOUT,
  );

  test(
    'Free Archetype: an archetype feat slot at 2nd level and every even level, offering dedications',
    async () => {
      const { build } = await under('free-archetype');

      expect(levelsOf(build, 'Free archetype feat')).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
      expect(build.profile.rules).toEqual(['Free Archetype']);

      const slot = build.slots.find((each) => each.label === 'Free archetype feat' && each.level === 2);
      const options = await engine.options(id, slot?.key ?? '');
      const offered = options.filter((option) => option.available).map((option) => option.label);
      expect(offered).toContain('Fighter Dedication');
      expect(offered.every((label) => !label.startsWith('Sudden Charge'))).toBe(true);

      // The level-2 timeline shows the extra choice beside the class and skill feats.
      expect(build.timeline[1]?.chips.map((chip) => chip.label)).toContain('Free archetype feat');
    },
    TIMEOUT,
  );

  test(
    'Ancestry Paragon: an extra ancestry feat at 1st level and every even level',
    async () => {
      const { build } = await under('ancestry-paragon');

      expect(levelsOf(build, 'Ancestry paragon feat')).toEqual([1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
    },
    TIMEOUT,
  );

  test(
    'Gradual Attribute Boosts: one free boost a level instead of four at 5th, 10th, 15th and 20th',
    async () => {
      const standardBuild = await under('default');
      const freeAt = (build: BuildView): Array<number> => build.slots.filter((slot) => slot.label === 'Free boost' && slot.level > 1).map((slot) => slot.level);

      expect(freeAt(standardBuild.build)).toEqual([5, 5, 5, 5, 10, 10, 10, 10, 15, 15, 15, 15, 20, 20, 20, 20]);

      const { build } = await under('gradual-attribute-boosts');
      expect(freeAt(build)).toEqual([2, 3, 4, 5, 7, 8, 9, 10, 12, 13, 14, 15, 17, 18, 19, 20]);
    },
    TIMEOUT,
  );

  test(
    'Dual Class: a second class slot; a fighter second class makes Reflex expert',
    async () => {
      const { sheet: before, build } = await under('dual-class');

      expect(build.slots.find((slot) => slot.key === 'second-class')?.status).toBe('open');

      const fighter = (await engine.options(id, 'second-class')).find((option) => option.label === 'Fighter');
      await engine.edit(id, { field: 'selectSlot', slot: 'second-class', selection: fighter?.value } as never);
      const after = await engine.sheet(id);

      expect(before.view.saves.map((save) => save.total)).toEqual([10, 9, 10]);
      expect(after.view.saves.map((save) => save.total)).toEqual([10, 11, 10]);
      expect(after.view.issues).toEqual([]);
      expect((await engine.build(id)).slots.filter((slot) => slot.level === 1 && slot.label === 'Fighter feat')).toHaveLength(1);

      // Back under the standard rules the second class's pick is kept for a slot the character no longer has.
      const { build: back, sheet } = await under('default');
      expect(back.hidden.map((slot) => slot.key)).toContain('second-class');
      expect(sheet.view.saves.map((save) => save.total)).toEqual([10, 9, 10]);
    },
    TIMEOUT,
  );
});
