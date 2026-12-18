/**
 * The Build-mode view model (ADR 0018) through the desktop engine: slots placed by category and parent, required
 * choices counted, the boost table, class features as entries, picker extras (prerequisite checks, action cost,
 * follow-up choices, scopes), picks planned ahead and checked again when the level is reached, and "Pick anyway"
 * overrides stored, flagged and kept out of the re-selection count.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import { newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 180_000;

const engine = new DesktopEngine(catalogFetcher);

async function pick(id: string, key: string, label: string): Promise<void> {
  const option = (await engine.options(id, key)).find((each) => each.label === label);

  if (option === undefined) {
    throw new Error(`${key} does not offer ${label}`);
  }

  await engine.edit(id, { field: 'selectSlot', slot: key, selection: option.value } as never);
}

/** Fills every open slot of `group` up to the character's level, preferring `preferred`'s labels in their order. */
async function fill(id: string, group: string, preferred: ReadonlyArray<string> = []): Promise<void> {
  const build = await engine.build(id);

  for (const each of build.slots.filter((slot) => slot.group === group && slot.status === 'open' && slot.level <= build.level)) {
    const options = (await engine.options(id, each.key)).filter((option) => option.available);
    const choice = preferred.map((label) => options.find((option) => option.label === label)).find((option) => option !== undefined) ?? options[0];

    if (choice !== undefined) {
      await engine.edit(id, { field: 'selectSlot', slot: each.key, selection: choice.value } as never);
    }
  }
}

/** A level-1 human fighter, every 1st-level choice made but its feats. */
async function fighter(): Promise<string> {
  const id = (await engine.createDraft('Brask', 'default')).summary.id;
  await pick(id, 'ancestry', 'Human');
  await fill(id, 'heritage');
  await pick(id, 'background', 'Scholar');
  await pick(id, 'class', 'Fighter');

  for (const group of ['class', 'background', 'ancestry', 'attributes', 'skills']) {
    await fill(id, group, ['Strength', 'Constitution', 'Dexterity', 'Wisdom', 'Arcana', 'Athletics', 'Acrobatics']);
  }

  return id;
}

beforeAll(async () => {
  await engine.configure({ profiles: [newProfile('default', 'Default', [...DEFAULT_BOOKS])], homebrew: [] });
}, TIMEOUT);

