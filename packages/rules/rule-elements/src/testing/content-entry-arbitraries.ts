import {
  ActionCategory,
  ActionCost,
  Attribute,
  ConditionGroup,
  CONTENT_LEVEL_MAX,
  contentId,
  ContentKind,
  DisplayCategory,
  DurationUnit,
  entrySlug,
  FrequencyPeriod,
  LEVEL_MAX,
  LEVEL_MIN,
  PackId,
  Rarity,
  Slug,
  UP_TO_MAX,
} from '@pioneer/rules/core';
import {
  contentIdJson,
  impliedGrants,
  LIST_MAX,
  onlyLevel1,
  positive,
  predicateJson,
  richTextJson,
  senseData,
  skillSelectorText,
  slugText,
  statisticData,
  withOptional,
  withTrigger,
} from '@pioneer/rules/core/testing';
import type { JsonObject } from '@pioneer/rules/core/testing';
import { FeatCategory, UNLIMITED } from '@pioneer/rules/sdk';
import type { RegisteredKind } from '@pioneer/rules/sdk';
import {
  ancestryData,
  archetypeData,
  backgroundData,
  classData,
  deityOrPhilosophyData,
  effectData,
  heritageData,
  ritualData,
  spellcastingTraditionData,
  spellData,
} from '@pioneer/rules/sdk/testing';
import {
  array,
  boolean,
  constant,
  constantFrom,
  integer,
  oneof,
  record,
  shuffledSubarray,
  stringMatching,
  tuple,
  uniqueArray,
  uuid,
} from 'fast-check';
import type { Arbitrary } from 'fast-check';

import { creatureData } from './creature-arbitraries';
import { EQUIPMENT_KIND_ARBITRARIES } from './equipment-kind-arbitraries';
import { ruleElementJson } from './rule-element-arbitraries';

const AON_ID_MAX = 99_999;

const contentText: Arbitrary<string> = stringMatching(/^[A-Za-z][A-Za-z ]{0,19}$/u);

const aonUrl: Arbitrary<string> = integer({ min: 1, max: AON_ID_MAX }).map(
  (id) => `https://2e.aonprd.com/Feats.aspx?ID=${id}`,
);

const rarity: Arbitrary<string> = constantFrom(...Object.values(Rarity));
const displayCategory: Arbitrary<string> = constantFrom(...Object.values(DisplayCategory));

const actionUse = {
  category: constantFrom(...Object.values(ActionCategory)),
  requirementsText: richTextJson,
  frequency: record({ max: positive, per: constantFrom(...Object.values(FrequencyPeriod)) }),
  selfEffect: contentIdJson,
};

const reaction: Arbitrary<JsonObject> = withOptional(
  record({ cost: constant(ActionCost.Reaction), trigger: richTextJson }),
  actionUse,
);

const otherCost: Arbitrary<string> = constantFrom(
  ...Object.values(ActionCost).filter((cost) => cost !== ActionCost.Reaction),
);

const COUNTED_COSTS = [ActionCost.One, ActionCost.Two, ActionCost.Three];

/** A variable cost: a glyph that counts actions, running to more of them. */
const variableCost: Arbitrary<JsonObject> = constantFrom(...COUNTED_COSTS).chain((cost) =>
  record({
    cost: constant(cost),
    upTo: integer({ min: COUNTED_COSTS.indexOf(cost) + 2, max: UP_TO_MAX }),
  }),
);

const skills: Arbitrary<Array<string>> = uniqueArray(skillSelectorText, { maxLength: LIST_MAX });

/** A reaction always has a trigger; anything else may. */
const untriggeredAction: Arbitrary<JsonObject> = oneof(
  reaction,
  withOptional(constant({}), { cost: otherCost, trigger: richTextJson, skills, ...actionUse }),
  withOptional(variableCost, { skills, ...actionUse }),
);

const actionData: Arbitrary<JsonObject> = withTrigger(untriggeredAction);

const featCategory: Arbitrary<string> = constantFrom(...Object.values(FeatCategory));

