// oxlint-disable import/max-dependencies -- the rule elements now import from their own library beside the sdk, one more module than before the split
import {
  deriveStatistics,
  martialSelectorsOf,
  NO_SITUATION,
  variantRulesInPlay,
  vitalsInPlay,
  withRanksInPlay,
} from '@pioneer/rules/engine';
import type {
  RollContext,
  RuleId,
  StatisticContent,
  StatisticInputs,
  StatisticResult,
  StrikeRulesInput,
  VitalsInPlay,
  WeaponInputs,
} from '@pioneer/rules/engine';
import type { GrantResolution } from '@pioneer/rules/grants';
import type { ContentRegistry, VariantRuleEntry } from '@pioneer/rules/rule-elements';
import { AncestryId, RollOptionTail } from '@pioneer/rules/sdk';
import type { Selector } from '@pioneer/rules/sdk';

import { attributeModifiers } from './attribute-boosts';
import type { CharacterDocument } from './character-document';
import { rulesInPlay } from './character-rules-in-play';
import type { RulesSources } from './character-rules-in-play';
import { ANCESTRY_SLOT } from './character-slots';
import { buildRanks, characterGrants, classContent, classInputs } from './class-build';
import { characterStatisticContent } from './custom-lore';
import { buildRules, equippedRules, shiftedDocument } from './equipped';
import type { EquippedRules } from './equipped';
import { equippedInputs } from './equipped-inputs';
import { favoredWeapons } from './favored-weapons';
import { grantedRules } from './granted-rules';
import { grantedStrikes } from './granted-strikes';
import type { RollAs } from './initiative-roll';
import { itemContent } from './inventory-content';
import type { ItemContent } from './inventory-content';
import { heldRollFeats } from './roll-feats';
import { offerFor } from './roll-offer';
import { sourceTraitsOf } from './roll-setup';
import type { RollSetup } from './roll-setup';
import type { SlotContent } from './slot-offer';
import { characterSpellcasting } from './spellcasting-build';
import { rolledWithSpecial } from './with-special-statistics';

export { MAX_HP_SELECTOR, maxHitPoints, rulesInPlay } from './character-rules-in-play';

export type { RollSetup } from './roll-setup';

/** What the ancestry gives: `@ancestry.hp` and `@ancestry.speed`. Nothing while it is unpicked or not loaded. */
function ancestryInputs(registry: ContentRegistry, document: CharacterDocument): Pick<StatisticInputs, 'ancestry'> {
  const picked = AncestryId.safeParse(document.build.choices[ANCESTRY_SLOT]);
  const ancestry = picked.success ? registry.ancestry(picked.data) : undefined;

  if (ancestry === undefined) {
    return {};
  }

  const { hitPoints, speed } = ancestry.definition;

  return { ancestry: { hitPoints, speed } };
}

/** What the class gives: `@class.hp` and the key attribute. Nothing until the class and its key attribute are known. */
function classInputsOf(
  registry: ContentRegistry,
  document: CharacterDocument,
  slots: SlotContent,
): Pick<StatisticInputs, 'class'> {
  const inputs = classInputs(document, slots, classContent(registry));

  return inputs === undefined ? {} : { class: inputs };
}

/** `equipped` with the rules of the `variants` in force after its own, as `rulesInPlay` puts them. */
function withVariants(
  equipped: EquippedRules,
  variants: ReadonlyArray<VariantRuleEntry>,
  document: CharacterDocument,
): EquippedRules {
  return variants.length === 0
    ? equipped
    : { ...equipped, rules: [...equipped.rules, ...variantRulesInPlay(variants, document.build.choices)] };
}

/** The rules the character's gear puts in play with those of the `variants` in force after them, as its Strikes read them. */
export function equippedRulesWithVariants(
  document: CharacterDocument,
  items: ItemContent,
  { slots, variants = [] }: StatisticInputContent,
): EquippedRules {
  return withVariants(equippedRules(document, items, slots), variants, document);
}

/** A weapon's roll options as a `MartialProficiency` definition reads them; a granted Strike's from its category, group and range. */
function martialOptions(weapon: WeaponInputs): ReadonlyArray<RollOptionTail> {
  if (weapon.rollOptions !== undefined) {
    return weapon.rollOptions;
  }

  return [
    'type:weapon',
    `category:${weapon.category}`,
    ...(weapon.group === undefined ? [] : [`group:${weapon.group}`]),
    weapon.range === undefined ? 'melee' : 'ranged',
    ...(weapon.category === 'unarmed' ? ['unarmed'] : []),
    ...weapon.traits.map((trait) => `trait:${trait}`),
  ].map((option) => RollOptionTail.parse(option));
}

/**
 * `weapons`, each also covered by the `MartialProficiency` elements of the build (a class feature's Fighter Weapon
 * Mastery, a gunslinger's firearms) whose definition it meets, beside those of the gear and effects in play, so its
 * Strike reads the better rank. The ranks themselves come from the build (`buildRanks`).
 */
