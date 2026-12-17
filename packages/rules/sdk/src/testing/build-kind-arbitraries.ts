import { Attribute, SPELL_RANK_MAX } from '@pioneer/rules/core';
import {
  contentIdJson,
  LIST_MAX,
  size,
  skillSelectorText,
  slugText,
  smallint,
  withOptional,
} from '@pioneer/rules/core/testing';
import type { JsonObject } from '@pioneer/rules/core/testing';
import {
  array,
  constant,
  constantFrom,
  integer,
  oneof,
  record,
  shuffledSubarray,
  tuple,
  uniqueArray,
} from 'fast-check';
import type { Arbitrary } from 'fast-check';

import { AnathemaTag, DeityCategory, DeityDomain, DivineFont, Sanctification, SanctificationModal } from '../deity';

/** The most boosts the ancestry schema allows. */
const ANCESTRY_BOOSTS_MAX = 4;

/** A class's progression runs from 1st to 20th level. */
const CLASS_LEVEL_MAX = 20;

const attributes: Arbitrary<Array<string>> = shuffledSubarray(Object.values(Attribute));
const boost: Arbitrary<Array<string>> = shuffledSubarray(Object.values(Attribute), { minLength: 1 });
const contentIds: Arbitrary<Array<string>> = uniqueArray(contentIdJson, { maxLength: LIST_MAX });

export const ancestryData: Arbitrary<JsonObject> = withOptional(
  record({
    hitPoints: smallint,
    size,
    speed: smallint,
    boosts: array(boost, { maxLength: ANCESTRY_BOOSTS_MAX }),
    flaws: attributes,
    languages: contentIds,
    additionalLanguages: record({ count: smallint, options: contentIds }),
    reach: smallint,
  }),
  { vision: contentIdJson },
);

export const heritageData: Arbitrary<JsonObject> = withOptional(constant({}), { ancestry: contentIdJson });
export const backgroundData: Arbitrary<JsonObject> = record({ boosts: array(boost, { maxLength: 3 }) });

export const classData: Arbitrary<JsonObject> = withOptional(
  record({ keyAttribute: boost, hitPoints: smallint, additionalSkills: smallint }),
  {
    skillIncreaseLevels: uniqueArray(integer({ min: 1, max: CLASS_LEVEL_MAX }), { maxLength: CLASS_LEVEL_MAX }),
    subclass: slugText,
  },
);

export const archetypeData: Arbitrary<JsonObject> = withOptional(record({ dedication: contentIdJson }), {
  multiclass: contentIdJson,
  dedicationLock: integer({ min: 1, max: 4 }),
});

const slugs: Arbitrary<Array<string>> = uniqueArray(slugText, { maxLength: LIST_MAX });

const deityCategory: Arbitrary<string> = constantFrom(
  ...Object.values(DeityCategory).filter((category) => category !== DeityCategory.Philosophy),
);

const DOMAINS_MAX = 16;
const domains: Arbitrary<Array<string>> = shuffledSubarray(Object.values(DeityDomain), { maxLength: DOMAINS_MAX });
const fonts: Arbitrary<Array<string>> = shuffledSubarray(Object.values(DivineFont));
const skills: Arbitrary<Array<string>> = uniqueArray(skillSelectorText, { maxLength: LIST_MAX });
const SPELL_RANKS = Array.from({ length: SPELL_RANK_MAX }, (_unused, index) => index + 1);
const deitySpell = (rank: number): Arbitrary<JsonObject> => record({ rank: constant(rank), spell: contentIdJson });

/** Spells at distinct ranks. */
const deitySpells: Arbitrary<Array<JsonObject>> = shuffledSubarray(SPELL_RANKS, { maxLength: SPELL_RANK_MAX }).chain(
  (ranks) => tuple(...ranks.map((rank) => deitySpell(rank))),
);

const anathema: Arbitrary<Array<string>> = shuffledSubarray(Object.values(AnathemaTag));
const sanctificationModal: Arbitrary<string> = constantFrom(...Object.values(SanctificationModal));
const sanctified: Arbitrary<Array<string>> = shuffledSubarray(Object.values(Sanctification), { minLength: 1 });

const deityData: Arbitrary<JsonObject> = withOptional(
  record({
    category: deityCategory,
    domains: record({ primary: domains, alternate: domains }),
    font: fonts,
    attributes,
    skills,
    weapons: slugs,
    spells: deitySpells,
    anathema,
  }),
  { sanctification: record({ modal: sanctificationModal, what: sanctified }) },
);

/** A philosophy grants no font, domains or spells. */
const philosophyData: Arbitrary<JsonObject> = withOptional(
  record({
    category: constant(DeityCategory.Philosophy),
    domains: constant({ primary: [], alternate: [] }),
    font: constant([]),
    attributes,
    skills,
    weapons: slugs,
    spells: constant([]),
    anathema,
  }),
  { sanctification: record({ modal: sanctificationModal, what: sanctified }) },
);

/** A deity's `data`, philosophies included. */
export const deityOrPhilosophyData: Arbitrary<JsonObject> = oneof(deityData, philosophyData);