const featData: Arbitrary<JsonObject> = withOptional(record({ category: featCategory }), {
  prerequisites: richTextJson,
  prerequisitePredicate: predicateJson,
  onlyLevel1: boolean(),
  skills,
  archetype: contentIdJson,
  maxTakable: oneof(positive, constant(UNLIMITED)),
  action: actionData,
});

const classFeatureData: Arbitrary<JsonObject> = withOptional(constant({}), {
  action: actionData,
  tags: uniqueArray(slugText, { minLength: 1, maxLength: LIST_MAX }),
  keyAttributeOptions: shuffledSubarray(Object.values(Attribute), { minLength: 1 }),
});

const ancestryFeatureData: Arbitrary<JsonObject> = withOptional(constant({}), { action: actionData });

const conditionRefs: Arbitrary<Array<string>> = uniqueArray(contentIdJson, { maxLength: LIST_MAX });

const conditionData: Arbitrary<JsonObject> = withOptional(
  record({ valued: boolean(), overrides: conditionRefs, implies: conditionRefs, recovery: constant([]) }),
  { group: constantFrom(...Object.values(ConditionGroup)) },
);

const environmentRestriction: Arbitrary<{ id: string; reason: string; blocks: Array<string> }> = record({
  id: slugText,
  reason: contentText,
  blocks: array(slugText, { maxLength: LIST_MAX }),
});

const durationUnit: Arbitrary<string> = constantFrom(...Object.values(DurationUnit));

const environmentDamage: Arbitrary<JsonObject> = record({
  category: constantFrom('minor', 'moderate', 'major', 'massive'),
  type: constantFrom('cold', 'fire'),
});

const environmentAfter = record({ count: positive, unit: durationUnit });

const environmentConsequence: Arbitrary<JsonObject> = oneof(
  withOptional(record({ after: environmentAfter, applies: contentIdJson }), { repeats: boolean() }),
  withOptional(record({ after: environmentAfter, damage: environmentDamage }), { repeats: boolean() }),
);

const environmentData: Arbitrary<JsonObject> = record({
  restrictions: uniqueArray(environmentRestriction, { selector: ({ id }) => id, maxLength: LIST_MAX }),
  consequences: array(environmentConsequence, { maxLength: LIST_MAX }),
});

const contentKind: Arbitrary<string> = constantFrom(...Object.values(ContentKind));
const traitData: Arbitrary<JsonObject> = record({ appliesTo: uniqueArray(contentKind, { maxLength: LIST_MAX }) });

const emptyData: Arbitrary<JsonObject> = constant({});

/** A companion species's block: one valid wolf-like block, as the kind has no free-form fields worth varying. */
const companionSpeciesData: Arbitrary<JsonObject> = constant({
  block: {
    size: 'small',
    attributes: { str: 2, dex: 2, con: 1, int: -4, wis: 1, cha: 0 },
    ancestryHp: 8,
    extraSkill: 'survival',
    speed: 35,
    attacks: [{ slug: 'jaws', attribute: 'str', damage: { dice: 1, die: 'd8', damageType: 'piercing' }, traits: [] }],
  },
});

/** A level from any kind but creatures, and a creature's level. */
const entryLevel: Arbitrary<number> = integer({ min: 0, max: CONTENT_LEVEL_MAX });
const creatureLevel: Arbitrary<number> = integer({ min: LEVEL_MIN, max: LEVEL_MAX });

/** Valid `data` for each registered kind, its level when the kind always has one, and whether it never has one. */
interface KindArbitrary {
  readonly data: Arbitrary<JsonObject>;
  readonly level?: Arbitrary<number>;
  readonly levelless?: boolean;
}