function withBuildMartialProficiencies(
  weapons: ReadonlyArray<WeaponInputs>,
  grants: GrantResolution,
  rules: () => EquippedRules,
): ReadonlyArray<WeaponInputs> {
  if (weapons.length === 0) {
    return weapons;
  }

  const inputs = { rules: [...grantedRules(grants), ...rules().rules], facts: grants.facts };

  return weapons.map((weapon) => {
    const selectors = [
      ...new Set([...(weapon.proficiencies ?? []), ...martialSelectorsOf(inputs, martialOptions(weapon))]),
    ];

    return selectors.length === (weapon.proficiencies ?? []).length ? weapon : { ...weapon, proficiencies: selectors };
  });
}

/** The content `characterStatisticInputs` reads a character against: its slots, and the variant rules in force. */
export interface StatisticInputContent {
  readonly slots: SlotContent;
  readonly variants?: ReadonlyArray<VariantRuleEntry>;
}

/**
 * What the engine reads of a character so far: level, its boosts, ranks (its build's, raised by the `Proficiency`
 * elements of the gear, effects and conditions in play), ancestry and class, the spellcasting entries
 * its spell attacks and DCs are derived for, its worn armour and held weapons (a shifted weapon as its new shape) when
 * the registry holds the item kinds, and the Strikes its features give (a fist). The rune grades of its items are read
 * after the alterations of the `variants` in force (Automatic Bonus Progression).
 */
export function characterStatisticInputs(
  registry: ContentRegistry,
  document: CharacterDocument,
  { slots, variants = [] }: StatisticInputContent,
): StatisticInputs {
  const grants = characterGrants(document, slots);
  const favored = favoredWeapons(grants);
  const items = itemContent(registry);

  const memo: Array<EquippedRules> = [];
  const rules = (): EquippedRules => (memo[0] ??= equippedRulesWithVariants(document, items, { slots, variants }));
  // The gear reads the build's alterations too: Sneak Attack tags an agile or finesse weapon, Powerful Fist the fist.
  const withBuild = (): EquippedRules =>
    (memo[1] ??= { ...rules(), rules: [...buildRules(document, items, slots), ...rules().rules] });

  const equipped = equippedInputs(shiftedDocument(document, items, slots).inventory, items, { favored, rules: withBuild });
  const held = new Set(equipped.weapons.map(({ slug }) => slug));
  const granted = grantedStrikes(grants, favored, withBuild).filter(({ slug }) => !held.has(slug));
  const covered = withBuildMartialProficiencies([...equipped.weapons, ...granted], grants, rules);

  const inputs: StatisticInputs = {
    level: document.level,
    attributes: attributeModifiers(document, slots.boosts),
    ranks: buildRanks(document, slots),
    spellcasting: characterSpellcasting(grants),
    ...ancestryInputs(registry, document),
    ...classInputsOf(registry, document, slots),
    ...equipped,
    weapons: covered,
  };

  // An invested item, an effect or a condition may raise a rank while it holds (a slime's mode training Deception).
  return withRanksInPlay(inputs, rules());
}

/**
 * What a character's statistics are derived from: the registry, the slot content read from it, its inputs, and the
 * variant rules enabled for it, whose rule elements are in play beside those of its items.
 */
export type StatisticSources = RulesSources;

/**
 * Every statistic the engine derives for a character, with the rule elements of the items it wears, holds or has
 * invested in play when the registry holds the item kinds, and the character's `RollOption` toggles as it left them.
 * A rule in `situation` that depends on the situation counts as holding. Empty without a proficiency bonus table, as
 * nothing can be derived.
 */
export function characterStatistics(
  document: CharacterDocument,
  sources: StatisticSources,
  situation: ReadonlySet<RuleId> = NO_SITUATION,
): ReadonlyMap<Selector, StatisticResult> {
  const content = characterStatisticContent(sources.registry, document);

  if (content === undefined) {
    return new Map();
  }

  const inPlay = rulesInPlay(document, sources);

  return deriveStatistics(rolledWithSpecial(content, inPlay, sources), sources.inputs, {
    ...inPlay,
    situation,
  });
}

/** The statistic a roll is for, and the rules whose situation it has claimed. */
export interface RollRequest {
  readonly selector: Selector;
  readonly chosen: ReadonlySet<RuleId>;
  /** What the roll is made as, when not a plain check: initiative (#506). */
  readonly as?: RollAs | undefined;
  /** What the roll is made against, when it is made against something. */
  readonly context?: RollContext | undefined;
}

/**
 * What rolling `selector` offers: the conditional lines whose situation the roll may claim, and the character's
 * `RollOption` toggles that its lines read, both listed from the sheet's own derivation so they stay while chosen. The
 * `statistic` is derived with `chosen` counted as holding; a rule id that is not offered is ignored. A conditional
 * line a toggle of the character already stands for is not offered twice. Undefined when the statistic has no value.
 */
