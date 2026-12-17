import type { ResolveReference } from '@pioneer/rules/formula';
import { RollOptionNamespace } from '@pioneer/rules/sdk';
import type { ProficiencyBonusTable, Selector, StatisticDefinition } from '@pioneer/rules/sdk';

import { armorBonus } from './armor-bonus';
import { applyForm, battleFormInPlay } from './battle-form';
import { changeRules } from './change';
import { collectLines } from './collect';
import { withDexterityCaps } from './dexterity-cap';
import { modifierRules } from './modifier';
import { applyMovementCost, movementCostsInPlay } from './movement-cost';
import { applySpeedFloor } from './speed-floor';
import { proficiencyBonuses } from './proficiency-bonuses';
import { withRanksInPlay } from './ranks-in-play';
import { applyRollEffects, collectRollEffects, rollEffectsInPlay } from './roll-effects';
import { contextOptions, NO_ITEM, NO_MODIFIERS, NO_SITUATION } from './rule-in-play';
import type { ItemScope, ModifierInputs, RollContext } from './rule-in-play';
import { StatisticBases } from './statistic-bases';
import { resolverFor } from './statistic-inputs';
import type { StatisticInputs } from './statistic-inputs';
import type { StatisticResult } from './statistic-result';
import { finished } from './totals';
import { weaponProficiencyOption } from './weapon-domains';
import { weaponPotencies } from './weapon-potency';

/** Where a predicate reads a weapon's own roll options (`item:damage:type:slashing`). */
const ITEM_NAMESPACE = RollOptionNamespace.parse('item');

/** The selector families of a weapon's Strike: its attack, `strike:<slug>`, and its damage, `strike-damage:<slug>`. */
const STRIKE_PREFIXES = ['strike:', 'strike-damage:'];

/**
 * The facts a Strike's attack or damage is read against: the character's, and under `item:` the weapon's own roll
 * options (`item:trait:finesse`) and the character's proficiency with it (`item:proficiency:rank`, which Weapon
 * Specialization reads).
 */
function strikeFacts(
  facts: ModifierInputs['facts'],
  selector: Selector,
  inputs: StatisticInputs,
): ModifierInputs['facts'] {
  const prefix = STRIKE_PREFIXES.find((each) => selector.startsWith(each));
  const weapon =
    prefix === undefined ? undefined : (inputs.weapons ?? []).find(({ slug }) => `${prefix}${slug}` === selector);

  return weapon === undefined
    ? facts
    : facts.withNamespace(ITEM_NAMESPACE, [
        ...(weapon.rollOptions ?? []),
        weaponProficiencyOption(weapon, inputs.ranks),
      ]);
}

/**
 * The facts the modifier phase reads: the character's, and the roll options the traits of what the roll is made against
 * add. Bases and their changes read the character's alone.
 */
function againstSource(facts: ModifierInputs['facts'], context: RollContext | undefined): ModifierInputs['facts'] {
  return context === undefined ? facts : facts.plus(contextOptions(context));
}

/** The content a derivation reads: the statistic definitions and the proficiency bonus table, from the registry. */
export interface StatisticContent {
  readonly definitions: ReadonlyArray<StatisticDefinition>;
  readonly proficiencyBonus: ProficiencyBonusTable;
}

/**
 * Every statistic's breakdown (rules-engine.md, steps 4 to 6). The base phase evaluates each base formula in
 * dependency order and runs its `Change`s (`StatisticBases`); the modifier phase then collects the modifiers that
 * reach each statistic, gates them by predicate and stacks them (`collectLines`); last, set overrides may pin the
 * total. A battle form in play then replaces what it sets (`applyForm`), and terrain that costs movement lowers the Speeds it reaches (`applyMovementCost`); before both, a Speed the character lacks stays 0 and a penalty can't take one below 5 feet (`applySpeedFloor`). Each weapon's potency joins the modifiers
 * as an `item` line on its Strike (`weaponPotencies`), and worn
 * armour's bonus as an `item` line on AC (`armorBonus`). The lowest `DexterityCap` in play joins the armour's (`withDexterityCaps`). The `Proficiency`
 * elements in play raise the ranks the inputs carry, so an item or effect that trains a skill counts (`withRanksInPlay`). A modifier or adjustment in `situation` whose predicate
 * depends on facts nobody supplied counts as holding, as the toggles chosen on a roll say. Modifier
 * formulas read the inputs, statistics' bases through `@stat.<selector>`, and the level of the item they are on.
 * `@prof.<selector>` reads the proficiency bonus table, unless a `ProficiencyBonus` element in play (a variant rule)
 * replaces it. Never throws: a statistic's failure, or a line's, is reported in the result. The result does not
 * depend on the order of the definitions or rules, except that a later definition of a selector replaces an
 * earlier one.
 */
export function deriveStatistics(
  { definitions, proficiencyBonus }: StatisticContent,
  given: StatisticInputs,
  { rules, facts, situation = NO_SITUATION, context: rollContext }: ModifierInputs = NO_MODIFIERS,
): ReadonlyMap<Selector, StatisticResult> {
  const inputs = withDexterityCaps(withRanksInPlay(given, { rules, facts }), { rules, facts }, proficiencyBonus);
  const changes = changeRules(rules);
  const values = { inputs, proficiency: proficiencyBonuses(proficiencyBonus, { rules, facts, level: inputs.level }) };
  const bases = new StatisticBases(definitions, values, { changes: changes.base, facts });
  const fromRules = modifierRules(rules);
  const synthetic = [...weaponPotencies(inputs.weapons ?? []), ...armorBonus(inputs.armor, inputs.attributes)];
  const modifiers = { ...fromRules, modifiers: [...fromRules.modifiers, ...synthetic] };

  const context = {
    facts: againstSource(facts, rollContext),
    resolve: (item: ItemScope): ResolveReference =>
      resolverFor(values, (selector) => bases.baseValue(selector), { item }),
  };

  const form = battleFormInPlay({ rules, facts });
  const costs = movementCostsInPlay({ rules, facts });
  const rollEffects = rollEffectsInPlay(rules);

  return new Map(
    bases.bases.map(({ definition, result }) => {
      const lineFacts = strikeFacts(context.facts, definition.selector, inputs);
      const lines = collectLines(definition, modifiers, { ...context, facts: lineFacts, situation });
      const sets = changes.set.get(definition.selector) ?? [];
      const finishedResult = finished(result, { lines, sets, context });
      const formed = applyForm(applySpeedFloor(finishedResult), form, context.resolve(NO_ITEM));
      const moved = applyMovementCost(formed, costs);
      const effects = collectRollEffects(definition, rollEffects, { facts: context.facts, situation });

      return [definition.selector, applyRollEffects(moved, effects)];
    }),
  );
}
