import { describe, expect, test } from 'bun:test';

import type { JsonObject } from '@pioneer/character/domain/testing';
import type { PathbuilderFileJson } from '@pioneer/interop/pathbuilder';
import { mordredExport } from '@pioneer/interop/pathbuilder/testing';
import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder, fixedContent } from '@pioneer/rules/rule-elements/testing';
import { Attribute, ContentKind, VariantRuleId, VariantStructure } from '@pioneer/rules/sdk';
import { fixedClock, newId, UserId } from '@pioneer/shared/kernel';

import { InMemoryCharacterRepository } from './in-memory-character-repository';
import { InMemoryCharacterVariantRepository } from './in-memory-character-variant-repository';
import { automaticBonusProgressionVariant } from './pathbuilder-automatic-bonus-progression';
import { readExport } from './pathbuilder-import';
import { PathbuilderImportService } from './pathbuilder-import-service';

const registry = new ContentRegistry();

registry.register(
  new ContentPackBuilder().withId('core-rules').withVariantRuleElements('automatic-bonus-progression', [], []).build(),
);

const mordred = readExport(mordredExport);

function withMods(mods: Readonly<Record<string, Readonly<Record<string, number>>>>): string | undefined {
  const value = { ...mordred, reported: { ...mordred.reported, mods } };

  return automaticBonusProgressionVariant(value, registry)?.definition.slug.toString();
}

describe('the Automatic Bonus Progression variant an import asks for', () => {
  test('is wanted when the export lists Potency Bonus mods', () => {
    expect(withMods({ Perception: { 'Potency Bonus': 1 } })).toBe('variant-rule:automatic-bonus-progression');
  });

  test('matches the type whatever its case', () => {
    expect(withMods({ Perception: { ' potency BONUS': 1 } })).toBe('variant-rule:automatic-bonus-progression');
  });

  test('is not wanted when no mod is a Potency Bonus', () => {
    expect(withMods({ Athletics: { 'Untyped Bonus': 1 } })).toBeUndefined();
  });

  test('is not wanted without mods', () => {
    expect(withMods({})).toBeUndefined();
  });

  test('is not wanted when no pack defines the variant', () => {
    expect(automaticBonusProgressionVariant(mordred, new ContentRegistry())).toBeUndefined();
  });
});

describe('PathbuilderImportService.importPathbuilder: Automatic Bonus Progression', () => {
  const all = Object.values(Attribute);

  const pack = new ContentPackBuilder()
    .withId('core-rules')
    .withAncestry('human', { boosts: [all] })
    .withBackground('cursed', [['cha', 'str'], all])
    .withClass('champion', ['str', 'dex'])
    .withVariantRuleElements('automatic-bonus-progression', [], []);

  async function enabledFor(raw: PathbuilderFileJson): Promise<Array<string>> {
    const variants = new InMemoryCharacterVariantRepository();
    const characters = new InMemoryCharacterRepository();

    const importer = new PathbuilderImportService(
      { characters, content: fixedContent(pack.build()), variants },
      fixedClock('2026-10-07T10:00:00Z'),
    );

    const { character } = await importer.importPathbuilder(UserId.parse(newId()), raw);

    const enabled = await variants.listForCharacter(character.id);

    return enabled.map((rule) => rule.variantId);
  }

  test('enables the variant for an export with Potency Bonus mods', async () => {
    const variant = VariantRuleId.parse(pack.idOf(ContentKind.VariantRule, 'automatic-bonus-progression'));
    expect(await enabledFor(mordredExport)).toStrictEqual([variant]);
  });

  test('enables nothing for an export without them', async () => {
    const stripped = { ...mordredExport, build: { ...mordredExport.build, mods: {} } };
    expect(await enabledFor(stripped)).toStrictEqual([]);
  });
});

describe('PathbuilderImportService.importPathbuilder: Automatic Bonus Progression skill picks', () => {
  const all = Object.values(Attribute);
  const skills = ['athletics', 'nature', 'religion'].map((value) => ({ value, label: value }));

  const pick = (flag: string, level: number): JsonObject => ({
    key: 'ChoiceSet',
    flag,
    choices: skills,
    predicate: { nodes: [{ gte: ['self:level', level] }], roots: [0] },
  });

  const FLAGS = ['skill-potency-a', 'skill-potency-b', 'skill-potency-c'];

  const pack = new ContentPackBuilder()
    .withId('core-rules')
    .withAncestry('human', { boosts: [all] })
    .withBackground('cursed', [['cha', 'str'], all])
    .withClass('champion', ['str', 'dex'])
    .withVariantRuleElements(
      'automatic-bonus-progression',
      [VariantStructure.ChoiceSlots],
      FLAGS.map((flag, index) => pick(flag, [3, 6, 13][index] ?? 1)),
    );

  const variant = pack.idOf(ContentKind.VariantRule, 'automatic-bonus-progression');

  /** The skill each skill potency pick holds, by its flag, after importing Mordred with `mods`. */
  async function picksFor(
    mods: Readonly<Record<string, Readonly<Record<string, number>>>>,
  ): Promise<Record<string, string>> {
    const importer = new PathbuilderImportService(
      {
        characters: new InMemoryCharacterRepository(),
        content: fixedContent(pack.build()),
        variants: new InMemoryCharacterVariantRepository(),
      },
      fixedClock('2026-10-07T10:00:00Z'),
    );

    const raw = { ...mordredExport, build: { ...mordredExport.build, mods } };
    const { character } = await importer.importPathbuilder(UserId.parse(newId()), raw);
    const { choices } = character.document.build;

    return Object.fromEntries(
      Object.entries(choices).flatMap(([slot, value]) => {
        const index = Number(slot.slice(slot.lastIndexOf(':') + 1));
        const flag = FLAGS[index];

        return flag === undefined || !slot.startsWith(variant) ? [] : [[flag, String(value)]];
      }),
    );
  }

  test('puts the skill with the largest Potency Bonus in the first pick', async () => {
    const picks = await picksFor({ Religion: { 'Potency Bonus': 1 }, Nature: { 'Potency Bonus': 2 } });
    expect(picks).toStrictEqual({ 'skill-potency-a': 'nature', 'skill-potency-b': 'religion' });
  });

  test('picks nothing for an export that lists no skill Potency Bonus', async () => {
    expect(await picksFor({ Perception: { 'Potency Bonus': 1 } })).toStrictEqual({});
  });
});