export function rollSetup(
  document: CharacterDocument,
  sources: StatisticSources,
  { selector, chosen, as, context }: RollRequest,
): RollSetup | undefined {
  const rolled = { ...sources, as };
  const derived = characterStatistics(document, rolled);

  return rollSetups(document, rolled, { derived, claims: new Map([[selector, chosen]]), context }).get(selector);
}

/** The sheet's own derivation, and the situations claimed for each statistic's roll. */
export interface RollSetupsRequest {
  /** The character's statistics as `characterStatistics` returns them. */
  readonly derived: ReadonlyMap<Selector, StatisticResult>;
  readonly claims: ReadonlyMap<Selector, ReadonlySet<RuleId>>;
  /** What the rolls are made against: its traits count as roll options on every line. None when absent. */
  readonly context?: RollContext | undefined;
}

/** What a statistic is derived again from when a roll claims a situation. */
interface Rederivation {
  readonly content: StatisticContent;
  readonly inputs: StatisticInputs;
  readonly rules: EquippedRules;
  readonly context: RollContext | undefined;
  readonly document: CharacterDocument;
  readonly sources: StatisticSources;
}

/**
 * `rollSetup` for several statistics at once, each with the situations its own roll has claimed, offered from the
 * sheet's own derivation so a statistic with nothing claimed costs no derivation. One that has no value is left out.
 */
export function rollSetups(
  document: CharacterDocument,
  sources: StatisticSources,
  { derived, claims, context }: RollSetupsRequest,
): ReadonlyMap<Selector, RollSetup> {
  const content = characterStatisticContent(sources.registry, document);

  if (content === undefined) {
    return new Map();
  }

  const rules = rulesInPlay(document, sources);

  const rederivation = {
    content: rolledWithSpecial(content, rules, sources),
    inputs: sources.inputs,
    rules,
    context,
    document,
    sources,
  };

  const setups = [...claims].flatMap(([selector, chosen]): Array<[Selector, RollSetup]> => {
    const setup = setupFor(derived.get(selector), chosen, rederivation);

    return setup === undefined ? [] : [[selector, setup]];
  });

  return new Map(setups);
}

/** What rolling the statistic `sheet` offers with `chosen` claimed; undefined when it has no value. */
function setupFor(
  sheet: StatisticResult | undefined,
  chosen: ReadonlySet<RuleId>,
  { content, inputs, rules, context, document, sources }: Rederivation,
): RollSetup | undefined {
  if (sheet?.ok !== true) {
    return undefined;
  }

  // Against a source, the lines its traits settle are offered as they stand there, not as the sheet shows them.
  const offered =
    context === undefined ? sheet : deriveStatistics(content, inputs, { ...rules, context }).get(sheet.selector);

  if (offered?.ok !== true) {
    return undefined;
  }

  const { conditional, toggles } = offerFor(offered, rules);
  const claimed = new Set(conditional.map(({ modifier }) => modifier.id).filter((id) => chosen.has(id)));

  const statistic =
    claimed.size === 0
      ? offered
      : deriveStatistics(content, inputs, { ...rules, situation: claimed, context }).get(sheet.selector);

  return statistic?.ok === true
    ? {
        statistic,
        conditional,
        toggles,
        sourceTraits: sourceTraitsOf(offerFor(sheet, rules).conditional, context),
        ...heldRollFeats(document, sources, sheet.selector),
      }
    : undefined;
}

/**
 * The fast healing, regeneration, temporary Hit Points and size the character's rule elements give (`vitalsInPlay`),
 * read against its ancestry's size. Without an ancestry or a proficiency bonus table there is nothing to read them
 * against, so none is given.
 */
export function characterVitals(
  { registry, slots, inputs }: StatisticSources,
  document: CharacterDocument,
): VitalsInPlay | undefined {
  const content = characterStatisticContent(registry, document);
  const picked = AncestryId.safeParse(document.build.choices[ANCESTRY_SLOT]);
  const ancestry = picked.success ? registry.ancestry(picked.data) : undefined;

  if (content === undefined || ancestry === undefined) {
    return undefined;
  }

  return vitalsInPlay(equippedRules(document, itemContent(registry), slots), {
    statistics: content,
    character: inputs,
    size: ancestry.definition.size,
  });
}

/**
 * The rule elements in play (the build's, the gear's, the variants', effects and overrides, as the statistics read them)
 * and what they are read against, for the dice and notes a Strike takes from them
 * (`deriveStrikes`); undefined without a proficiency bonus table, as nothing can be read.
 */
export function characterStrikeRules(sources: StatisticSources, document: CharacterDocument): StrikeRulesInput | undefined {
  const content = characterStatisticContent(sources.registry, document);

  return content === undefined
    ? undefined
    : {
        inputs: rulesInPlay(document, sources),
        scope: { statistics: content, character: sources.inputs },
      };
}