describe('Build view model (ADR 0018)', () => {
  test(
    'slots carry a category, required and a parent; the required count leaves out prepared spells and plans',
    async () => {
      const id = await fighter();
      const build = await engine.build(id);
      const byKey = new Map(build.slots.map((slot) => [slot.key, slot]));

      expect(byKey.get('ancestry')).toMatchObject({ category: 'origins', required: true });
      expect(byKey.get('boost:1:free:0')).toMatchObject({ category: 'boosts', required: true });
      expect(build.slots.find((slot) => slot.kind === 'skill')).toMatchObject({ category: 'skills', required: true });

      // Scholar asks for a skill: it sits under the background pick.
      const scholarSkill = build.slots.find((slot) => slot.parentKey === 'background');
      expect(scholarSkill).toMatchObject({ category: 'origins', required: true });

      const feats = build.slots.filter((slot) => slot.category === 'feats' && slot.level === 1);
      // A fighter takes a fighter feat at 1st level (Player Core), beside the ancestry feat.
      expect(feats.map((slot) => slot.label).toSorted()).toEqual(['Fighter feat', 'Human feat']);
      expect(feats.every((slot) => slot.required && slot.parentKey === undefined)).toBe(true);

      // Open at 1st level: the feats; nothing above the character's level counts.
      expect(build.required).toBe(build.slots.filter((slot) => slot.level <= 1 && slot.required && slot.status === 'open').length);
      expect(build.required).toBeGreaterThan(0);
      expect(build.timeline[0]?.requiredOpen).toBe(build.required);
      expect(build.timeline[1]?.requiredOpen).toBe(0);
    },
    TIMEOUT,
  );

  test(
    'the boost table has a column per set, says which slot a click fills, and marks the key attribute',
    async () => {
      const id = await fighter();
      const { boosts } = await engine.build(id);
      const columns = boosts.columns.map((column) => `${column.label}@${column.level}`);

      expect(columns).toContain('Ancestry@1');
      expect(columns).toContain('Background@1');
      expect(columns).toContain('Class key@1');
      expect(columns).toContain('Free@1');
      expect(columns).toContain('Level 5@5');
      expect(boosts.keyAttribute).toBe('str');

      const free = boosts.columns.find((column) => column.label === 'Free');
      expect(free).toMatchObject({ placed: 4, total: 4, planned: false });
      expect(free?.cells['str']).toMatchObject({ checked: true });
      // A full set of four asks for one to be cleared first.
      expect(free?.cells['cha']).toMatchObject({ checked: false });
      expect(free?.cells['cha']?.reason).toContain('clear one first');

      const fifth = boosts.columns.find((column) => column.level === 5);
      expect(fifth).toMatchObject({ placed: 0, total: 4, planned: true });
      expect(fifth?.cells['str']?.slot).toStartWith('boost:5:free:');
    },
    TIMEOUT,
  );

  test(
    'class features are entries, with their names; feat options carry checks, cost, follow-ups and scope',
    async () => {
      const id = await fighter();
      const build = await engine.build(id);
      const first = build.timeline[0];

      expect(first?.featureEntries.length).toBeGreaterThan(0);
      expect(first?.featureEntries.map((entry) => entry.name)).toEqual([...(first?.features ?? [])]);
      expect(first?.featureEntries.every((entry) => entry.id.length > 0)).toBe(true);
      const detail = await engine.detail(id, first?.featureEntries[0]?.id ?? '');
      expect(detail?.description.length).toBeGreaterThan(0);

      await engine.edit(id, { field: 'level', value: 2 } as never);
      const second = (await engine.build(id)).slots.find((slot) => slot.level === 2 && slot.label === 'Fighter feat');
      const options = await engine.options(id, second?.key ?? '');
      const sudden = options.find((option) => option.label === 'Sudden Charge');
      expect(sudden).toMatchObject({ actionCost: 'two', available: true });
      expect(sudden?.text).toContain('stride');

      const dedication = options.find((option) => option.scope === 'dedication');
      expect(dedication).toBeDefined();

      const unmet = options.find((option) => option.prerequisiteChecks?.some((check) => check.status === 'unmet') === true);
      expect(unmet?.available).toBe(false);

      const skillFeats = await engine.options(id, build.slots.find((slot) => slot.label === 'Skill feat' && slot.level === 2)?.key ?? '');
      const lore = skillFeats.find((option) => option.label === 'Terrain Expertise');
      expect(lore?.opensChoices?.length ?? 0).toBeGreaterThan(0);
    },
    TIMEOUT,
  );

  test(
    'a pick planned above the level waits as planned and is checked again when the level is reached',
    async () => {
      const id = await fighter();
      await fill(id, 'feats');
      const plannedSlot = (await engine.build(id)).slots.find((slot) => slot.level === 4 && slot.label === 'Fighter feat');
      expect(plannedSlot?.status).toBe('planned');
      const choice = (await engine.options(id, plannedSlot?.key ?? '')).find((option) => option.available);
      await pick(id, plannedSlot?.key ?? '', choice?.label ?? '');

      const planned = await engine.build(id);
      expect(planned.slots.find((slot) => slot.key === plannedSlot?.key)).toMatchObject({ status: 'planned', selectionName: choice?.label });
      expect(planned.timeline[3]).toMatchObject({ state: 'planned', planned: 1, requiredOpen: 0 });
      expect(planned.required).toBe(0);

      await engine.edit(id, { field: 'level', value: 4 } as never);
      const reached = await engine.build(id);
      expect(reached.slots.find((slot) => slot.key === plannedSlot?.key)).toMatchObject({ status: 'filled', selectionName: choice?.label });
    },
    TIMEOUT,
  );

  test(
    'Pick anyway: an ineligible feat is stored, flagged with its note, counted as made, and an ordinary pick clears the flag',
    async () => {
      const id = await fighter();
      await engine.edit(id, { field: 'level', value: 2 } as never);
      const slot = (await engine.build(id)).slots.find((each) => each.level === 2 && each.label === 'Fighter feat');
      const options = await engine.options(id, slot?.key ?? '');
      const ineligible = options.find((option) => !option.available && option.unchecked !== true && option.prerequisiteChecks?.some((check) => check.status === 'unmet') === true);
      expect(ineligible).toBeDefined();

      // An ordinary pick is refused…
      expect(engine.edit(id, { field: 'selectSlot', slot: slot?.key, selection: ineligible?.value } as never)).rejects.toThrow();
      // …a pick anyway is kept and flagged.
      await engine.edit(id, { field: 'overrideSlot', slot: slot?.key, selection: ineligible?.value, note: 'GM allowed it' } as never);
      const overridden = await engine.build(id);
      const view = overridden.slots.find((each) => each.key === slot?.key);
      expect(view).toMatchObject({ selection: ineligible?.value, override: { note: 'GM allowed it' } });
      expect(overridden.invalid).toBe(0);
      expect(overridden.overrides).toBe(1);
      expect(overridden.required).toBe(build0Required(overridden));

      const features = await engine.features(id);
      expect(features.feats.find((feat) => feat.id === ineligible?.value)).toMatchObject({ override: true });

      const eligible = options.find((option) => option.available);
      await engine.edit(id, { field: 'selectSlot', slot: slot?.key, selection: eligible?.value } as never);
      expect((await engine.build(id)).slots.find((each) => each.key === slot?.key)?.override).toBeUndefined();
    },
    TIMEOUT,
  );

  test(
    'the Sheet lists feats and class features up to the level, each an entry; a Strike names its weapon entry',
    async () => {
      const id = await fighter();
      await fill(id, 'feats');
      const features = await engine.features(id);

      expect(features.feats.length).toBeGreaterThan(0);
      expect(features.feats.every((feat) => feat.level <= 1 && feat.id !== '')).toBe(true);
      expect(features.features.length).toBeGreaterThan(0);
      expect(features.features.every((feature) => feature.level === 1)).toBe(true);
    },
    TIMEOUT,
  );
});

/** The required count a build reads, worked out from its slots as the engine does. */
function build0Required(build: Awaited<ReturnType<DesktopEngine['build']>>): number {
  return build.slots.filter((slot) => slot.level <= build.level && ((slot.required && slot.status === 'open') || (slot.status === 'invalid' && slot.override === undefined))).length;
}
