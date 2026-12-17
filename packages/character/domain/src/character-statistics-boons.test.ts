import { describe, expect, test } from 'bun:test';

import { StatisticInputsJson } from '@pioneer/rules/engine';
import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import { ContentId, ContentKind, Selector, StatisticKind } from '@pioneer/rules/sdk';
import { PLAYER_CORE_PROFICIENCY_BONUS } from '@pioneer/rules/sdk/testing';

import type { CharacterDocument } from './character-document';
import { characterStatistics } from './character-statistics';
import type { StatisticSources } from './character-statistics';
import { slotContent } from './slot-offer';
import { CharacterBuilder } from './testing';

const MAX_HP = Selector.parse('hp:max');

/** Level 3 with a base of 10 Hit Points. */
const inputs = StatisticInputsJson.parse({
  level: 3,
  attributes: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  ranks: {},
});

const pack = new ContentPackBuilder()
  .withId('evergreen')
  .withStatistic('hp-max', { selector: 'hp:max', domains: ['hp'], base: '10', kind: StatisticKind.Value })
  .withProficiencyBonus(PLAYER_CORE_PROFICIENCY_BONUS)
  .withEffect('harvestmans-blessing', 1, [
    { key: 'FlatModifier', selectors: ['hp'], type: 'untyped', value: '@level' },
  ]);

const registry = new ContentRegistry();

registry.register(pack.build());

const sources: StatisticSources = { registry, slots: slotContent(registry), inputs, variants: [] };
const blessing = ContentId.parse(pack.idOf(ContentKind.Effect, 'harvestmans-blessing'));
const blank = new CharacterBuilder().build().document;

function withBoons(boons: ReadonlyArray<ContentId>): CharacterDocument {
  return { ...blank, build: { ...blank.build, boons } };
}

function maxHitPoints(document: CharacterDocument): number | undefined {
  const found = characterStatistics(document, sources).get(MAX_HP);

  return found?.ok === true ? found.total : undefined;
}

describe('characterStatistics with permanent boons', () => {
  test('a boon that adds 1 per level raises maximum Hit Points by the level', () => {
    expect(maxHitPoints(withBoons([blessing]))).toBe(13);
  });

  test('a character without it keeps its base', () => {
    expect(maxHitPoints(withBoons([]))).toBe(10);
  });
});
