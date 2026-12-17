/**
 * Campaign profiles, free text and manual adjustments through the desktop engine: the impact check of a profile edit,
 * moving characters, legacy content, a profile the library lacks, notes kept in the file, and labelled adjustments
 * with the stacking rules.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import { NO_OPTIONAL_RULES, newProfile } from './profile';
import type { CampaignProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 180_000;
const DEFAULT = newProfile('default', 'Default', DEFAULT_BOOKS);
const OTHER = newProfile('other', 'Other table', DEFAULT_BOOKS);
const LEGACY = newProfile('legacy', 'Legacy table', [...DEFAULT_BOOKS, 'advanced-players-guide']);

const engine = new DesktopEngine(catalogFetcher);
const party: Array<string> = [];

function rules(profile: CampaignProfile, on: Partial<CampaignProfile['rules']>): CampaignProfile {
  return { ...profile, rules: { ...NO_OPTIONAL_RULES, ...on } };
}

beforeAll(async () => {
  await engine.configure({ profiles: [DEFAULT, OTHER, LEGACY], defaultProfile: 'default', homebrew: [] });

  // A party of four in the default profile, at levels 1, 3, 5 and 7, and one at another table.
  for (const [seed, level] of [
    [1234, 5],
    [7, 1],
    [42, 3],
    [99, 7],
  ] as const) {
    const created = await engine.generate({ seed, role: seed === 7 ? 'spellcaster' : 'melee' });
    party.push(created.summary.id);
    await engine.edit(created.summary.id, { field: 'level', value: level } as never);
  }

  await engine.generate({ seed: 5 }, 'other');
}, TIMEOUT);

describe('the impact check of a profile edit', () => {
  test(
    'Proficiency Without Level: every character, its headline numbers before and after',
    async () => {
      const impact = await engine.profileImpact(rules(DEFAULT, { 'proficiency-without-level': true }));

      expect(impact.characters.map((character) => character.id)).toEqual(party);

      for (const character of impact.characters) {
        const ac = character.numbers.find((change) => change.key === 'ac');
        expect((ac?.before ?? 0) - (ac?.after ?? 0)).toBe(character.level);
        expect(character.broken).toEqual([]);
        expect(character.unchanged).toBe(false);
      }

      const again = await engine.profileImpact(rules(DEFAULT, { 'proficiency-without-level': true }));
      if (process.env['TIMINGS'] !== undefined) console.log(`impact check, ${impact.characters.length} characters: ${Math.round(impact.ms)} ms cold, ${Math.round(again.ms)} ms warm`);
    },
    TIMEOUT,
  );

  test(
    'Free Archetype: new open slots, no number changes, nothing broken; nothing was changed',
    async () => {
      const before = await engine.sheet(party[0] ?? '');
      const impact = await engine.profileImpact(rules(DEFAULT, { 'free-archetype': true }));
      const barbarian = impact.characters.find((character) => character.id === party[0]);

      expect(barbarian?.gained).toEqual(['Level 2: Free archetype feat', 'Level 4: Free archetype feat']);
      expect(barbarian?.numbers).toEqual([]);
      expect(barbarian?.broken).toEqual([]);
      expect(impact.characters.find((character) => character.level === 1)?.unchanged).toBe(true);
      expect((await engine.sheet(party[0] ?? '')).view).toEqual(before.view);
    },
    TIMEOUT,
  );

  test(
    'taking a book away: the picks from it need re-selection, and are named',
    async () => {
      const impact = await engine.profileImpact({ ...DEFAULT, books: ['player-core', 'gm-core'] });
      const barbarian = impact.characters.find((character) => character.id === party[0]);

      expect(barbarian?.broken).toContain(`Level 1: Ancestry (Hobgoblin) — From Player Core 2, which the profile "Default" doesn't allow`);
      expect(barbarian?.issues.some((issue) => issue.startsWith(`Hobgoblin comes from Player Core 2`))).toBe(true);
    },
    TIMEOUT,
  );

  test(
    'unchanged rules change nothing',
    async () => {
      const impact = await engine.profileImpact({ ...DEFAULT, name: 'Renamed', notes: 'House rules' });

      expect(impact.characters.every((character) => character.unchanged)).toBe(true);
    },
    TIMEOUT,
  );

  test(
    'moving a character to another profile: its impact first, then the move, kept in the file',
    async () => {
      const id = party[1] ?? '';
      const impact = await engine.moveImpact(id, 'other');
      expect(impact.characters).toHaveLength(1);
      expect(impact.characters[0]?.unchanged).toBe(true);

      const moved = await engine.setProfile(id, 'other');
      expect(moved.summary.profile).toBe('other');
      expect(JSON.parse(moved.text).manager.profile).toBe('other');
      expect((await engine.profileImpact(DEFAULT)).characters.map((character) => character.id)).not.toContain(id);

      await engine.setProfile(id, 'default');
    },
    TIMEOUT,
  );
});

describe('profiles and content', () => {
  test(
    'legacy books offer their entries only while the profile allows legacy content',
    async () => {
      const draft = await engine.createDraft('Old Timer', 'legacy');
      const id = draft.summary.id;
      const without = (await engine.options(id, 'background')).map((option) => option.value);

      await engine.setProfiles([DEFAULT, OTHER, { ...LEGACY, legacyContent: true }], 'default');
      const withLegacy = await engine.options(id, 'background');
      const added = withLegacy.filter((option) => !without.includes(option.value));

      expect(added.length).toBeGreaterThan(0);
      expect(new Set(added.map((option) => option.source))).toEqual(new Set(["Advanced Player's Guide"]));
      await engine.setProfiles([DEFAULT, OTHER, LEGACY], 'default');
      await engine.discard(id);
    },
    TIMEOUT,
  );

  test(
    'a file naming a profile the library lacks is reported and worked out under the default one',
    async () => {
      const text = JSON.parse(await engine.fileText(party[1] ?? ''));
      const { characters, issues } = await engine.hydrate([{ fileName: 'stray.json', text: JSON.stringify({ ...text, manager: { ...text.manager, profile: 'gone' } }) }]);
      const id = characters[0]?.summary.id ?? '';

      expect(issues).toEqual([]);
      expect(characters[0]?.summary.profile).toBe('gone');
      const sheet = await engine.sheet(id);
      expect(sheet.profile.id).toBe('default');
      expect(sheet.profile.issues).toEqual([`The file names the profile "gone", which this library doesn't have; the default profile is used until it is moved to one`]);

      await engine.setProfile(id, 'default');
      expect((await engine.sheet(id)).profile.issues).toEqual([]);
      await engine.discard(id);
    },
    TIMEOUT,
  );

  test(
    'an imported file from another library goes to the default profile, or the one asked for, and says so',
    async () => {
      const text = JSON.stringify({ ...JSON.parse(await engine.fileText(party[1] ?? '')), manager: { ...JSON.parse(await engine.fileText(party[1] ?? '')).manager, profile: 'their-campaign' } });
      const stray = await engine.importFile(text);

      expect(stray.summary.profile).toBe('default');
      expect(stray.warnings).toContain(`The file's campaign profile "their-campaign" isn't in this library, so the character was put in "Default"`);
      expect(JSON.parse(stray.text).manager.profile).toBe('default');
      expect((await engine.sheet(stray.summary.id)).profile.issues).toEqual([]);

      const asked = await engine.importFile(text, 'other');
      expect(asked.summary.profile).toBe('other');
      expect(asked.warnings.some((warning) => warning.includes('their-campaign'))).toBe(false);

      await engine.discard(stray.summary.id);
      await engine.discard(asked.summary.id);
    },
    TIMEOUT,
  );

  test(
    'a file written before profiles reads into the default profile, and keeps its text after a save',
    async () => {
      const text = JSON.parse(await engine.fileText(party[1] ?? ''));
      const { manager: _manager, ...old } = text;
      const { characters } = await engine.hydrate([{ fileName: 'old.json', text: JSON.stringify(old) }]);
      const id = characters[0]?.summary.id ?? '';

      expect(characters[0]?.summary.profile).toBe('default');
      expect((await engine.extras(id)).notes.map((section) => section.title)).toEqual(['Backstory', 'Appearance', 'Personality', 'Allies and contacts', 'Session notes']);
      expect(JSON.parse(await engine.fileText(id)).manager).toMatchObject({ schemaVersion: 2, profile: 'default' });
      await engine.discard(id);
    },
    TIMEOUT,
  );
});

describe('free text', () => {
  test(
    'notes, entry notes and custom entries are kept in the file and read back',
    async () => {
      const id = party[2] ?? '';
      const extras = await engine.extras(id);
      await engine.setNotes(id, [...extras.notes.map((section) => (section.id === 'backstory' ? { ...section, text: 'Raised by wolves.\nLater, by accountants.' } : section)), { id: 'rivals', title: 'Rivals', text: 'Baron Vex' }]);
      await engine.setCustomEntries(id, [
        { id: 'lucky-coin', kind: 'item', name: 'Lucky coin', text: 'Grandmother’s coin.', traits: ['trinket'] },
        { id: 'war-cry', kind: 'action', name: 'War cry', text: 'Shout.', traits: ['auditory'], actions: '1' },
      ]);
      const build = await engine.build(id);
      const feat = build.slots.find((slot) => slot.status === 'filled' && slot.group === 'feats');
      await engine.setEntryNote(id, `slot:${feat?.key ?? ''}`, 'Retrain at 6th');
      await engine.setEntryNote(id, 'custom:lucky-coin', 'Never spend it');
      const saved = await engine.setEntryNote(id, 'custom:war-cry', 'Once per scene (GM)');

      const { characters } = await engine.hydrate([{ fileName: 'copy.json', text: saved.text }]);
      const copy = await engine.extras(characters[0]?.summary.id ?? '');
      expect(copy.notes.find((section) => section.id === 'backstory')?.text).toBe('Raised by wolves.\nLater, by accountants.');
      expect(copy.notes.at(-1)).toEqual({ id: 'rivals', title: 'Rivals', text: 'Baron Vex' });
      expect(copy.customEntries.map((entry) => entry.name)).toEqual(['Lucky coin', 'War cry']);
      expect(copy.entryNotes).toEqual({ [`slot:${feat?.key ?? ''}`]: 'Retrain at 6th', 'custom:lucky-coin': 'Never spend it', 'custom:war-cry': 'Once per scene (GM)' });
      expect((await engine.build(id)).entryNotes).toEqual({ [`slot:${feat?.key ?? ''}`]: 'Retrain at 6th' });

      // Removing a custom entry drops its note; an empty note removes it.
      await engine.setCustomEntries(id, copy.customEntries.filter((entry) => entry.id !== 'war-cry'));
      await engine.setEntryNote(id, 'custom:lucky-coin', '  ');
      expect(Object.keys((await engine.extras(id)).entryNotes)).toEqual([`slot:${feat?.key ?? ''}`]);

      await expect(engine.setEntryNote(id, 'no-colon', 'x')).rejects.toThrow('Not a note target');
      await expect(engine.setNotes(id, [{ id: 'a', title: 'A', text: '' }, { id: 'a', title: 'B', text: '' }])).rejects.toThrow('same id');
      await expect(engine.setCustomEntries(id, [{ id: 'x', kind: 'item', name: ' ', text: '', traits: [] }])).rejects.toThrow('needs a name');
      await engine.discard(characters[0]?.summary.id ?? '');
    },
    TIMEOUT,
  );
});

describe('labelled manual adjustments', () => {
  test(
    'are typed modifiers that follow the stacking rules, show as "Manual: <label>", and switch off',
    async () => {
      const id = party[0] ?? '';
      const stealth = async (): Promise<{ total: number | undefined; lines: ReadonlyArray<readonly [string, string, number | undefined, string]> }> => {
        const sheet = await engine.sheet(id);
        const view = sheet.view.skills.find((skill) => skill.key === 'skill:stealth');

        return { total: view?.total, lines: (view?.lines ?? []).map((line) => [line.label, line.type, line.value, line.status] as const) };
      };
      const base = (await stealth()).total ?? Number.NaN;

      await engine.addAdjustment(id, { label: 'GM ruling', target: 'skill:stealth', value: 1, type: 'circumstance', note: 'Dark night' });
      await engine.addAdjustment(id, { label: 'Cloak of shadows', target: 'skill:stealth', value: 2, type: 'circumstance' });
      await engine.addAdjustment(id, { label: 'Blessing', target: 'skill-check', value: 1, type: 'status' });

      // Two circumstance bonuses: only the larger counts; the status bonus adds.
      expect(await stealth()).toEqual({
        total: base + 3,
        lines: [
          ['Manual: GM ruling', 'circumstance', 1, 'suppressed'],
          ['Manual: Cloak of shadows', 'circumstance', 2, 'applied'],
          ['Manual: Blessing', 'status', 1, 'applied'],
        ],
      });

      const sheet = await engine.sheet(id);
      expect(sheet.adjustments.map((each) => [each.label, each.note, each.enabled, each.lines[0]?.targetLabel])).toEqual([
        ['GM ruling', 'Dark night', true, 'Stealth'],
        ['Cloak of shadows', 'Cloak of shadows', true, 'Stealth'],
        ['Blessing', 'Blessing', true, 'All skill checks'],
      ]);

      const cloak = sheet.adjustments[1]?.id ?? '';
      await engine.toggleAdjustment(id, cloak, false);
      expect((await stealth()).total).toBe(base + 2);
      await engine.toggleAdjustment(id, cloak, true);
      expect((await stealth()).total).toBe(base + 3);

      for (const each of sheet.adjustments) {
        await engine.removeAdjustment(id, each.id);
      }

      expect((await stealth()).total).toBe(base);
      expect((await engine.sheet(id)).adjustments).toEqual([]);
    },
    TIMEOUT,
  );

  test(
    'a curse on maximum Hit Points lowers them; unknown targets and bad values are refused or reported',
    async () => {
      const id = party[0] ?? '';
      const before = (await engine.sheet(id)).view.hp.total ?? Number.NaN;
      await engine.addAdjustment(id, { label: 'Curse', target: 'hp:max', value: -2, type: 'untyped' });
      const after = await engine.sheet(id);

      expect(after.view.hp.total).toBe(before - 2);
      expect(after.view.hp.lines.map((line) => [line.label, line.value])).toContainEqual(['Manual: Curse', -2]);

      await expect(engine.addAdjustment(id, { label: 'X', target: 'skill:basket-weaving', value: 1, type: 'status' })).rejects.toThrow('not a statistic this character has');
      await expect(engine.addAdjustment(id, { label: 'X', target: 'ac', value: 0, type: 'status' })).rejects.toThrow('whole number');
      await expect(engine.addAdjustment(id, { label: ' ', target: 'ac', value: 1, type: 'status' })).rejects.toThrow('needs a label');

      // One written by another tool with a target this character lacks is a reported problem, never ignored.
      await engine.edit(id, { field: 'addCustomEffect', effect: { name: 'Odd', reason: 'Imported', lines: [{ target: 'skill:basket-weaving', value: 1, type: 'status' }] } } as never);
      const odd = await engine.sheet(id);
      expect(odd.adjustments.find((each) => each.label === 'Odd')?.problem).toBe('targets "skill:basket-weaving", which this character has no statistic for, so it changes nothing');
      expect(odd.view.issues).toContain('Manual adjustment "Odd": targets "skill:basket-weaving", which this character has no statistic for, so it changes nothing');

      for (const each of odd.adjustments) {
        await engine.removeAdjustment(id, each.id);
      }
    },
    TIMEOUT,
  );
});