const KIND_ARBITRARIES: Readonly<Record<RegisteredKind, KindArbitrary>> = {
  [ContentKind.Action]: { data: actionData },
  [ContentKind.Ancestry]: { data: ancestryData },
  [ContentKind.AncestryFeature]: { data: ancestryFeatureData },
  [ContentKind.Archetype]: { data: archetypeData },
  [ContentKind.Background]: { data: backgroundData },
  [ContentKind.Class]: { data: classData },
  [ContentKind.ClassFeature]: { data: classFeatureData, level: entryLevel },
  [ContentKind.CompanionSpecies]: { data: companionSpeciesData },
  [ContentKind.Condition]: { data: conditionData },
  [ContentKind.Creature]: { data: creatureData, level: creatureLevel },
  [ContentKind.DamageType]: { data: emptyData },
  [ContentKind.Deity]: { data: deityOrPhilosophyData },
  [ContentKind.Effect]: { data: effectData },
  [ContentKind.Environment]: { data: environmentData },
  [ContentKind.Feat]: { data: featData, level: entryLevel },
  [ContentKind.Heritage]: { data: heritageData },
  [ContentKind.Language]: { data: emptyData },
  [ContentKind.Ritual]: { data: ritualData },
  [ContentKind.Sense]: { data: senseData },
  [ContentKind.Spell]: { data: spellData },
  [ContentKind.SpellcastingTradition]: { data: spellcastingTraditionData },
  [ContentKind.Statistic]: { data: statisticData },
  [ContentKind.Trait]: { data: traitData },
  [ContentKind.VariantRule]: { data: emptyData },
  ...EQUIPMENT_KIND_ARBITRARIES,
};

const bookPage: Arbitrary<JsonObject> = record({ kind: constant('book'), book: slugText, page: positive });
const bookAon: Arbitrary<JsonObject> = record({ kind: constant('book'), book: slugText, aon: aonUrl });
const webPage: Arbitrary<JsonObject> = record({ kind: constant('web'), url: constant('https://example.com/homebrew') });

const source: Arbitrary<JsonObject> = oneof(
  withOptional(bookPage, { aon: aonUrl }),
  bookAon,
  withOptional(webPage, { title: contentText }),
);

/** The parts of an entry that are its identity: pack and slug (`<kind>:<name>`), with the id derived from them. */
interface EntryIdentity {
  readonly id: string;
  readonly pack: string;
  readonly slug: string;
}

function identity(kind: RegisteredKind): Arbitrary<EntryIdentity> {
  return tuple(slugText, slugText).map(([pack, name]) => {
    const slug = entrySlug(kind, Slug.parse(name));

    return { id: contentId(PackId.parse(pack), slug), pack, slug };
  });
}

/** A kind's `data` with rules that keep it valid. */
interface DataAndRules {
  readonly data: JsonObject;
  readonly rules: Array<JsonObject>;
}

/** A valid content entry of `kind`, as plain JSON (unparsed), with every optional field sometimes present. */
export function contentEntryJson(kind: RegisteredKind): Arbitrary<JsonObject> {
  const { data, level, levelless = false } = KIND_ARBITRARIES[kind];

  const dataAndRules: Arbitrary<DataAndRules> = tuple(data, array(ruleElementJson, { maxLength: LIST_MAX })).map(
    ([picked, rules]) => ({ data: picked, rules: [...rules, ...impliedGrants(picked)] }),
  );

  const required = tuple(identity(kind), dataAndRules).chain(([{ id, pack, slug }, kindFields]) => {
    const fields = {
      id: constant(id),
      pack: constant(pack),
      slug: constant(slug),
      kind: constant(kind),
      name: contentText,
      rarity,
      traits: uniqueArray(slugText, { maxLength: LIST_MAX }),
      sources: array(source, { minLength: 1, maxLength: LIST_MAX }),
      description: richTextJson,
      rules: constant(kindFields.rules),
      data: constant(kindFields.data),
    };

    return level === undefined ? record(fields) : record({ ...fields, level });
  });

  const externalIds = withOptional(constant({}), { foundry: contentText, aon: aonUrl, pathbuilder: contentText });

  const optional = {
    display: record({ category: displayCategory }),
    externalIds,
    // A random UUID never equals a UUIDv5 id, so these never supersede the entry itself.
    supersedes: array(uuid({ version: 4 }), { maxLength: LIST_MAX }),
  };

  return withOptional(required, level === undefined && !levelless ? { level: entryLevel, ...optional } : optional).map(
    (json) => (onlyLevel1(json) ? Object.assign(json, { level: 1 }) : json),
  );
}
