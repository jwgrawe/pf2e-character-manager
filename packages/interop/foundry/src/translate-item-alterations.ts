import { NumericItemProperty, RuleElementKey } from '@pioneer/rules/rule-elements';
import { present } from '@pioneer/shared/kernel';

import { htmlToRichText } from './html-rich-text';
import { isFields } from './translate-choice-reads';
import type { Fields } from './translate-choice-reads';

/**
 * Foundry's `ItemAlteration` in Pioneer's spelling (ADR-0008): the items it reaches become the `items` predicate over
 * their own roll options. `itemType` is `item:type:<type>`, and the statements of Foundry's predicate that read only
 * the item (`item:trait:shield`) move there too, while the rest stay the element's predicate over the character. What
 * this cannot carry over (an alteration of the item that holds it, `itemId`, a property the engine has no number or
 * trait for, and a value read from the actor or a pick) is left as it is, so the element fails and is kept for the backlog.
 *
 * Left for the backlog on purpose, each for a reason the engine has no answer to yet:
 * - a tag, trait or text read from a pick (`{item|flags.system.rulesSelections.*}`), or an item chosen by one: the
 *   element would need the pick to name an owned item or spell, which a `ChoiceSet` over owned items does not offer here;
 * - `damage-dice-faces` and `damage-dice-number`: a die stepped up or down (d6 to d8) is a size step, and
 *   `NumericItemProperty` holds counts and feet, not die sizes;
 * - `pd-recovery-dc`: the flat check to end persistent damage is not a number of any item Pioneer holds;
 * - `frequency-per` and `frequency-max`: a duration or use count of an ability's frequency, which the character
 *   domain reads from the entry's own frequency rather than from an alteration;
 * - `bulk`, `category`, `defense-passive`, `focus-point-cost` and `badge-max`: no item number or condition field of those names;
 * - description blocks with a predicate, a title or a divider, and ones that embed another entry (`@Embed`): rich text
 *   has no conditional block;
 * - an alteration of the item that holds it with a predicate (a rename depending on the character), as Pioneer's
 *   items have one name.
 *
 * An unconditional rename of the item that holds it to a lang key is dropped (`DroppedReason.Restated`): the entry's
 * name already is that text.
 */

const ITEM_NAMESPACE = 'item:';

/** The text of every roll option a predicate statement reads. */
function optionsOf(statement: unknown): ReadonlyArray<string> {
  if (typeof statement === 'string') {
    return [statement];
  }

  if (Array.isArray(statement)) {
    return statement.flatMap((each: unknown) => optionsOf(each));
  }

  if (typeof statement === 'object' && statement !== null) {
    return Object.values(statement).flatMap((each: unknown) => optionsOf(each));
  }

  return [];
}

/** Whether a statement reads item roll options and nothing else. */
function readsOnlyItem(statement: unknown): boolean {
  const options = optionsOf(statement);

  return options.length > 0 && options.every((option) => option.startsWith(ITEM_NAMESPACE));
}

/** A predicate split into the statements about the item and those about the character. */
interface SplitPredicate {
  readonly item: ReadonlyArray<unknown>;
  readonly actor: ReadonlyArray<unknown>;
}

function splitPredicate(raw: Fields): SplitPredicate {
  const statements: ReadonlyArray<unknown> = Array.isArray(raw['predicate']) ? raw['predicate'] : [];

  return {
    item: statements.filter((statement) => readsOnlyItem(statement)),
    actor: statements.filter((statement) => !readsOnlyItem(statement)),
  };
}

/** The text of a block of Foundry's description list that is only text (no predicate, title or divider); otherwise undefined. */
function plainText(block: unknown): string | undefined {
  if (typeof block !== 'object' || block === null || !('text' in block) || typeof block.text !== 'string') {
    return undefined;
  }

  return Object.keys(block).length === 1 ? block.text : undefined;
}

/** An `ItemAlteration` whose description is Foundry's list of text blocks, with that text as rich text; any other element as it is. */
function withDescriptionText(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || !('property' in raw) || raw.property !== 'description') {
    return raw;
  }

  const blocks: ReadonlyArray<unknown> = 'value' in raw && Array.isArray(raw.value) ? raw.value : [];
  const texts = blocks.map((block) => plainText(block));

  const perBlock = texts.map((text) => (text === undefined ? [] : htmlToRichText(`<p>${text}</p>`).richText));

  // A block that holds only an `@Embed` has no text to carry over: with one such block the alteration would lose it.
  return blocks.length > 0 && perBlock.every((richText) => richText.length > 0)
    ? { ...raw, value: perBlock.flat() }
    : raw;
}

/** What Foundry calls the grade of a rune an alteration changes, in Pioneer's spelling of the item number. */
const RUNE_GRADES: ReadonlyMap<string, string> = new Map([
  ['runes-potency', NumericItemProperty.Potency],
  ['runes-striking', NumericItemProperty.Striking],
  ['runes-resilient', NumericItemProperty.Resilient],
]);

/** An `ItemAlteration` of a rune grade with the item number it changes as its property; any other element as it is. */
function withRuneGrade(raw: Fields): Fields {
  const property = typeof raw['property'] === 'string' ? RUNE_GRADES.get(raw['property']) : undefined;

  return property === undefined ? raw : { ...raw, property };
}

/** An `ItemAlteration` with `items` in Pioneer's spelling; any other element, or one reaching no item, as it is. */
export function withItemScope<Raw>(scoped: Raw): Raw | Fields {
  if (!isFields(scoped) || scoped['key'] !== RuleElementKey.ItemAlteration) {
    return scoped;
  }

  const described = withDescriptionText(withRuneGrade(scoped));
  const raw = isFields(described) ? described : scoped;
  const { item, actor } = splitPredicate(raw);
  const type = typeof raw['itemType'] === 'string' ? [`${ITEM_NAMESPACE}type:${raw['itemType']}`] : [];
  const items = [...type, ...item];

  if (items.length === 0) {
    return raw;
  }

  const rest = Object.entries(raw).filter(([field]) => field !== 'itemType' && field !== 'predicate');

  return { ...Object.fromEntries(rest), items, ...present({ predicate: actor.length > 0 ? actor : undefined }) };
}
