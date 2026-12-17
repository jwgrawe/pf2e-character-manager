import {
  ActionCost,
  ATTRIBUTE_MODIFIER_MAX,
  ATTRIBUTE_MODIFIER_MIN,
  DieSize,
  FrequencyPeriod,
  MagicTradition,
  SenseAcuity,
  SPELL_RANK_MAX,
} from '@pioneer/rules/core';
import {
  contentIdJson,
  damageType,
  LIST_MAX,
  positive,
  richTextJson,
  size,
  slugText,
  smallint,
  withOptional,
} from '@pioneer/rules/core/testing';
import type { JsonObject } from '@pioneer/rules/core/testing';
import { CreatureRole, MovementType, StrikeRange } from '@pioneer/rules/sdk';
import { array, constant, constantFrom, integer, oneof, record, stringMatching, uniqueArray } from 'fast-check';
import type { Arbitrary } from 'fast-check';

import { SpellPreparation } from '../rule-element-spellcasting';
import { ruleElementJson } from './rule-element-arbitraries';

const USES_MAX = 9;
const MODIFIER_MAX = 40;
const RULES_MAX = 1;

const contentTextJson: Arbitrary<string> = stringMatching(/^[A-Za-z][A-Za-z ]{0,19}$/u);
const modifier: Arbitrary<number> = integer({ min: -MODIFIER_MAX, max: MODIFIER_MAX });
const uses: Arbitrary<number> = integer({ min: 1, max: USES_MAX });
const slugs: Arbitrary<Array<string>> = uniqueArray(slugText, { maxLength: LIST_MAX });
const rules: Arbitrary<Array<JsonObject>> = array(ruleElementJson, { maxLength: RULES_MAX });

const acuity: Arbitrary<string> = constantFrom(...Object.values(SenseAcuity));
const movement: Arbitrary<string> = constantFrom(...Object.values(MovementType));
const die: Arbitrary<string> = constantFrom(...Object.values(DieSize));
const strikeRange: Arbitrary<string> = constantFrom(...Object.values(StrikeRange));
const period: Arbitrary<string> = constantFrom(...Object.values(FrequencyPeriod));
const tradition: Arbitrary<string> = constantFrom(...Object.values(MagicTradition));
const preparation: Arbitrary<string> = constantFrom(...Object.values(SpellPreparation));
const costs: Arbitrary<string> = constantFrom(ActionCost.One, ActionCost.Two, ActionCost.Three, ActionCost.Free);
const spellRank: Arbitrary<number> = integer({ min: 1, max: SPELL_RANK_MAX });

const skill = withOptional(record({ skill: slugText, modifier }), { note: richTextJson });
const sense = withOptional(record({ sense: slugText }), { acuity, range: smallint });
const speed = withOptional(record({ movement, speed: smallint }), { note: richTextJson });
const damage = withOptional(record({ dice: smallint, damageType }), { die, bonus: smallint });

const strikeCore = record({
  name: contentTextJson,
  range: strikeRange,
  bonus: modifier,
  damage: array(damage, { maxLength: LIST_MAX }),
  traits: slugs,
});

const strike = withOptional(strikeCore, { reach: smallint, increment: smallint, effects: richTextJson });

const frequency = record({ max: uses, per: period });

const reaction = record({
  name: contentTextJson,
  cost: constant(ActionCost.Reaction),
  trigger: richTextJson,
  traits: slugs,
  description: richTextJson,
  rules,
});

const costedCore = record({ name: contentTextJson, traits: slugs, description: richTextJson, rules });

const costed = withOptional(costedCore, {
  cost: costs,
  trigger: richTextJson,
  requirements: richTextJson,
  frequency,
});

const ability = oneof(reaction, costed);

const spell = withOptional(record({ spell: contentIdJson, rank: spellRank }), {
  uses,
  constant: constant(true),
});

const spellcastingCore = record({
  name: contentTextJson,
  tradition,
  preparation,
  dc: smallint,
  spells: array(spell, { maxLength: LIST_MAX }),
});

const spellcasting = withOptional(spellcastingCore, { attack: modifier });
const item = withOptional(record({ item: contentIdJson }), { quantity: positive });

const attributeModifier: Arbitrary<number> = integer({ min: ATTRIBUTE_MODIFIER_MIN, max: ATTRIBUTE_MODIFIER_MAX });

const adjustments: Arbitrary<Array<JsonObject>> = array(record({ type: damageType, value: positive }), {
  maxLength: LIST_MAX,
});

const attributes = record({
  str: attributeModifier,
  dex: attributeModifier,
  con: attributeModifier,
  int: attributeModifier,
  wis: attributeModifier,
  cha: attributeModifier,
});

const saves = record({ fortitude: modifier, reflex: modifier, will: modifier });

const creatureCore = record({
  role: constantFrom(...Object.values(CreatureRole)),
  size,
  perception: modifier,
  attributes,
  armorClass: smallint,
  saves,
  hitPoints: smallint,
  immunities: array(slugText, { maxLength: LIST_MAX }),
  weaknesses: adjustments,
  resistances: adjustments,
  speed: smallint,
});

const levelRange = record({ min: integer({ min: -1, max: 10 }), span: integer({ min: 0, max: 10 }) }).map(
  ({ min, span }) => ({ min, max: min + span }),
);

const npcDetails = withOptional(constant({}), {
  ancestry: slugText,
  occupation: contentTextJson,
  levelRange,
  classHints: slugs,
});

/** The optional stat block parts of a creature, any subset. */
const statBlock = {
  skills: array(skill, { maxLength: LIST_MAX }),
  senses: array(sense, { maxLength: LIST_MAX }),
  languages: slugs,
  speeds: array(speed, { maxLength: LIST_MAX }),
  strikes: array(strike, { maxLength: LIST_MAX }),
  abilities: array(ability, { maxLength: LIST_MAX }),
  spellcasting: array(spellcasting, { maxLength: LIST_MAX }),
  items: array(item, { maxLength: LIST_MAX }),
  conditions: slugs,
  recallKnowledge: richTextJson,
};

/** A creature's `data`: the core numbers, any subset of the stat block parts, and NPC details only on an NPC. */
export const creatureData: Arbitrary<JsonObject> = withOptional(creatureCore, statBlock).chain((data) =>
  'role' in data && data['role'] === CreatureRole.Npc
    ? npcDetails.chain((npc) => constant({ ...data, npc }))
    : constant(data),
);
