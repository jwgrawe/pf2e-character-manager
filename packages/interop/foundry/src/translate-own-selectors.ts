import { isFields } from './translate-choice-reads';
import type { Fields } from './translate-choice-reads';

/**
 * A selector Foundry builds from the id of the item that holds the element (`{item|id}-damage`, `{item|_id}-attack`),
 * which for a weapon is the weapon's own attack or damage roll. Pioneer's engine has `etched-attack` and
 * `etched-damage` for those: they reach only the weapon of the inventory item the element comes from, so a second copy
 * of the same weapon (whose slug is `<slug>-2`) is reached by its own rules and not its twin's. Only the attack and
 * damage rolls are read this way: any other selector built from the item's id (`-inline-damage`, an ammunition's
 * `-ranged-damage`) names a roll Pioneer's engine does not make, and is left as it is, so the element fails and is
 * kept for the backlog.
 */

const ITEM_IDS: ReadonlyArray<string> = ['{item|id}', '{item|_id}'];

const OWN_ROLLS: ReadonlyMap<string, string> = new Map([
  ['-attack', 'etched-attack'],
  ['-damage', 'etched-damage'],
]);

/** A selector built from the item's id and ending in an own roll, as the etched selector of that roll; any other as it is. */
function ownSelector(selector: unknown): unknown {
  if (typeof selector !== 'string') {
    return selector;
  }

  const id = ITEM_IDS.find((each) => selector.startsWith(each));
  const roll = id === undefined ? '' : selector.slice(id.length);

  return OWN_ROLLS.get(roll) ?? selector;
}

/**
 * `raw` with the selectors built from the item's own id as the etched selectors, when the entry is a weapon; any
 * element, or an entry that is no weapon, as it is.
 */
export function withOwnRolls<Raw>(raw: Raw, weapon: boolean | undefined): Raw | Fields {
  if (weapon !== true || !isFields(raw)) {
    return raw;
  }

  const { selector, selectors } = raw;

  if (selector !== undefined) {
    return {
      ...raw,
      selector: Array.isArray(selector) ? selector.map((each: unknown) => ownSelector(each)) : ownSelector(selector),
    };
  }

  return Array.isArray(selectors) ? { ...raw, selectors: selectors.map((each: unknown) => ownSelector(each)) } : raw;
}
